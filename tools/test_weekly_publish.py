from copy import deepcopy
from datetime import date, datetime
import json
from pathlib import Path
import runpy
import unittest

HERE = Path(__file__).resolve().parent
PUB = runpy.run_path(str(HERE / "publish-weekly.py"))
COMMON = runpy.run_path(str(HERE / "weekly_common.py"))
SYNC = runpy.run_path(str(HERE / "sync-reviewed.py"))
CAND = runpy.run_path(str(HERE / "update-candidates.py"))
AUTO = PUB["AUTO_MARKER"]


def paper(identifier, title, date="2023-10-04", topic="晶体结构"):
    return {
        "id": identifier, "title": title, "titleZh": title, "date": date,
        "publicationType": "peer-reviewed", "sourceAccess": "测试资料",
        "topics": [topic], "method": "CVD", "tags": [],
    }


def base_data():
    return {
        "papers": [paper("p1", "Phase study"), paper("p2", "Growth study", topic="气相生长"),
                   paper("p3", "Defect study", topic="缺陷"), paper("p4", "Space study", topic="空间微重力")],
        "issues": [{
            "id": "weekly-2026-12-18", "title": "2026年第51周 · InSe 研究动态",
            "start": "2026-12-12", "end": "2026-12-18", "checkedAt": "2026-12-18",
            "status": "no-major-progress", "summary": "本期无重大进展（在本次已核查来源范围内）。",
            "recommended": ["p1"], "newPaperIds": [], "searchScope": "x", "searchLog": [], "limitations": "x",
        }],
        "meta": {"updatedAt": "2026-12-18"},
    }


def snapshot(status="ok", candidates=()):
    return {
        "checkedAt": "2026-12-26T12:00:00+08:00", "start": "2026-11-21", "end": "2026-12-25",
        "status": status, "sources": [{"name": "Crossref", "status": "ok", "count": len(candidates)},
                                      {"name": "arXiv", "status": "ok", "count": 0}],
        "candidates": list(candidates),
    }


def lead(identifier="doi:10.1/test", published="2026-12-22", **fields):
    row = {"id": identifier, "title": "Epitaxial InSe film phase", "date": published,
           "publicationType": "journal-article", "url": "https://doi.org/10.1/test", "source": "Crossref"}
    row.update(fields)
    return row


class WeeklyCommonTests(unittest.TestCase):
    def test_latest_friday_handles_friday_saturday_and_monday(self):
        self.assertEqual(COMMON["latest_friday"](date(2026, 12, 25)), date(2026, 12, 25))
        self.assertEqual(COMMON["latest_friday"](date(2026, 12, 26)), date(2026, 12, 25))
        self.assertEqual(COMMON["latest_friday"](date(2026, 12, 28)), date(2026, 12, 25))

    def test_period_catches_index_delay_without_moving_publication_weeks(self):
        records = [lead("a", "2026-12-18"), lead("b", "2026-12-22"),
                   lead("c", "2026-11-01", firstSeenAt="2026-12-26T08:00:00+08:00"),
                   lead("d", "2026-11-01", firstSeenAt="2026-12-20T08:00:00+08:00")]
        got = [row["id"] for row in COMMON["leads_in_period"](records, "2026-12-19", "2026-12-25", "2026-12-26")]
        self.assertEqual(set(got), {"b", "c", "d"})

    def test_stamp_first_seen_distinguishes_new_and_legacy_leads(self):
        previous = {"candidates": [lead("old", firstSeenAt="2026-12-01T00:00:00+08:00"),
                                   lead("legacy")]}
        now = datetime.fromisoformat("2026-12-25T19:00:00+08:00")
        stamped = CAND["stamp_first_seen"]([lead("old"), lead("legacy"), lead("new")], previous, now)
        self.assertEqual(stamped[0]["firstSeenAt"], "2026-12-01T00:00:00+08:00")
        self.assertEqual(stamped[1]["firstSeenAt"], "2026-12-22")
        self.assertEqual(stamped[2]["firstSeenAt"], "2026-12-25T19:00:00+08:00")


