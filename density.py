"""Measure how densely a photo collection covers a place.

Points are (latitude, longitude) in degrees. Each photo contributes one
point, its first accepted answer. The game only needs relative densities.
"""

import hashlib
import math
import random

EARTH_M = 6_371_008.8
GROUP_M = 50
BANDWIDTH_M = 1_000
DENSITY_FLOOR = 1e-9


def distance(a, b):
    """Great-circle distance in metres."""
    rad = math.pi / 180
    dlat = (b[0] - a[0]) * rad
    dlon = (b[1] - a[1]) * rad
    h = (math.sin(dlat / 2) ** 2
         + math.cos(a[0] * rad) * math.cos(b[0] * rad) * math.sin(dlon / 2) ** 2)
    return 2 * EARTH_M * math.asin(min(1, math.sqrt(h)))


class PhotoDensity:
    """Group a mapping of photo IDs to points, then compare places to a reference."""

    def __init__(self, points, reference):
        if not points:
            raise ValueError("Density needs at least one photo")

        # The first point in a group fixes its centre. Shuffling by a seed
        # derived from the sorted IDs keeps that choice independent of input order.
        ids = sorted(points)
        digest = hashlib.sha256("\n".join(ids).encode()).digest()
        random.Random(int.from_bytes(digest[:8], "big")).shuffle(ids)

        self._centres = {}
        self._weights = {}
        for photo_id in ids:
            point = tuple(points[photo_id])
            centre = next((c for c in self._weights if distance(point, c) < GROUP_M), point)
            self._centres[photo_id] = centre
            self._weights[centre] = self._weights.get(centre, 0) + 1

        self.reference_density = self.density_at(reference)
        if self.reference_density == 0:
            raise ValueError("The reference point is too far from the collection")

    def density_at(self, point):
        """Gaussian-weighted share of the collection near a point."""
        total = sum(weight * math.exp(-distance(point, centre) ** 2 / (2 * BANDWIDTH_M ** 2))
                    for centre, weight in self._weights.items())
        return total / len(self._centres)

    def relative_at(self, point):
        """Return the scoring ratio at a point without adding it to the collection."""
        # Apply the floor before dividing, while the absolute density is known.
        return max(self.density_at(point), DENSITY_FLOOR) / self.reference_density

    def relative_for(self, photo_id):
        """A photo already in the collection uses its group's centre."""
        return self.relative_at(self._centres[photo_id])
