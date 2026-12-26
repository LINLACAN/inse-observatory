"""Weekly device report publisher with an independent, evidence-labelled fallback.

It still imports owner-reviewed device reports when the original catalog has
them. If that catalog is late or unavailable, it publishes a current-period
``coverage=partial`` report backed by its own metadata scan and historical
reading links. Unchecked leads never become study cards.
"""

from copy import deepcopy
from datetime import date, datetime, timedelta
import importlib.util
import json
from pathlib import Path
import re
import sys
from urllib.parse import urlparse
from xml.etree import ElementTree

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
from weekly_common import BEIJING, issue_period, latest_friday, leads_in_period


SOURCE = "https://inse-research-observatory.justblanket.chatgpt.site/api/devices"
OUT = Path(__file__).resolve().parents[1] / "devices" / "weekly.json"
AUTO_MARKER = "github-actions-independent-device-weekly-v1"
# Load a private instance. Keep InSe queries and its candidate file untouched.
spec = importlib.util.spec_from_file_location("device_sources", Path(__file__).with_name("update-candidates.py"))
lib = importlib.util.module_from_spec(spec)
spec.loader.exec_module(lib)
QUERIES = ("CFET", "complementary FET", "gate all around", "nanosheet FET",
           "forksheet", "vertical MOSFET", "2D MOSFET", "nanowire GAA")
TERMS = re.compile(r"\b(?:cfets?|fork[- ]?sheets?|complementary (?:field[- ]effect transistors?|fets?))\b", re.I)
DESIGN = re.compile(r"\b(?:gaa|gaa(?:mos)?fets?|gate[- ]all[- ]around|nano[- ]?(?:sheet|wire|ribbon)s?|vertical(?:[- ]channel)?|two[- ]dimensional|2d|mos2|wse2|ws2|inse)\b", re.I)
DEVICE = re.compile(r"(?:fet[s]?\b|\btransistor[s]?\b|\bcmos\b)", re.I)


def relevant(title, abstract=""):
    name = title.translate(str.maketrans("₂–−‑", "2---"))
    if re.search(r"^(review (for|report)|author response|decision letter|correction|erratum|retraction)|\b(bio[- ]?fet|single[- ]electron|jfets?|tfets?|tunnel fets?|feedback fets?)\b", name, re.I):
        return False
    return bool(TERMS.search(name) or (DESIGN.search(name) and DEVICE.search(name)))


lib.is_relevant = relevant


def discover(now, old, papers):
    start = (now.date() - timedelta(days=34)).isoformat()
    end = now.date().isoformat()
    records, missed = [], []
    for term in QUERIES:
        try:
            raw = lib.fetch(lib.CROSSREF, {"query.title": term, "rows": 80,
                "filter": f"from-pub-date:{start},until-pub-date:{end}"}, "application/json")
            for item in json.loads(raw)["message"]["items"]:
                lead = lib.make_crossref_candidate(item, start, end)
                if lead and item.get("type") in {"journal-article", "proceedings-article", "posted-content"}:
                    records.append(lead)
        except (lib.SourceError, ValueError, KeyError, TypeError, AttributeError):
            missed.append(term)
    terms = ('CFET', 'forksheet', 'gate-all-around', 'nanosheet transistor',
             'vertical MOSFET', '2D MOSFET', 'GAAFET', 'nanowire FET')
    try:
        query = " OR ".join(f'ti:"{word}"' for word in terms)
        raw = lib.fetch(lib.ARXIV, {"search_query": query, "sortBy": "lastUpdatedDate",
                        "sortOrder": "descending", "max_results": 150}, "application/atom+xml")
        feed = ElementTree.fromstring(raw)
        total = int(feed.findtext("os:totalResults", namespaces=lib.ATOM))
        entries = feed.findall("a:entry", lib.ATOM)
        if bool(entries) != bool(total) or any('/api/errors' in e.findtext('a:id', '', lib.ATOM) for e in entries):
            raise ValueError()
        for entry in entries:
            lead = lib.arxiv_candidate(entry, start, end)
            if lead:
                records.append(lead)
        arxiv = "arXiv"
    except (lib.SourceError, ValueError, TypeError, ElementTree.ParseError):
        missed.append("arXiv")
        try:
            query = "titles.title:(" + " OR ".join(f'"{w}"' for w in terms) + ")"
            raw = lib.fetch(lib.DATACITE, {"prefix": "10.48550", "query": query, "sort": "-updated",
                            "page[size]": 100}, "application/vnd.api+json")
            for item in json.loads(raw)["data"]:
                lead = lib.datacite_candidate(item, start, end)
                if lead:
                    records.append(lead)
            arxiv = "DataCite 补查"
        except (lib.SourceError, ValueError, TypeError, KeyError, AttributeError):
            missed.append("DataCite")
            arxiv = "未取得预印本索引"
    prior = [p for p in old.get("candidates", []) if relevant(p.get("title", ""))]
    if not missed:
        prior = [p for p in prior if lib.newest(p) >= start]
    merged = lib.stamp_first_seen(lib.merge_candidates(records + prior, papers), old, now)
    status = "failed" if len(missed) == len(QUERIES) + 2 else "partial" if missed else "ok"
    snapshot = {"checkedAt": now.isoformat(timespec="seconds"), "start": start, "end": end,
                "status": status, "missed": missed, "arxiv": arxiv, "candidates": merged}
    if status == "ok":
        snapshot["lastSuccessAt"] = snapshot["checkedAt"]
    else:
        last = old.get("lastSuccessAt")
        if last:
            snapshot["lastSuccessAt"] = last
    return snapshot


