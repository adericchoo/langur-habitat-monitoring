"""Unit tests for quarry-scope assignment.

Inputs: synthetic test fixtures. Outputs: test results only; no R2 objects.
"""

import unittest

import numpy as np
from rasterio import Affine
from shapely.geometry import box

from quarry_scope import classify_quarry_block


class QuarryScopeAssignmentTests(unittest.TestCase):
    def test_each_quarry_pixel_is_assigned_once_and_ties_use_lower_region_id(self):
        region_ids = ["a-region", "b-region"]
        polygons = [box(0, 0, 10, 10), box(20, 0, 30, 10)]
        buffers = [polygon.buffer(3000) for polygon in polygons]
        classes = np.zeros((1, 305), dtype=np.uint8)
        classes[0, 0] = 3       # inside a-region
        classes[0, 1] = 3       # equidistant from both polygon edges
        classes[0, 2] = 3       # inside b-region
        classes[0, 304] = 3     # beyond 3 km
        output = classify_quarry_block(classes, Affine(10, 0, 0, 0, -10, 10), polygons, buffers, region_ids)
        self.assertEqual(output[0, 0], 1)
        self.assertEqual(output[0, 1], 11)
        self.assertEqual(output[0, 2], 2)
        self.assertEqual(output[0, 304], 21)
        self.assertEqual(np.count_nonzero(output), 4)


if __name__ == "__main__":
    unittest.main()
