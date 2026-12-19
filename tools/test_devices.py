import json
import runpy
import unittest
from pathlib import Path
from datetime import date
from copy import deepcopy

mod = runpy.run_path(str(Path(__file__).with_name("update-devices.py")))
first = json.loads(mod["OUT"].read_text(encoding="utf8"))["issues"][-1]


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
            return mod["validate"]({"issues":list(issues),"storage":"cloud"}, [first], date(2026,12,25))
        self.assertEqual(check(first,new)[0]["number"],"02")
        for items in [(new,), (first,first), (first,dict(new,coverage="progress")), (first,dict(new,reading=[["a","b","javascript:void(0)"]]))]:
            with self.assertRaises(ValueError):
                check(*items)
