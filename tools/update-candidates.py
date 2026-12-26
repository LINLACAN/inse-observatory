"""Find unreviewed InSe leads in public metadata and refresh candidates.json."""

import argparse
from datetime import date, datetime, timedelta, timezone
from hashlib import sha256
from html import unescape
import json
from pathlib import Path
import re
import sys
import time
from unicodedata import normalize
from urllib.error import HTTPError, URLError
from urllib.parse import quote, unquote, urlencode, urlsplit
from urllib.request import Request, urlopen
from xml.etree import ElementTree


BEIJING = timezone(timedelta(hours=8))
CROSSREF = "https://api.crossref.org/works"
ARXIV = "https://export.arxiv.org/api/query"
DATACITE = "https://api.datacite.org/dois"
SOURCE_NAMES = ("Crossref", "arXiv")
LIMIT = 100
ATOM = {"a": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom",
        "os": "http://a9.com/-/spec/opensearch/1.1/"}
RELATION_TYPES = ("has-preprint", "is-preprint-of", "is-identical-to")
TOPIC = re.compile(
    r"\b(?:CVD|MOCVD|MOVPE|MBE|PVD|ALD|HVPE|PVT|STEM|HRTEM|AFM|XRD)\b"
    r"|\b(?:grow(?:th|ing|n)|depos(?:it|ition)|epitax\w*|synthes\w*|nucleat\w*"
    r"|defect\w*|structur\w*|vacanc\w*|oxid\w*|etch\w*|phase\w*"
    r"|stacking|Raman|grain\w*|dislocat\w*|crystall\w*|nanoflak\w*|thin films?"
    r"|microgravity|Bridgman|space station|spaceflight|ground-based)\b",
    re.IGNORECASE,
)
FORMULA = re.compile(r"\bInSe\b", re.IGNORECASE)
OTHER_PHASE = re.compile(
    r"\bIn\s*2\s*Se\s*3\b|\b(?:diindium triselenide|indium sesquiselenide)\b",
    re.IGNORECASE,
)
MATERIAL_NAME = re.compile(r"\bindium\s+(?:mono)?selenide\b", re.IGNORECASE)
MATERIAL_CONTEXT = re.compile(r"\b(?:selenide|chalcogenide|van der Waals|nanoflake|monolayer|crystal)\b|\b2D\b", re.IGNORECASE)
ARXIV_ID = re.compile(r"(\d{4}\.\d{4,5}|[a-z][a-z0-9.\-]*/\d{7})(?:v\d+)?$", re.IGNORECASE)


class SourceError(Exception):
    """A source could not be checked reliably."""


def plain(value):
    """Strip metadata markup and coalesce whitespace without changing formulas."""
    if not isinstance(value, str):
        return ""
    return " ".join(re.sub(r"<[^>]+>", "", unescape(value)).split())


def title_key(title):
    """Match styling and punctuation variants while preserving phase labels."""
    return "".join(c for c in normalize("NFKC", plain(title)).casefold() if c.isalnum())


def doi_key(value):
    if not isinstance(value, str):
        return ""
    value = unquote(value.strip())
    value = re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", value, flags=re.I)
    return value.lower() if re.fullmatch(r"10\.\d{4,9}/[^\s<>?#]+", value) else ""


def arxiv_key(value):
    if not isinstance(value, str):
        return ""
    value = value.strip()
    if value.startswith(("http://", "https://")):
        parsed = urlsplit(value)
        if parsed.hostname not in ("arxiv.org", "www.arxiv.org", "export.arxiv.org"):
            return ""
        value = re.sub(r"^/(?:abs|pdf|html)/", "", parsed.path)
    value = re.sub(r"^(?:arxiv:\s*|10\.48550/arxiv\.)", "", value, flags=re.I)
    value = value.removesuffix(".pdf")
    match = ARXIV_ID.fullmatch(value)
    return match[1].lower() if match else ""


def is_relevant(title, abstract):
    """Keep explicit InSe or context-supported indium selenide, plus a tracked topic."""
    title, abstract = (normalize("NFKC", text) for text in (title, abstract))
    has_title_formula = FORMULA.search(title)
    has_abstract_formula = FORMULA.search(abstract)
    if OTHER_PHASE.search(title) and not has_title_formula:
        return False
    if has_title_formula and has_title_formula[0] == "INSE":
        if not (MATERIAL_NAME.search(abstract) or MATERIAL_CONTEXT.search(title + " " + abstract)):
            return False
    name_match = MATERIAL_NAME.search(title) and not OTHER_PHASE.search(abstract)
    if not (has_title_formula or has_abstract_formula or name_match):
        return False
    return bool(TOPIC.search(title + " " + abstract))


