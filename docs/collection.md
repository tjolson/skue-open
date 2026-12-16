# Preparing a photo collection

The standalone example and its tests use five photographs. The order of the records in [photos.js](../web/city/photos.js) determines the order of play. You can calculate scoring radii from a larger collection while keeping that collection offline.

## Photographs and metadata

Replace the five JPEGs in [web/city/images](../web/city/images) and update the corresponding records in `photos.js`. The example uses filenames `01.jpg` to `05.jpg`.

- Give each photograph a unique string `id` and set `file` to its filename.
- Set `width` and `height` in pixels. Set `clueHeight` to `height` for the full image, or a smaller value to hide a caption at the bottom until the reveal.
- Supply `title`, `place`, `year` and `decade`. For 1892, use `1890` as the decade.
- List accepted points in `answers` as **latitude, longitude** in decimal degrees, e.g. `[[59.91, 10.74]]`. The nearest point counts. Set `locationType` to `motif` for the subject, `over` for the area shown or `from` for the photographer’s position.
- Fill in `photographer`, `institution`, `rightsHolder`, `licence` and `sourceId`. Use HTTPS links for the original record (`sourceUrl`) and licence (`licenceUrl`). Each photograph needs its own `sourceUrl`.

## Scoring

For a fixed base radius of 100 metres, set `relativeDensity` to `1` in each record. To vary the radius according to the distribution of photographs in your collection, calculate the ratios with [density.py](../density.py).

This example uses a fictional collection of six photographs. Save the CSV as `collection.csv` one directory above the project folder. Use one row per photograph, with a unique ID and the coordinates of its first accepted location.

```csv
id,lat,lon
p01,59.910,10.740
p02,59.911,10.742
p03,59.916,10.750
p04,59.920,10.730
p05,59.925,10.760
p06,59.910,10.741
```

Run the command below from the project folder. It uses `p01` as the reference point and prints ratios for `p01` through `p05`. All six rows contribute to the calculation.

```sh
python3 - <<'PY'
import csv
from density import PhotoDensity

with open("../collection.csv", encoding="utf-8", newline="") as f:
    points = {
        row["id"]: (float(row["lat"]), float(row["lon"]))
        for row in csv.DictReader(f)
    }

density = PhotoDensity(points, reference=points["p01"])
for photo_id in ["p01", "p02", "p03", "p04", "p05"]:
    print(photo_id, density.relative_for(photo_id))
PY
```

For your own collection, replace `p01` in the reference point with the ID of a photograph in a densely photographed area. Use the five IDs from `photos.js` in the loop. Copy each printed ratio into the matching record’s `relativeDensity` field. The browser [calculates the target radius](../web/radius.js) from that ratio.

## Map and interface

- In [city.js](../web/city/city.js), set `name` and `locale`. Give each edition a distinct `id` so that saved progress stays separate.
- Set `view` for the opening map and `bounds` for the panning limits. Both use `[[south, west], [north, east]]` in degrees. Update `tiles` and `mapCredit` for your map source.
- In [boundary.js](../web/city/boundary.js), set `boundary` to a GeoJSON Feature with a Polygon or MultiPolygon covering all answers. **GeoJSON uses longitude first**, the reverse of `answers`.
- Check the interface text and source labels in [language.js](../web/city/language.js), particularly `collection`, `credits` and `original`.

Run `node --test tests/edition.test.js` from the project folder to check the records and boundary. Open [web/index.html](../web/index.html) and check the crop before each guess, then the full photograph and credits after confirmation.
