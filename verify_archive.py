"""Offline smoke and exact geometry verification; no historical InSe inputs."""
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
import hashlib
import importlib.util
import json
import math
import numpy as np

root = Path(__file__).resolve().parent
manifest = json.loads((root / "sha256.json").read_text(encoding="utf-8-sig"))
for rel, digest in manifest.items():
    path = (root / rel).resolve()
    assert path.is_relative_to(root)
    assert hashlib.sha256(path.read_bytes()).hexdigest() == digest, rel

def load(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

axis = np.linspace(95, 135, 435)
def synthetic_record(t, label, *, calibration=False, missing=False):
    center = 115.0 - 0.02 * (t - 200)
    intensity = 600.0 / (1.0 + ((axis - center) / 1.6) ** 2)
    intensity += 25.0 + 0.4 * (axis - 115)
    record = dict(id=label, axis=axis.tolist(), intensity=intensity.tolist(), mask=[not missing] * len(axis))
    if calibration:
        record["temperature"] = t
    return record

calibration = [synthetic_record(t, f"cal-{i}", calibration=True) for i, t in enumerate(range(110, 291, 20))]
queries = [synthetic_record(t, f"query-{i}") for i, t in enumerate((130, 170, 210, 250))]
queries += [synthetic_record(210, "masked", missing=True)]
for file in ("baseline.py", "stable-summation.py"):
    mod = load(root / "scientist-v3" / file, file)
    assert mod.handle(dict(op="reset", seed=0)) == {"ok": True}
    assert mod.handle(dict(op="update", spectra=calibration)) == {"ok": True}
    out = mod.handle(dict(op="predict", spectra=queries))["predictions"]
    assert [x["id"] for x in out] == [x["id"] for x in queries]
    assert all(row["accepted"] and abs(row["temperature"] - t) < 1 for t, row in zip((130,170,210,250), out))
    assert out[-1]["accepted"] is False and out[-1]["temperature"] is None
print("Both original InSe implementations passed smoke tests using synthetic inputs only.")

g = root / "geometry-benchmark"
m = json.loads((g / "metrics.json").read_text(encoding="utf-8-sig"), parse_float=Decimal)
e = json.loads((g / "coordinates.json").read_text(encoding="utf-8-sig"), parse_float=Decimal)
def exact_radius_sum(rows):
    assert len(rows) == 26
    circles = [[Fraction(x) for x in row] for row in rows]
    for i, (x,y,r) in enumerate(circles):
        assert r >= 0 and r <= x <= 1-r and r <= y <= 1-r
        for xx, yy, rr in circles[:i]:
            assert (x-xx)**2 + (y-yy)**2 >= (r+rr)**2
    return sum(r for _,_,r in circles)
assert m["qualification"] == 1 and m["full_score"] == m["replay_score"]
assert e["packings"]
scores = []
for packing in e["packings"]:
    scores.append(exact_radius_sum(packing["circles"]))
assert any(abs(float(x)-float(m["full_score"])) < 1e-10 for x in scores)
print(f"Exact constraints passed for {len(scores)} stored 26-circle packings.")
