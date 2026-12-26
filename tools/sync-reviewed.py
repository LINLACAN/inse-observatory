"""Synchronize published, reviewed InSe records into the GitHub Pages dataset."""

import argparse
from datetime import date, datetime, timedelta, timezone
import json
from pathlib import Path
import runpy
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen


SOURCE = "https://inse-research-observatory.justblanket.chatgpt.site/api/data"
MAX_BYTES = 8 * 1024 * 1024
ISSUE_STATES = {"initial", "progress", "no-major-progress", "pending-review", "search-limited"}
AUTO_MARKER = "github-actions-independent-weekly-v1"
PAPER_TYPES = {"peer-reviewed", "preprint"}
BEIJING = timezone(timedelta(hours=8))
identities = runpy.run_path(str(Path(__file__).with_name("update-candidates.py")))["identities"]


def iso_date(value):
    if not isinstance(value, str) or date.fromisoformat(value).isoformat() != value:
        raise ValueError("expected an ISO calendar date")
    return value


def index_records(records):
    if not isinstance(records, list):
        raise ValueError("expected an array of records")
    result = {}
    for record in records:
        identifier = record["id"]
        if not isinstance(identifier, str) or not identifier or identifier in result:
            raise ValueError("a record ID is missing or repeated")
        result[identifier] = record
    return result


def verify_dataset(dataset):
    papers = index_records(dataset["papers"])
    issues = index_records(dataset["issues"])
    if not issues or not isinstance(dataset["meta"], dict):
        raise ValueError("missing issue history or metadata")
    for paper in papers.values():
        iso_date(paper["date"])
        if paper["publicationType"] not in PAPER_TYPES or not all(
            isinstance(paper.get(k), str) and paper[k].strip()
            for k in ("title", "titleZh", "sourceAccess")
        ):
            raise ValueError(f"incomplete reviewed paper {paper['id']}")
    for issue in issues.values():
        start, end, checked = (iso_date(issue[k]) for k in ("start", "end", "checkedAt"))
        if start > end or end > checked or issue["status"] not in ISSUE_STATES:
            raise ValueError(f"inconsistent date or status in {issue['id']}")
        for field in ("recommended", "newPaperIds"):
            if not isinstance(issue[field], list) or any(key not in papers for key in issue[field]):
                raise ValueError(f"unresolved paper reference in {issue['id']}")
        if not 1 <= len(set(issue["recommended"])) <= 2:
            raise ValueError(f"invalid number of recommendations in {issue['id']}")
        if issue["status"] == "no-major-progress" and (
            "本期无重大进展" not in issue["summary"] or "在本次已核查来源范围内" not in issue["summary"]
        ):
            raise ValueError(f"missing qualification in {issue['id']}")
    return papers, issues


def paper_index(papers):
    by_work = {}
    for paper in papers.values():
        for key in identities(paper):
            existing = by_work.setdefault(key, paper["id"])
            if existing != paper["id"]:
                raise ValueError("multiple paper cards share a DOI, arXiv ID or title")
    return by_work


def sync_paper(incoming, papers, by_work):
    matches = {by_work[key] for key in identities(incoming) if key in by_work}
    if incoming["id"] in papers and incoming["id"] not in matches:
        raise ValueError(f"paper ID collision: {incoming['id']}")
    if len(matches) > 1:
        raise ValueError(f"ambiguous paper match: {incoming['id']}")

    identifier = next(iter(matches), incoming["id"])
    existing = papers.get(identifier)
    current_type = (existing or {}).get("publicationType")
    new_type = incoming["publicationType"]
    upgrade = current_type == "preprint" and new_type == "peer-reviewed"
    source_revision = (existing or {}).get("reviewedSource") == SOURCE and current_type == new_type
    if existing is None or upgrade or source_revision:
        revised = {**incoming, "id": identifier, "reviewedSource": SOURCE}
        prior_link = (existing or {}).get("preprintUrl")
        if not prior_link and existing and existing["publicationType"] == "preprint":
            prior_url = existing.get("url", "")
            if any(key.startswith("arxiv:") for key in identities({"url": prior_url})):
                prior_link = prior_url
        if prior_link and not revised.get("preprintUrl"):
            revised["preprintUrl"] = prior_link
        papers[identifier] = revised
    for key in identities(incoming) | identities(papers[identifier]):
        by_work[key] = identifier
    return identifier