class PublishWeeklyTests(unittest.TestCase):
    def setUp(self):
        self.now = datetime.fromisoformat("2026-12-26T10:00:00+08:00")

    def test_complete_empty_scan_publishes_no_major_progress_with_two_reads(self):
        updated, changed = PUB["ensure_weekly_issue"](base_data(), snapshot(), self.now)
        self.assertTrue(changed)
        issue = updated["issues"][0]
        self.assertEqual(issue["end"], "2026-12-25")
        self.assertEqual(issue["status"], "no-major-progress")
        self.assertIn("本期无重大进展（在本次已核查来源范围内）", issue["summary"])
        self.assertEqual(len(issue["recommended"]), 2)
        self.assertEqual(issue["newPaperIds"], [])
        self.assertEqual(issue["generatedBy"], AUTO)

    def test_weekly_leads_are_pending_review_not_paper_cards(self):
        updated, _ = PUB["ensure_weekly_issue"](base_data(), snapshot(candidates=[lead()]), self.now)
        issue = updated["issues"][0]
        self.assertEqual(issue["status"], "pending-review")
        self.assertEqual(issue["newPaperIds"], [])
        self.assertIn("不作实质性进展判断", issue["summary"])
        self.assertTrue(any(row["query"].startswith("线索：") for row in issue["searchLog"]))
        self.assertEqual(len(updated["papers"]), 4)

    def test_incomplete_sources_are_search_limited_even_without_leads(self):
        snap = snapshot("partial")
        snap["sources"][1] = {"name": "arXiv", "status": "failed", "count": 0}
        updated, _ = PUB["ensure_weekly_issue"](base_data(), snap, self.now)
        issue = updated["issues"][0]
        self.assertEqual(issue["status"], "search-limited")
        self.assertIn("不能据此判断", issue["summary"])

    def test_stale_previous_snapshot_cannot_claim_no_major_progress(self):
        snap = snapshot()
        snap["checkedAt"] = "2026-12-18T19:00:00+08:00"
        updated, _ = PUB["ensure_weekly_issue"](base_data(), snap, self.now)
        self.assertEqual(updated["issues"][0]["status"], "search-limited")

    def test_existing_reviewed_current_issue_is_never_overwritten(self):
        data = base_data()
        reviewed = deepcopy(data["issues"][0])
        reviewed.update(id="weekly-2026-12-25", end="2026-12-25", start="2026-12-19", checkedAt="2026-12-25", status="progress", newPaperIds=["p2"])
        data["issues"].insert(0, reviewed)
        before = json.dumps(data, ensure_ascii=False, sort_keys=True)
        after, changed = PUB["ensure_weekly_issue"](data, snapshot(candidates=[lead()]), self.now)
        self.assertFalse(changed)
        self.assertEqual(json.dumps(after, ensure_ascii=False, sort_keys=True), before)

    def test_missed_weeks_are_backfilled_and_marked_limited(self):
        data = base_data()
        data["issues"][0].update(end="2026-12-11", start="2026-12-05", checkedAt="2026-12-11", id="weekly-2026-12-11")
        updated, _ = PUB["ensure_weekly_issue"](data, snapshot(), self.now)
        self.assertEqual([row["end"] for row in updated["issues"][:3]], ["2026-12-25", "2026-12-18", "2026-12-11"])
        self.assertEqual(updated["issues"][1]["status"], "search-limited")

    def test_sync_does_not_rewrite_metadata_when_reviewed_source_is_unchanged(self):
        data, _ = PUB["ensure_weekly_issue"](base_data(), snapshot(), self.now)
        old = deepcopy(data["issues"][1])
        old["reviewedSource"] = SYNC["SOURCE"]
        data["issues"][1] = old
        data["meta"]["reviewedSync"] = {"source": SYNC["SOURCE"], "after": "2026-12-17"}
        before = json.dumps(data, ensure_ascii=False, sort_keys=True)
        source = {
            "storage": "cloud", "meta": {},
            "papers": deepcopy(data["papers"]),
            "issues": [{k: v for k, v in old.items() if k != "reviewedSource"}],
        }
        after = SYNC["sync_reviewed"](data, source)
        self.assertEqual(json.dumps(after, ensure_ascii=False, sort_keys=True), before)

    def test_existing_generated_issue_repairs_stale_sync_metadata(self):
        data = base_data()
        generated, _ = PUB["ensure_weekly_issue"](data, snapshot(), self.now)
        generated["meta"].update(cadence="每周五（北京时间）", snapshotStatus="已核查资料截至 2026-12-18")
        repaired, changed = PUB["ensure_weekly_issue"](generated, snapshot(), self.now)
        self.assertTrue(changed)
        self.assertEqual(repaired["meta"]["cadence"], "每周五自动发布（北京时间）")
        self.assertIn("周报更新至 2026-12-25", repaired["meta"]["snapshotStatus"])

    def test_reviewed_upstream_can_replace_generated_fallback(self):
        auto_data, _ = PUB["ensure_weekly_issue"](base_data(), snapshot(candidates=[lead()]), self.now)
        auto_data["meta"]["reviewedSync"] = {"source": SYNC["SOURCE"], "after": "2026-12-24"}
        source = {
            "storage": "cloud", "meta": {},
            "papers": [paper("p1", "Phase study"), paper("p2", "Growth study"),
                       {**paper("pnew", "New reviewed InSe study", "2026-12-25"), "titleZh": "新论文", "question": "q"}],
            "issues": [{
                "id": "weekly-2026-12-25", "title": "2026年第52周 · InSe 研究动态",
                "start": "2026-12-19", "end": "2026-12-25", "checkedAt": "2026-12-25",
                "status": "progress", "summary": "本期新增经核查研究。", "recommended": ["pnew"],
                "newPaperIds": ["pnew"], "searchScope": "s", "searchLog": [], "limitations": "l",
            }],
        }
        upgraded = SYNC["sync_reviewed"](auto_data, source)
        latest = upgraded["issues"][0]
        self.assertEqual(latest["status"], "progress")
        self.assertNotIn("generatedBy", latest)
        self.assertEqual(latest["newPaperIds"], ["pnew"])
        self.assertEqual(len(upgraded["issues"]), 2)


if __name__ == "__main__":
    unittest.main()