def exact_date(value):
    try:
        return date.fromisoformat(value[:10]).isoformat()
    except (TypeError, ValueError):
        return ""


def arxiv_date(value):
    """Convert timestamped arXiv event dates to the review calendar."""
    try:
        timestamp = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if timestamp.tzinfo is not None:
            return timestamp.astimezone(BEIJING).date().isoformat()
    except (AttributeError, ValueError):
        return ""
    return exact_date(value)


def crossref_date(record):
    keys = ("posted", "published-online", "published", "issued", "published-print")
    if record.get("type") != "posted-content":
        keys = keys[1:]
    for key in keys:
        parts = (record.get(key) or {}).get("date-parts", [])
        if parts and len(parts[0]) == 3:
            try:
                return date(*parts[0]).isoformat()
            except (TypeError, ValueError):
                continue
    return ""


def related_preprints(record):
    relations = record.get("relation", {})
    if not isinstance(relations, dict):
        return []
    return [
        relation.get("id", "")
        for kind in RELATION_TYPES
        for relation in relations.get(kind, [])
        if isinstance(relation, dict)
    ]


def make_crossref_candidate(record, start, end):
    titles = record.get("title") or []
    title = plain(titles[0]) if titles else ""
    doi = doi_key(record.get("DOI"))
    published = crossref_date(record)
    if not title or not doi or not start <= published <= end:
        return None
    if record.get("type") in {"component", "dataset", "reference-entry", "book-chapter", "journal-issue"}:
        return None
    if not is_relevant(title, plain(record.get("abstract"))):
        return None
    formats = {
        "journal-article": "journal-article",
        "posted-content": "preprint" if record.get("subtype") == "preprint" else "unknown",
    }
    arxiv_id = next((key for ref in [doi, *related_preprints(record)] if (key := arxiv_key(ref))), "")
    if arxiv_id and doi.startswith("10.48550/"):
        return None  # arXiv itself supplies the authoritative version history.
    journal = record.get("container-title") or []
    candidate = {
        "id": "doi:" + doi, "title": title[:500],
        "publicationType": formats.get(record.get("type"), "unknown"),
        "date": published, "doi": doi, "url": "https://doi.org/" + quote(doi, safe="/():-.;"),
        "source": "Crossref",
    }
    if arxiv_id:
        candidate["arxivId"] = arxiv_id
    if journal and plain(journal[0]):
        candidate["journal"] = plain(journal[0])[:180]
    return candidate


def arxiv_candidate(entry, start, end):
    def get(name):
        node = entry.find(name, ATOM)
        return plain("".join(node.itertext())) if node is not None else ""

    title = get("a:title")
    published = arxiv_date(get("a:published"))
    revised = arxiv_date(get("a:updated"))
    arxiv_id = arxiv_key(get("a:id"))
    if not title or not published or not arxiv_id or not start <= max(published, revised) <= end:
        return None
    if not is_relevant(title, get("a:summary")):
        return None
    candidate = {
        "id": "arxiv:" + arxiv_id, "title": title[:500], "publicationType": "preprint",
        "date": published, "arxivId": arxiv_id, "url": "https://arxiv.org/abs/" + arxiv_id,
        "source": "arXiv",
    }
    if revised > published:
        candidate["versionDate"] = revised
    doi = doi_key(get("arxiv:doi"))
    if doi:
        candidate["doi"] = doi
    return candidate


def datacite_candidate(record, start, end):
    """Use only versioned dates explicitly deposited in an arXiv DOI record."""
    attributes = record.get("attributes", {})
    doi = doi_key(attributes.get("doi"))
    arxiv_id = arxiv_key(doi)
    if not doi.startswith("10.48550/arxiv.") or not arxiv_id:
        return None
    titles = attributes.get("titles") or []
    title = plain(titles[0].get("title")) if titles else ""
    abstract = " ".join(
        plain(description.get("description"))
        for description in attributes.get("descriptions", [])
        if description.get("descriptionType") == "Abstract"
    )
    if not title or not is_relevant(title, abstract):
        return None
    submitted, updated = {}, {}
    for entry in attributes.get("dates", []):
        version = re.fullmatch(r"v([1-9]\d*)", entry.get("dateInformation") or "")
        event = arxiv_date(entry.get("date"))
        if not version or not event:
            continue
        if entry.get("dateType") == "Submitted":
            submitted[int(version[1])] = event
        elif entry.get("dateType") == "Updated":
            updated[int(version[1])] = event
    published = submitted.get(1)
    if not published:
        return None
    versions = updated | submitted
    latest = max(versions)
    revised = versions[latest]
    if not start <= max(published, revised) <= end:
        return None
    candidate = {
        "id": "arxiv:" + arxiv_id, "title": title[:500], "publicationType": "preprint",
        "date": published, "doi": doi, "arxivId": arxiv_id,
        "url": "https://arxiv.org/abs/" + arxiv_id, "source": "arXiv / DataCite",
    }
    if latest > 1 and revised >= published:
        candidate["versionDate"] = revised
        candidate["versionLabel"] = f"v{latest}"
    # The publisher DOI connects an arXiv preprint to the corresponding journal work.
    publication = next((
        key for relation in attributes.get("relatedIdentifiers", [])
        if relation.get("relationType") in ("IsPreprintOf", "IsIdenticalTo")
        if (key := doi_key(relation.get("relatedIdentifier"))) and not key.startswith("10.48550/")
    ), "")
    if publication:
        candidate["doi"] = publication
    return candidate


