"""Minimal raster operations used by habitat_corridors.py under QGIS Python.

This keeps the existing routing algorithm intact when rasterio cannot load.
"""
import json
from dataclasses import dataclass

import numpy as np
from osgeo import gdal, ogr, osr


@dataclass(frozen=True)
class Transform:
    x0: float
    dx: float
    y0: float
    dy: float

    def __mul__(self, xy):
        x, y = xy
        return self.x0 + x * self.dx, self.y0 + y * self.dy


@dataclass(frozen=True)
class Window:
    col_off: int
    row_off: int
    width: int
    height: int


def window_transform(window, transform):
    return Transform(transform.x0 + window.col_off * transform.dx, transform.dx,
                     transform.y0 + window.row_off * transform.dy, transform.dy)


class _Crs:
    def __init__(self, wkt):
        self.srs = osr.SpatialReference(wkt=wkt)

    def to_string(self):
        code = self.srs.GetAuthorityCode(None)
        return f'EPSG:{code}' if code else self.srs.ExportToWkt()


class _Raster:
    def __init__(self, path):
        self.ds = gdal.Open(path)
        if self.ds is None:
            raise FileNotFoundError(path)
        gt = self.ds.GetGeoTransform()
        if gt[2] or gt[4]:
            raise ValueError('Rotated raster grid is unsupported')
        self.width, self.height = self.ds.RasterXSize, self.ds.RasterYSize
        self.res = abs(gt[1]), abs(gt[5])
        self.transform = Transform(gt[0], gt[1], gt[3], gt[5])
        self.crs = _Crs(self.ds.GetProjection())

    def read(self, band):
        return self.ds.GetRasterBand(band).ReadAsArray()

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.ds = None


def open(path):
    return _Raster(path)


def _raster(array):
    h, w = array.shape
    ds = gdal.GetDriverByName('MEM').Create('', w, h, 1, gdal.GDT_Byte)
    ds.GetRasterBand(1).WriteArray(array.astype(np.uint8))
    return ds


def shapes(array, mask, connectivity=8, transform=None):
    src = _raster(array)
    valid = _raster(mask)
    if transform:
        src.SetGeoTransform((transform.x0, transform.dx, 0, transform.y0, 0, transform.dy))
    vector = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = vector.CreateLayer('polys', geom_type=ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('value', ogr.OFTInteger))
    gdal.Polygonize(src.GetRasterBand(1), valid.GetRasterBand(1), layer, 0,
                    ['8CONNECTED=8'] if connectivity == 8 else [])
    for feature in layer:
        yield json.loads(feature.GetGeometryRef().ExportToJson()), feature.GetField('value')


def rasterize(geometry_values, out_shape, transform=None, fill=0, dtype=np.int32):
    h, w = out_shape
    output = gdal.GetDriverByName('MEM').Create('', w, h, 1, gdal.GDT_Int32)
    gt = transform or Transform(0, 1, 0, 1)
    output.SetGeoTransform((gt.x0, gt.dx, 0, gt.y0, 0, gt.dy))
    output.GetRasterBand(1).Fill(int(fill))
    vector = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = vector.CreateLayer('polys', geom_type=ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('id', ogr.OFTInteger))
    for geometry, value in geometry_values:
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetGeometry(ogr.CreateGeometryFromJson(json.dumps(geometry)))
        feature.SetField('id', int(value))
        layer.CreateFeature(feature)
    gdal.RasterizeLayer(output, [1], layer, options=['ATTRIBUTE=id'])
    return output.GetRasterBand(1).ReadAsArray().astype(dtype, copy=False)


def transform_geom(source_crs, target_crs, geometry):
    source = osr.SpatialReference()
    source.SetFromUserInput(source_crs)
    target = osr.SpatialReference()
    target.SetFromUserInput(target_crs)
    source.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    target.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    shape = ogr.CreateGeometryFromJson(json.dumps(geometry))
    shape.Transform(osr.CoordinateTransformation(source, target))
    return json.loads(shape.ExportToJson())