def validate(source, previous, today):
    if source.get("storage") != "cloud" or not source["issues"]:
        raise ValueError("missing live source")
    issues = sorted(source["issues"], key=lambda r: r["end"])
    seen = set()
    for number, issue in enumerate(issues, 1):
        issue["number"] = f"{number:02d}"
        end = date.fromisoformat(issue["end"])
        if (end.weekday() != 4 or end in seen or end - timedelta(days=6) != date.fromisoformat(issue["start"])
                or not end <= date.fromisoformat(issue["checked"]) <= today):
            raise ValueError("invalid date")
        seen.add(end)
        if issue["coverage"] not in ("progress", "partial", "none") or not all(
                issue[k].strip() for k in ("headline", "finding", "scope")):
            raise ValueError("incomplete report")
        if issue["coverage"] == "progress" and not issue["studies"]:
            raise ValueError("missing study")
        if issue["coverage"] == "none" and (issue["studies"] or "本期无重大进展（在本次已核查来源范围内）" not in issue["finding"]):
            raise ValueError("invalid empty report")
        if len(issue["reading"]) > 2 or (not issue["reading"] and issue["coverage"] != "partial"):
            raise ValueError("reading list")
        urls = [u for title, reason, u in issue["reading"]]
        for p in issue["studies"]:
            if p["topic"] not in ("CFET", "MOSFET") or not p["links"] or not p["metrics"] or not all(
                    p[k].strip() for k in "title label source date kind publication evidence depth structure mechanism manufacturing limit".split()):
                raise ValueError("incomplete study")
            urls.extend(u for name, u in p["links"])
        if any(urlparse(u).scheme != "https" or not urlparse(u).hostname for u in urls):
            raise ValueError("unsafe source URL")
    required_history = {i["end"] for i in previous if i.get("generatedBy") != AUTO_MARKER}
    if not required_history <= {i["end"] for i in issues}:
        raise ValueError("missing history")
    return issues[::-1]


def merge_issues(previous, incoming):
    """Merge reviewed upstream reports over local fallbacks and assign stable numbers."""
    by_end = {issue["end"]: deepcopy(issue) for issue in previous if issue.get("end")}
    for issue in incoming or []:
        by_end[issue["end"]] = deepcopy(issue)
    ordered = [by_end[key] for key in sorted(by_end)]
    for number, issue in enumerate(ordered, 1):
        issue["number"] = f"{number:02d}"
    return ordered[::-1]


