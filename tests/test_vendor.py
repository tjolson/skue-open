"""web/vendor/: third-party files are the official release, unmodified.

Each vendor folder's README.md lists every file with its sha256; the folder
holds exactly those files (plus the README) and each one matches.
"""
import hashlib, os, re, unittest

VENDOR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web/vendor")


class Vendor(unittest.TestCase):
    def test_every_file_matches_its_recorded_sha256(self):
        folders = sorted(os.listdir(VENDOR))
        self.assertTrue(folders)
        for folder in folders:
            root = os.path.join(VENDOR, folder)
            with open(os.path.join(root, "README.md"), encoding="utf-8") as f:
                recorded = dict(re.findall(r"^\| `([^`]+)` \| `([0-9a-f]{64})` \|$", f.read(), re.M))
            present = {os.path.relpath(os.path.join(d, n), root)
                       for d, _, names in os.walk(root) for n in names} - {"README.md"}
            self.assertEqual(present, set(recorded), folder)
            for rel, digest in recorded.items():
                with open(os.path.join(root, rel), "rb") as f:
                    self.assertEqual(hashlib.sha256(f.read()).hexdigest(), digest, f"{folder}/{rel}")


if __name__ == "__main__":
    unittest.main()