def fetch(endpoint, params, accept):
    """Bound request size and retry a transient source error once."""
    request = Request(endpoint + "?" + urlencode(params), headers={
        "Accept": accept,
        "User-Agent": "InSe-Observatory/1.0 (https://github.com/LINLACAN/inse-observatory)",
    })
    for attempt in range(2):
        try:
            with urlopen(request, timeout=16) as response:
                data = response.read(4_000_001)
                if len(data) > 4_000_000:
                    raise SourceError("response exceeded the size limit")
                return data
        except HTTPError as exc:
            if attempt or exc.code not in (429, 500, 502, 503, 504):
                raise SourceError(f"HTTP {exc.code}") from exc
            if exc.code == 429:
                delay = exc.headers.get("Retry-After", "10")
                if not delay.isdecimal() or int(delay) > 20:
                    raise SourceError("HTTP 429 (retry after this run)") from exc
                time.sleep(max(4, int(delay)))
                continue
        except (URLError, TimeoutError, OSError) as exc:
            if attempt:
                raise SourceError("request timed out or network is unavailable") from exc
        time.sleep(4)
    raise SourceError("request failed")


def find_crossref(start, end):
    results = []
    for title in ("InSe", "indium selenide"):
        params = {"query.title": title, "filter": f"from-pub-date:{start},until-pub-date:{end}", "rows": 150}
        try:
            response = json.loads(fetch(CROSSREF, params, "application/json"))
            records = response["message"]["items"]
        except (ValueError, KeyError, TypeError) as exc:
            raise SourceError("invalid response") from exc
        if response.get("status") != "ok" or not isinstance(records, list):
            raise SourceError("invalid response")
        results.extend(candidate for record in records if (candidate := make_crossref_candidate(record, start, end)))
    return results


def find_arxiv(start, end):
    params = {"search_query": 'ti:InSe OR ti:"indium selenide" OR abs:"indium monoselenide"',
              "sortBy": "lastUpdatedDate", "sortOrder": "descending", "max_results": 150}
    try:
        feed = ElementTree.fromstring(fetch(ARXIV, params, "application/atom+xml"))
    except ElementTree.ParseError as exc:
        raise SourceError("invalid Atom response") from exc
    entries = feed.findall("a:entry", ATOM)
    total = feed.findtext("os:totalResults", namespaces=ATOM)
    error_entry = any("/api/errors" in entry.findtext("a:id", default="", namespaces=ATOM) for entry in entries)
    if feed.tag != "{" + ATOM["a"] + "}feed" or total is None or not total.isdecimal() or error_entry:
        raise SourceError("invalid Atom response")
    if (int(total) > 0) != bool(entries):
        raise SourceError("incomplete Atom response")
    return [candidate for entry in entries if (candidate := arxiv_candidate(entry, start, end))]


def find_arxiv_datacite(start, end):
    params = {"prefix": "10.48550", "query": 'titles.title:(InSe OR "indium selenide" OR "indium monoselenide")',
              "sort": "-updated", "page[size]": 100}
    try:
        response = json.loads(fetch(DATACITE, params, "application/vnd.api+json"))
        records = response["data"]
    except (ValueError, KeyError, TypeError) as exc:
        raise SourceError("invalid DataCite response") from exc
    if not isinstance(records, list) or response.get("errors"):
        raise SourceError("invalid DataCite response")
    return [candidate for record in records if (candidate := datacite_candidate(record, start, end))]


def identities(record):
    keys = set()
    title = title_key(record.get("title"))
    if title:
        keys.add("title:" + title)
    doi = doi_key(record.get("doi"))
    if doi:
        keys.add("doi:" + doi)
    for value in (record.get("arxivId"), record.get("preprintUrl"), record.get("url"), doi):
        arxiv_id = arxiv_key(value)
        if arxiv_id:
            keys.add("arxiv:" + arxiv_id)
    return keys


