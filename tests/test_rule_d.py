"""Before a saved guess, only the image, decade and accepted location type are clues."""
import re
import unittest
from pathlib import Path

WEB = Path(__file__).resolve().parents[1] / "web"


class Clues(unittest.TestCase):
    def test_initial_markup_contains_no_answers_or_archive_metadata(self):
        for name in ("index.html", "about.html"):
            page = (WEB / name).read_text(encoding="utf-8")
            self.assertNotRegex(page, r'data-(?:answer|title|year|place|credit|lat|lon|density|radius|radii)')
            self.assertNotRegex(page, r'(?:src|href)="(?:city/images|https?://[^/]+/wiki/File:)')
            self.assertNotRegex(page, r'<script(?! [^>]*src=)')

    def test_viewer_does_not_read_the_photo_catalogue(self):
        viewer = (WEB / "photo-viewer.js").read_text(encoding="utf-8")
        self.assertNotRegex(viewer, r'\b(?:photos|answers|photographer|sourceUrl|institution|relativeDensity|radii)\b')

    def test_sharing_uses_only_round_results(self):
        share = (WEB / "share.js").read_text(encoding="utf-8")
        self.assertNotRegex(share, r'\b(?:photos|answers|guess|point|sourceUrl)\b')
        self.assertNotIn("https://", share)

    def test_all_clue_images_crop_from_the_top(self):
        css = (WEB / "style.css").read_text(encoding="utf-8")
        rules = re.findall(r'([^{}]+)\{([^{}]*object-position\s*:\s*50%\s+0[^{}]*)\}', css)
        for selector in ("#home-photo", "#photo", "#thumb-img"):
            self.assertTrue(any(selector in head and "object-fit:cover" in body
                                for head, body in rules), selector)


if __name__ == "__main__":
    unittest.main()
