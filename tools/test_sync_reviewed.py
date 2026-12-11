import json
from pathlib import Path
import runpy
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest


SCRIPT = Path(__file__).with_name("sync-reviewed.py")
MODULE = runpy.run_path(str(SCRIPT))
sync_reviewed = MODULE["sync_reviewed"]


def card(identifier, title, doi="", kind="peer-reviewed", **fields):
    return {
        "id": identifier, "title": title, "titleZh": title, "doi": doi,
        "date": "2026-12-02", "publicationType": kind, "sourceAccess": "测试资料",
        **fields,
    }


def issue(end, recommended, new=None, **fields):
    return {
        "id": f"weekly-{end}", "title": "研究动态", "start": end, "end": end, "checkedAt": end,
        "status": "progress" if new else "no-major-progress",
        "summary": "本期新增研究。" if new else "本期无重大进展（在本次已核查来源范围内）。",
        "recommended": recommended, "newPaperIds": new or [], **fields,
    }


def dataset(papers, issues, storage="cloud"):
    return {"papers": papers, "issues": issues, "meta": {"updatedAt": issues[0]["checkedAt"]}, "storage": storage}


class ReviewedCatalogTests(unittest.TestCase):
    def setUp(self):
        self.local = card("catalog-a", "Original InSe study", "10.9999/a", sourceAccess="本站详读记录")
        self.local_only = card("catalog-b", "Local InSe study", "10.9999/b")
        self.foreign = card("source-a", "Original InSe study", "10.9999/A")
        self.current = dataset([self.local, self.local_only], [issue("2026-12-01", ["catalog-a"])], "static")

    def test_published_issue_keeps_local_cards_and_maps_recommendations(self):
        source = dataset([self.foreign], [
            issue("2026-11-27", ["source-a"]),
            issue("2026-12-11", ["source-a"]),
        ])
        updated = sync_reviewed(self.current, source)
        self.assertEqual(updated["papers"], self.current["papers"])
        self.assertEqual([i["end"] for i in updated["issues"]], ["2026-12-11", "2026-12-01"])
        self.assertEqual(updated["issues"][0]["recommended"], ["catalog-a"])
        self.assertEqual(updated["meta"]["updatedAt"], "2026-12-11")
        self.assertEqual(sync_reviewed(updated, source), updated)

    def test_new_week_adds_paper_and_promoted_preprint_keeps_its_id(self):
        preprint = card("saved-preprint", "Phase study", kind="preprint", url="https://arxiv.org/abs/2612.00001v1")
        reviewed = card("peer-version", "Phase study in InSe", "10.9999/c", preprintUrl="https://arxiv.org/abs/2612.00001")
        latest = card("source-latest", "New InSe study", "10.9999/d", date="2026-12-18")
        current = dataset([preprint], [issue("2026-12-11", ["saved-preprint"])], "static")
        source = dataset([reviewed, latest], [issue("2026-12-18", ["peer-version", "source-latest"], ["source-latest"])])
        result = sync_reviewed(current, source)
        self.assertEqual(result["meta"]["updatedAt"], "2026-12-18")
        self.assertEqual([p["id"] for p in result["papers"]], ["saved-preprint", "source-latest"])
        self.assertEqual(result["papers"][0]["publicationType"], "peer-reviewed")
        self.assertEqual(result["issues"][0]["recommended"], ["saved-preprint", "source-latest"])
        self.assertEqual(result["issues"][0]["newPaperIds"], ["source-latest"])

    def test_same_period_revision_replaces_once_without_moving_cutoff_backward(self):
        source = dataset([self.foreign], [
            issue("2026-12-04", ["source-a"]), issue("2026-12-11", ["source-a"]),
        ])
        previous = sync_reviewed(self.current, source)
        source["issues"][0]["title"] = "修订历史周报"
        revised = sync_reviewed(previous, source)
        self.assertEqual(len(revised["issues"]), 3)
        self.assertEqual(revised["issues"][1]["title"], "修订历史周报")
        self.assertEqual(revised["meta"]["updatedAt"], "2026-12-11")
        self.assertEqual(sync_reviewed(revised, source), revised)

    def test_invalid_upstream_preserves_file(self):
        source = dataset([self.foreign], [issue("2026-12-11", ["missing"])])
        with TemporaryDirectory() as folder:
            local_path = Path(folder) / "data.json"
            bad_path = Path(folder) / "bad.json"
            local_path.write_text(json.dumps(self.current), encoding="utf-8")
            bad_path.write_text(json.dumps(source), encoding="utf-8")
            before = local_path.read_bytes()
            run = subprocess.run(
                [sys.executable, str(SCRIPT), "--data", str(local_path), "--source-file", str(bad_path)],
                capture_output=True, text=True,
            )
            self.assertNotEqual(run.returncode, 0)
            self.assertEqual(local_path.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
