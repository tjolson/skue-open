"""Synthetic locations in metres along the equator."""

import math
import unittest

from density import PhotoDensity


def east(metres):
    return (0, math.degrees(metres / 6_371_008.8))


class DensityTests(unittest.TestCase):
    def test_gaussian_weights_and_reference(self):
        points = {"a": east(0), "b": east(1000), "c": east(1000)}
        density = PhotoDensity(points, east(0))
        weight = math.exp(-0.5)
        self.assertAlmostEqual(density.density_at(east(0)), (1 + 2 * weight) / 3)
        self.assertAlmostEqual(density.relative_for("b"), (2 + weight) / (1 + 2 * weight))
        self.assertEqual(density.relative_at(east(0)), 1)
        self.assertEqual(PhotoDensity(points, east(1000)).relative_for("b"), 1)

    def test_a_nearby_pair_shares_its_first_centre(self):
        points = {"a": east(0), "b": east(49), "c": east(1400)}
        density = PhotoDensity(points, east(0))
        self.assertEqual(density.relative_for("a"), density.relative_for("b"))
        self.assertNotEqual(density.relative_at(east(0)), density.relative_at(east(49)))
        points["b"] = east(51)
        distinct = PhotoDensity(points, east(0))
        self.assertNotEqual(distinct.relative_for("a"), distinct.relative_for("b"))

    def test_shuffling_is_repeatable_even_for_a_chain_of_nearby_points(self):
        points = {str(i): east(i * 35) for i in range(10)}
        reverse = dict(reversed(list(points.items())))
        a = PhotoDensity(points, east(0))
        b = PhotoDensity(reverse, east(0))
        for key in points:
            self.assertEqual(a.relative_for(key), b.relative_for(key))

    def test_external_measurement_does_not_add_a_photo_to_the_collection(self):
        density = PhotoDensity({"one": east(0)}, east(0))
        self.assertAlmostEqual(density.relative_at(east(2000)), math.exp(-2))
        self.assertEqual(density.density_at(east(0)), 1)
        self.assertAlmostEqual(density.relative_at(east(2000)), math.exp(-2))

    def test_floor_is_applied_to_the_absolute_density(self):
        density = PhotoDensity({"one": east(0)}, east(1000))
        self.assertAlmostEqual(density.relative_at(east(20000)), 1e-9 / math.exp(-0.5), places=20)

    def test_requires_a_collection_and_a_usable_reference(self):
        with self.assertRaises(ValueError):
            PhotoDensity({}, east(0))
        with self.assertRaises(ValueError):
            PhotoDensity({"one": east(0)}, east(1_000_000))
