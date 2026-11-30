"""Local QGIS/GDAL patch outlines for a six-class COG. Run under QGIS Python."""
import argparse
import json
from pathlib import Path

import numpy as np
from osgeo import gdal, ogr, osr

def erode(mask, times=1):
    for _ in range(times):
        out = mask.copy()
        out[1:, :] &= mask[:-1, :]
        out[:-1, :] &= mask[1:, :]
        out[:, 1:] &= mask[:, :-1]
        out[:, :-1] &= mask[:, 1:]
        out[[0, -1], :] = False
        out[:, [0, -1]] = False
        mask = out
    return mask


def dilate(mask):
    out = mask.copy()
    out[1:, :] |= mask[:-1, :]
    out[:-1, :] |= mask[1:, :]
    out[:, 1:] |= mask[:, :-1]
    out[:, :-1] |= mask[:, 1:]
    return out


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--raster', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    src = gdal.Open(args.raster)
    if src is None:
        raise SystemExit('Cannot open raster')
    gt = src.GetGeoTransform()
    classes = src.GetRasterBand(1).ReadAsArray()
    habitat = classes == 2
    clean = erode(dilate(dilate(erode(habitat))))
    core = erode(clean, max(1, round(100 / abs(gt[1]))))
    mem = gdal.GetDriverByName('MEM').Create('', src.RasterXSize, src.RasterYSize, 1, gdal.GDT_Int32)
    mem.SetGeoTransform(gt)
    mem.SetProjection(src.GetProjection())
    mem.GetRasterBand(1).WriteArray(clean.astype(np.int32))
    vector = ogr.GetDriverByName('Memory').CreateDataSource('')
    layer = vector.CreateLayer('patches', geom_type=ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('id', ogr.OFTInteger))
    gdal.Polygonize(mem.GetRasterBand(1), None, layer, 0, ['8CONNECTED=8'])
    source_srs = osr.SpatialReference(wkt=src.GetProjection())
    source_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    target_srs = osr.SpatialReference()
    target_srs.ImportFromEPSG(4326)
    target_srs.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    transform = osr.CoordinateTransformation(source_srs, target_srs)
    pixel_ha = abs(gt[1] * gt[5]) / 10000
    features = []
    for feature in layer:
        idx = feature.GetField('id')
        if idx <= 0:
            continue
        # Only retain polygons containing a 100 m interior core.
        xmin, xmax, ymin, ymax = feature.GetGeometryRef().GetEnvelope()
        x0 = max(0, int((xmin - gt[0]) / gt[1]) - 1)
        x1 = min(src.RasterXSize, int((xmax - gt[0]) / gt[1]) + 2)
        y0 = max(0, int((ymax - gt[3]) / gt[5]) - 1)
        y1 = min(src.RasterYSize, int((ymin - gt[3]) / gt[5]) + 2)
        mask = gdal.GetDriverByName('MEM').Create('', x1 - x0, y1 - y0, 1, gdal.GDT_Byte)
        mask.SetGeoTransform((gt[0] + x0 * gt[1], gt[1], 0, gt[3] + y0 * gt[5], 0, gt[5]))
        mask.SetProjection(src.GetProjection())
        one = ogr.GetDriverByName('Memory').CreateDataSource('')
        one_layer = one.CreateLayer('one', srs=source_srs, geom_type=ogr.wkbPolygon)
        one_feature = ogr.Feature(one_layer.GetLayerDefn())
        one_feature.SetGeometry(feature.GetGeometryRef())
        one_layer.CreateFeature(one_feature)
        gdal.RasterizeLayer(mask, [1], one_layer, burn_values=[1])
        inside = mask.GetRasterBand(1).ReadAsArray().astype(bool)
        core_count = int(np.count_nonzero(core[y0:y1, x0:x1] & inside))
        if core_count == 0:
            continue
        geom = feature.GetGeometryRef().Clone()
        geom.Transform(transform)
        features.append({'type': 'Feature', 'geometry': json.loads(geom.ExportToJson()),
                         'properties': {'id': len(features) + 1, 'area_ha': round(float(np.count_nonzero(inside) * pixel_ha), 2),
                                        'core_ha': round(float(core_count * pixel_ha), 2)}})
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}), encoding='utf-8')
    print(f'Wrote {len(features)} habitat patches to {output}')


if __name__ == '__main__':
    main()
