"""Contract tests for the one-directory WorkSwarm transfer budget."""
from base64 import b64decode
from hashlib import sha256
import re
import tempfile
from pathlib import Path
import unittest

from package.plugins.research import diagram


class Transfer(unittest.TestCase):
    def test_roundtrip(self):
        for size in (742_500, 1_048_577, 3_120_000):
            with self.subTest(size=size):
                raw = (bytes(range(256)) * (size // 256 + 1))[:size]
                tags, parts = diagram.fragmented(raw)
                self.assertIn(sha256(raw).hexdigest(), tags)
                names = re.findall(r'<script src="([^"]+)"', tags)
                self.assertEqual(names[-1], "assemble.js")
                payload = "".join(re.fullmatch(
                    r'document.getElementById\("sd-parts"\).append\("([A-Za-z0-9+/=]+)"\);',
                    parts[n]).group(1) for n in names[:-1])
                self.assertEqual(b64decode(payload, validate=True), raw)
                with tempfile.TemporaryDirectory() as tmp:
                    diagram._write_page(Path(tmp), tags, parts)
                    sizes = [f.stat().st_size for f in Path(tmp).iterdir()]
                    self.assertLessEqual(max(sizes), 1024**2)
                    self.assertLessEqual(sum(sizes), 4 * 1024**2)

    def test_no_partial_output(self):
        hint, parts = diagram.fragmented(bytes(3_120_001))
        self.assertIn("4 MiB", hint)
        self.assertFalse(parts)
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                diagram._write_page(Path(tmp), "界" * 350_000, {})
            self.assertFalse(list(Path(tmp).iterdir()))

    def test_file_text_is_never_used_as_javascript(self):
        source = b'</script><img src=x onerror=alert(1)>'
        tags, parts = diagram.fragmented(source, reader=('a" onload="a','/js'))
        self.assertNotIn(" onload=\"", tags)
        self.assertNotIn("<img", tags + "".join(parts.values()))
