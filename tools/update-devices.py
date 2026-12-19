"""Sync owner-reviewed reports and independent, non-reviewed literature leads."""
import importlib.util
import json
import re
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import urlparse
from xml.etree import ElementTree

SOURCE = "https://inse-research-observatory.justblanket.chatgpt.site/api/devices"
OUT = Path(__file__).resolve().parents[1] / "devices" / "weekly.json"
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
                if lead and item.get("type") in {"journal-article","proceedings-article","posted-content"}:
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
        if bool(entries) != bool(total) or any('/api/errors' in e.findtext('a:id','',lib.ATOM) for e in entries):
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
            raw = lib.fetch(lib.DATACITE, {"prefix":"10.48550", "query":query, "sort":"-updated",
                            "page[size]":100}, "application/vnd.api+json")
            for item in json.loads(raw)["data"]:
                lead = lib.datacite_candidate(item, start, end)
                if lead:
                    records.append(lead)
            arxiv = "DataCite 补查"
        except (lib.SourceError, ValueError, TypeError, KeyError, AttributeError):
            missed.append("DataCite")
            arxiv = "未取得预印本索引"
    prior = [p for p in old.get("candidates", []) if relevant(p["title"])]
    if not missed:
        prior = [p for p in prior if lib.newest(p) >= start]
    return {"checkedAt":now.isoformat(timespec="seconds"), "start":start, "end":end,
            "status":"failed" if len(missed)==len(QUERIES)+2 else "partial" if missed else "ok",
            "missed":missed, "arxiv":arxiv, "candidates":lib.merge_candidates(records+prior, papers)}


def validate(source, previous, today):
    if source.get("storage") != "cloud" or not source["issues"]:
        raise ValueError("missing live source")
    issues = sorted(source["issues"], key=lambda r:r["end"])
    seen = set()
    for n, issue in enumerate(issues, 1):
        end = date.fromisoformat(issue["end"])
        if (end.weekday()!=4 or end in seen or end-timedelta(days=6)!=date.fromisoformat(issue["start"])
                or not end <= date.fromisoformat(issue["checked"]) <= today):
            raise ValueError("invalid date")
        seen.add(end)
        issue["number"] = f"{n:02d}"
        if issue["coverage"] not in ("progress","partial","none") or not all(
                issue[k].strip() for k in ("headline","finding","scope")):
            raise ValueError("incomplete report")
        if issue["coverage"]=="progress" and not issue["studies"]:
            raise ValueError("missing study")
        if issue["coverage"]=="none" and (issue["studies"] or "本期无重大进展（在本次已核查来源范围内）" not in issue["finding"]):
            raise ValueError("invalid empty report")
        if len(issue["reading"])>2 or (not issue["reading"] and issue["coverage"]!="partial"):
            raise ValueError("reading list")
        urls = [u for title, reason, u in issue["reading"]]
        for p in issue["studies"]:
            if p["topic"] not in ("CFET","MOSFET") or not p["links"] or not p["metrics"] or not all(
                    p[k].strip() for k in "title label source date kind publication evidence depth structure mechanism manufacturing limit".split()):
                raise ValueError("incomplete study")
            urls.extend(u for name,u in p["links"])
        if any(urlparse(u).scheme!="https" or not urlparse(u).hostname for u in urls):
            raise ValueError("unsafe source URL")
    if not {i["end"] for i in previous} <= {i["end"] for i in issues}:
        raise ValueError("missing history")
    return issues[::-1]


def main():
    now = datetime.now(lib.BEIJING)
    old = json.loads(OUT.read_text(encoding="utf8")) if OUT.exists() else {}
    issues = old.get("issues", [])
    ok = True
    try:
        data = json.loads(lib.fetch(SOURCE, {"check":int(now.timestamp())}, "application/json"))
        issues = validate(data, issues, now.date())
    except Exception as error:
        print("Reviewed source unavailable or invalid:",type(error).__name__)
        if not issues:
            raise
        ok = False
    papers = [dict(p, title=p.get("originalTitle",p["title"])) for i in issues for p in i["studies"]]
    leads = old.get("leads", {})
    if "--retry" not in sys.argv or not leads or leads.get("missed") or issues!=old.get("issues"):
        leads = discover(now, leads, papers)
    friday = now.date() - timedelta(days=(now.weekday()-4)%7)
    current = issues[0]["end"] == friday.isoformat()
    snapshot = {"issues":issues,"leads":leads,"sync":"failed" if not ok else "current" if current else "pending"}
    temp = OUT.with_suffix(".tmp")
    temp.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2)+"\n", encoding="utf8")
    temp.replace(OUT)
    print(issues[0]["end"],snapshot["sync"],leads["status"],len(leads["candidates"]),leads["missed"])
    if not ok or leads["status"]=="failed" or ("--retry" in sys.argv and not current):
        sys.exit(1)


if __name__=="__main__":
    main()
