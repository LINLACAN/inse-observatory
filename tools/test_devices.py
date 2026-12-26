import json
import runpy
import unittest
from pathlib import Path
from datetime import date, datetime
from copy import deepcopy

mod = runpy.run_path(str(Path(__file__).with_name("update-devices.py")))
stored = json.loads(mod["OUT"].read_text(encoding="utf8"))
first = stored["issues"][-1]


class DeviceTest(unittest.TestCase):
    def test_topics(self):
        for title in ["Vertical CFET", "2D MOSFET", "GAA nanowire transistor", "Forksheet"]:
            self.assertTrue(mod["relevant"](title))
        for title in ["Review for CFET", "Nanowire growth", "Decision letter for CFET", "Bio-FET with WS2"]:
            self.assertFalse(mod["relevant"](title))

    def test_history(self):
        new = dict(deepcopy(first), start="2026-12-19", end="2026-12-25", checked="2026-12-25",
                   coverage="none", studies=[], finding="本期无重大进展（在本次已核查来源范围内）")
        def check(*issues):
            return mod["validate"]({"issues": list(issues), "storage": "cloud"}, [first], date(2026, 12, 25))
        self.assertEqual(check(first, new)[0]["number"], "02")
        for items in [(new,), (first, first), (first, dict(new, coverage="progress")), (first, dict(new, reading=[["a", "b", "javascript:void(0)"]]))]:
            with self.assertRaises(ValueError):
                check(*items)

    def test_independent_fallback_publishes_partial_report_and_entries(self):
        reviewed = [issue for issue in stored["issues"] if issue.get("generatedBy") != mod["AUTO_MARKER"]]
        now = datetime.fromisoformat("2026-12-26T10:00:00+08:00")
        leads = {
            "status": "ok", "missed": [],
            "candidates": [{
                "id": "doi:10.1/device", "title": "2D MOSFET with gate-all-around",
                "date": "2026-12-22", "url": "https://doi.org/10.1/device", "source": "Crossref",
            }],
        }
        fallback = mod["make_fallback_issue"](reviewed, leads, now)
        self.assertEqual(fallback["end"], "2026-12-25")
        self.assertEqual(fallback["coverage"], "partial")
        self.assertEqual(fallback["studies"], [])
        self.assertIn("检索尚不完整", fallback["finding"])
        self.assertIn("不作“未发现实质性进展”结论", fallback["finding"])
        self.assertTrue(1 <= len(fallback["reading"]) <= 2)
        merged = mod["merge_issues"](reviewed, [fallback])
        self.assertEqual([row["number"] for row in merged], ["02", "01"])
        self.assertEqual(merged[0]["generatedBy"], mod["AUTO_MARKER"])
        # A locally generated fallback must not make an older upstream snapshot fail history validation.
        validated = mod["validate"]({"issues": reviewed, "storage": "cloud"}, merged, date(2026, 12, 26))
        self.assertEqual(validated[0]["end"], "2026-12-18")


if __name__ == "__main__":
    unittest.main()