def newest(record):
    return record.get("versionDate") or record["date"]


def merge_candidates(records, curated):
    """Prefer a journal record over the same work as a preprint."""
    priority = {"journal-article": 2, "preprint": 1, "unknown": 0}
    rows = [*curated, *records]
    parents = list(range(len(rows)))
    owner = {}

    def group(index):
        while index != parents[index]:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    for index, record in enumerate(rows):
        for identity in identities(record):
            parents[group(index)] = group(owner.setdefault(identity, index))

    seen = {group(index) for index in range(len(curated))}
    ranked = sorted(
        range(len(curated), len(rows)),
        key=lambda index: (priority.get(rows[index]["publicationType"], 0), newest(rows[index])),
        reverse=True,
    )
    result = []
    for index in ranked:
        key = group(index)
        if key not in seen:
            result.append(rows[index])
            seen.add(key)
    result.sort(key=lambda row: (newest(row), row["id"]), reverse=True)
    return result[:LIMIT]


def stamp_first_seen(records, previous, now):
    """Record when a lead first entered the rolling index without rewriting old history."""
    prior = {row.get("id"): row for row in (previous or {}).get("candidates", []) if isinstance(row, dict)}
    current = now.isoformat(timespec="seconds")
    stamped = []
    for row in records:
        old = prior.get(row.get("id"))
        seen = (old or {}).get("firstSeenAt") or row.get("firstSeenAt")
        if not seen:
            # Leads present before stamping was introduced keep their publication date;
            # a genuinely new identifier gets the actual first-seen timestamp.
            seen = newest(old) if old is not None else current
        stamped.append({**row, "firstSeenAt": seen})
    return stamped


def locate(checked, days, curated, previous):
    start = (checked.date() - timedelta(days=days - 1)).isoformat()
    end = checked.date().isoformat()
    now = checked.isoformat(timespec="seconds")
    sources, collected = [], []
    used_fallback = False
    for name, discover in (("Crossref", find_crossref), ("arXiv", find_arxiv)):
        report = {"name": name, "status": "ok", "count": 0}
        try:
            records = discover(start, end)
        except SourceError as exc:
            print(f"{name}: {exc}", file=sys.stderr)
            report["status"] = "failed"
            records = []
            if name == "arXiv":
                try:
                    records = find_arxiv_datacite(start, end)
                except SourceError as fallback_exc:
                    print(f"arXiv / DataCite: {fallback_exc}", file=sys.stderr)
                    report["message"] = "Atom 与 DataCite 均暂不可用"
                else:
                    report["status"] = "ok"
                    report["message"] = "Atom 接口暂不可用，已通过 DataCite 补查 arXiv 登记记录"
                    used_fallback = True
        report["count"] = len(merge_candidates(records, curated))
        sources.append(report)
        collected.extend(records)

    successes = sum(source["status"] == "ok" for source in sources)
    old = previous.get("candidates", [])
    complete = successes == len(SOURCE_NAMES) and not used_fallback
    if complete:
        old = [record for record in old if newest(record) >= start]
    status = "ok" if complete else "partial" if successes else "failed"
    merged = stamp_first_seen(merge_candidates([*collected, *old], curated), previous, checked)
    snapshot = {"schemaVersion": 1, "checkedAt": now, "start": start, "end": end, "status": status,
                "sources": sources, "candidates": merged}
    last_success = now if status == "ok" else previous.get("lastSuccessAt")
    if last_success:
        snapshot["lastSuccessAt"] = last_success
    return snapshot


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data.json"))
    parser.add_argument("--output", type=Path, default=Path("candidates.json"))
    parser.add_argument("--days", type=int, default=35, help="rolling search window (21–90 days; default 35)")
    args = parser.parse_args()
    if not 21 <= args.days <= 90:
        parser.error("--days must be within 21 to 90")
    if args.data.resolve() == args.output.resolve():
        parser.error("--output must differ from --data")
    curated = json.loads(args.data.read_text(encoding="utf-8"))["papers"]
    previous = json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else {}
    if previous and previous.get("schemaVersion") != 1:
        parser.error("unrecognized candidates schema")
    snapshot = locate(datetime.now(BEIJING), args.days, curated, previous)
    scratch = args.output.with_name(args.output.name + ".tmp")
    scratch.write_text(json.dumps(snapshot, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    scratch.replace(args.output)
    print(json.dumps({"status": snapshot["status"], "total": len(snapshot["candidates"]), "sources": snapshot["sources"]}))


if __name__ == "__main__":
    main()