def historical_reading(issues):
    rows, seen = [], set()
    for issue in issues:
        if issue.get("generatedBy") == AUTO_MARKER:
            continue
        for study in issue.get("studies", []):
            links = [(label, url) for label, url in study.get("links", []) if str(url).startswith("https://")]
            key = (study.get("title"), study.get("source"))
            if not links or key in seen or len(rows) >= 2:
                continue
            seen.add(key)
            label, url = links[0]
            rows.append([
                f"{study.get('label', '既有报告')}｜{study.get('title', '研究卡片')}",
                f"先核对结构与机制，再比较指标条件和制造限制：{study.get('limit', '证据边界见既有卡片。')}（回溯阅读，非本周期新论文）",
                url,
            ])
    return rows


def make_fallback_issue(issues, leads, now):
    friday = latest_friday(now)
    start, end = issue_period(friday)
    rows = leads.get("candidates") if isinstance(leads.get("candidates"), list) else []
    period_leads = leads_in_period(rows, start, end, now.date())
    status = leads.get("status")
    missed = list(leads.get("missed") or [])
    reading = historical_reading(issues)
    if period_leads:
        headline = f"本周自动索引发现 {len(period_leads)} 条待核线索"
    elif status == "ok":
        headline = "本周自动检索完成，原文核查待续"
    else:
        headline = "本周自动检索覆盖受限，保留既有核查记录"
    if period_leads:
        lead_sentence = f"滚动索引中共有 {len(period_leads)} 条记录落在本周期或于本周期首次发现，已在“新论文线索”单独列出，均未进入研究卡片。"
    else:
        lead_sentence = "本次滚动索引未检出落在本周期的新线索；这不等于领域没有进展。"
    if status != "ok":
        detail = "；".join(missed[:4]) or "部分来源未返回"
        lead_sentence = f"部分来源未完整返回（{detail}）。{lead_sentence}"
    finding = (
        "检索尚不完整：本期仅完成 Crossref、arXiv 元数据层面的自动检索，尚未逐篇取得并核查原文、补充材料与原始数据。"
        f"{lead_sentence}因此不能判断是否出现实质性进展，本期不作“未发现实质性进展”结论。"
        + ("已附 1—2 条既有报告作为回溯阅读。" if reading else "")
    )
    issue = {
        "number": "99",
        "start": start.isoformat(),
        "end": end.isoformat(),
        "checked": now.date().isoformat(),
        "coverage": "partial",
        "headline": headline,
        "finding": finding,
        "studies": [],
        "scope": (
            f"自动周报区间 {start.isoformat()}—{end.isoformat()}（北京时间，含首尾）；仅检查 Crossref、arXiv（必要时 DataCite）书目元数据。"
            "不把未核查全文的线索写成研究卡片，也不由自动脚本推断性能、机制或复现配方。原站核查版到达后会自动替换本期兜底报告。"
        ),
        "reading": reading,
        "generatedBy": AUTO_MARKER,
    }
    return issue


def main():
    now = datetime.now(BEIJING)
    old = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
    previous = old.get("issues", [])
    leads = old.get("leads", {})
    upstream_ok = True
    try:
        data = json.loads(lib.fetch(SOURCE, {"check": int(now.timestamp())}, "application/json"))
        incoming = validate(data, previous, now.date())
    except Exception as error:
        print("Reviewed source unavailable or invalid:", type(error).__name__)
        upstream_ok = False
        incoming = []
    issues = merge_issues(previous, incoming)
    friday = latest_friday(now).isoformat()
    if leads.get("end") != friday or leads.get("status") in (None, "failed"):
        papers = [dict(p, title=p.get("originalTitle", p["title"])) for issue in issues for p in issue.get("studies", [])]
        leads = discover(now, leads, papers)
    if not any(issue.get("end") == friday for issue in issues):
        issues = merge_issues(issues, [make_fallback_issue(issues, leads, now)])
    latest = issues[0]
    if latest.get("end") != friday:
        sync = "pending"
    elif latest.get("generatedBy") == AUTO_MARKER:
        sync = "automatic"
    else:
        sync = "current" if upstream_ok else "failed"
    snapshot = {"issues": issues, "leads": leads, "sync": sync}
    temp = OUT.with_suffix(".tmp")
    temp.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    temp.replace(OUT)
    print(latest["end"], sync, leads.get("status"), len(leads.get("candidates", [])), leads.get("missed", []))
    return 0


if __name__ == "__main__":
    sys.exit(main())