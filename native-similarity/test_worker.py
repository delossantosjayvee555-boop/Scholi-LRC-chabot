import io
import unittest
from unittest.mock import patch
from worker import application, compare

SAMPLE = "Children read illustrated stories together in the school library."


class ComparisonTests(unittest.TestCase):
    def test_three_engines(self):
        changed = SAMPLE.replace("illustrated", "colorful")
        unrelated = "Ocean currents carry sediment across distant continental shelves."
        result = compare({"draft": SAMPLE, "sources": [SAMPLE, changed, unrelated]})
        exact, similar, other = result["sources"]
        self.assertEqual(exact["jaccard"], 1)
        self.assertEqual(exact["matches"][0]["score"], 100)
        self.assertGreaterEqual(similar["matches"][0]["score"], 80)
        self.assertLess(similar["jaccard"], 1)
        self.assertEqual(other["jaccard"], 0)
        self.assertFalse(other["matches"])

    def test_larger_index(self):
        pool = " ".join(f"Example {i} describes an unrelated training activity." for i in range(35))
        result = compare({"draft": SAMPLE, "sources": [pool, SAMPLE]})
        self.assertEqual(result["search"], "indexed")
        self.assertEqual(result["sources"][1]["matches"][0]["score"], 100)

    def test_small_or_missing_input(self):
        with self.assertRaises(ValueError):
            compare({"draft": "hi", "sources": [SAMPLE]})

    def test_authentication(self):
        status = []
        with patch.dict("os.environ", {"SCHOLI_SIMILARITY_WORKER_TOKEN": "sample"}):
            application({"wsgi.input": io.BytesIO(b"")}, lambda code, _: status.append(code))
        self.assertEqual(status, ["403 Forbidden"])