def sync_reviewed(current, source):
    if source.get("storage") != "cloud":
        raise ValueError("the source did not return the live reviewed catalog")
    stored_papers, stored_issues = verify_dataset(current)
    source_papers, source_issues = verify_dataset(source)
    active_baseline = current["meta"].get("reviewedSync", {}).get("after")
    after = iso_date(active_baseline) if active_baseline else max(issue["end"] for issue in stored_issues.values())

    periods = {issue["end"]: issue["id"] for issue in stored_issues.values()}
    by_work = paper_index(stored_papers)
    imported = False
    for issue in sorted(source_issues.values(), key=lambda item: (item["end"], item["checkedAt"])):
        if issue["end"] <= after or periods.get(issue["end"], issue["id"]) != issue["id"]:
            continue
        previous = stored_issues.get(issue["id"])
        if previous:
            independent_fallback = previous.get("generatedBy") == AUTO_MARKER
            if not independent_fallback and (
                previous.get("reviewedSource") != SOURCE or previous["checkedAt"] > issue["checkedAt"]
            ):
                continue
            if previous["end"] != issue["end"]:
                raise ValueError(f"inconsistent period for {issue['id']}")
        related = dict.fromkeys(issue["newPaperIds"] + issue["recommended"])
        papers_before = dict(stored_papers)
        remapped = {
            identifier: sync_paper(source_papers[identifier], stored_papers, by_work)
            for identifier in related
        }
        incoming_issue = {
            **issue,
            "recommended": list(dict.fromkeys(remapped[key] for key in issue["recommended"])),
            "newPaperIds": list(dict.fromkeys(remapped[key] for key in issue["newPaperIds"])),
            "reviewedSource": SOURCE,
        }
        periods[issue["end"]] = issue["id"]
        issue_changed = previous != incoming_issue
        paper_changed = papers_before != stored_papers
        if not issue_changed and not paper_changed:
            continue
        stored_issues[issue["id"]] = incoming_issue
        imported = True

    if not imported:
        return current
    issues = sorted(stored_issues.values(), key=lambda item: (item["end"], item["checkedAt"]), reverse=True)
    papers = list(stored_papers.values())
    checked = issues[0]["checkedAt"]
    generated_mode = any(item.get("generatedBy") == AUTO_MARKER for item in stored_issues.values())
    meta = {
        **current["meta"],
        "updatedAt": checked,
        "scheduleStatus": current["meta"].get("scheduleStatus", "每周同步已核查论文与周报"),
        "reviewedSync": {"source": SOURCE, "after": after},
    }
    if generated_mode:
        meta["cadence"] = current["meta"].get("cadence", "每周五自动发布（北京时间）")
        meta["snapshotStatus"] = current["meta"].get(
            "snapshotStatus", f"周报更新至 {issues[0]['end']}（核查 {issues[0]['checkedAt']}），证据范围与状态见更新档案。"
        )
    else:
        meta["cadence"] = "每周五（北京时间）"
        meta["snapshotStatus"] = f"已核查资料截至 {checked}，检索范围见更新档案。"
    result = {**current, "papers": papers, "issues": issues, "meta": meta}
    verify_dataset(result)
    paper_index(stored_papers)
    if result != current:
        result["meta"]["snapshotGeneratedAt"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    return result


def read_source():
    request = Request(SOURCE, headers={
        "Accept": "application/json",
        "User-Agent": "InSe-Observatory-Weekly-Publication/1.0",
    })
    with urlopen(request, timeout=30) as response:
        if response.geturl() != SOURCE or response.headers.get_content_type() != "application/json":
            raise ValueError("the public source returned a redirect or non-JSON content")
        body = response.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError("reviewed catalog exceeds the maximum size")
    return json.loads(body)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data.json"))
    parser.add_argument("--source-file", type=Path, help="validate and merge an already retrieved source snapshot")
    parser.add_argument("--expect-current-week", action="store_true", help="fail if the latest Friday issue is missing")
    args = parser.parse_args()
    try:
        current = json.loads(args.data.read_text(encoding="utf-8"))
        source = json.loads(args.source_file.read_text(encoding="utf-8")) if args.source_file else read_source()
        result = sync_reviewed(current, source)
        if args.expect_current_week:
            today = datetime.now(BEIJING).date()
            friday = today - timedelta(days=(today.weekday() - 4) % 7)
            if result["issues"][0]["end"] < friday.isoformat():
                raise ValueError(f"the reviewed issue ending {friday} is not available")
    except (OSError, ValueError, KeyError, TypeError) as exc:
        parser.exit(1, f"Reviewed catalog retained; synchronization failed: {exc}\n")
    if result != current:
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=args.data.parent, prefix=".reviewed-", delete=False
        ) as staged:
            staged.write(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
        Path(staged.name).replace(args.data)
    print(json.dumps({
        "checkedAt": result["meta"]["updatedAt"],
        "papers": len(result["papers"]),
        "issues": len(result["issues"]),
        "changed": result != current,
    }))


if __name__ == "__main__":
    main()
