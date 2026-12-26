"""Shared calendar, lead-window and deterministic reading helpers for weekly publishing."""

from datetime import date, datetime, timedelta, timezone


BEIJING = timezone(timedelta(hours=8))


def latest_friday(value=None):
    """Return the most recent Friday on or before a Beijing calendar date."""
    if value is None:
        value = datetime.now(BEIJING).date()
    elif isinstance(value, datetime):
        value = value.astimezone(BEIJING).date() if value.tzinfo else value.date()
    elif isinstance(value, str):
        value = date.fromisoformat(value[:10])
    if not isinstance(value, date):
        raise TypeError("value must be a date, datetime or ISO date string")
    return value - timedelta(days=(value.weekday() - 4) % 7)


def issue_period(end):
    """The site uses inclusive Saturday-to-Friday periods."""
    end = date.fromisoformat(end) if isinstance(end, str) else end
    return end - timedelta(days=6), end


def candidate_newest(record):
    """Publication date, or the latest version date when a revision is newer."""
    return record.get("versionDate") or record.get("date") or ""


def first_seen_date(record):
    value = record.get("firstSeenAt") or ""
    try:
        return date.fromisoformat(value[:10])
    except ValueError:
        return None


def leads_in_period(records, start, end, checked=None):
    """Select indexed leads published, revised or first seen inside a weekly check.

    ``checked`` widens only the first-seen side, which catches index delays after
    the nominal Friday. Publication dates never move forward into another week.
    """
    start = date.fromisoformat(start) if isinstance(start, str) else start
    end = date.fromisoformat(end) if isinstance(end, str) else end
    checked = date.fromisoformat(checked) if isinstance(checked, str) else checked
    checked = checked or end
    selected = []
    for record in records or []:
        if not isinstance(record, dict):
            continue
        published = candidate_newest(record)[:10]
        in_period = False
        if published:
            try:
                in_period = start <= date.fromisoformat(published) <= end
            except ValueError:
                pass
        seen = first_seen_date(record)
        indexed_late = bool(seen and start <= seen <= checked)
        if in_period or indexed_late:
            selected.append(record)
    return sorted(selected, key=lambda row: (candidate_newest(row), row.get("id", "")), reverse=True)


def _rotation_rank(index, count, end):
    if not count:
        return 0
    ordinal = date.fromisoformat(end).toordinal() if isinstance(end, str) else end.toordinal()
    return (index - ordinal) % count


def select_historical_papers(papers, leads=(), previous_issues=(), end="", limit=2):
    """Pick one or two existing cards for back-reading, with no claim of new work.

    Relevance follows broad title signals from the current leads. Ties rotate by
    ISO Friday date and prefer cards not recommended in the two most recent issues.
    """
    papers = [p for p in papers or [] if isinstance(p, dict) and p.get("id")]
    if not papers:
        return []
    limit = max(1, min(int(limit), 2, len(papers)))
    recent = set()
    for issue in list(previous_issues or [])[:2]:
        recent.update(issue.get("recommended") or [])
    pool = [p for p in papers if p.get("id") not in recent]
    if len(pool) < limit:
        pool = list(papers)

    groups = (
        (("phase", "polytype", "polymorph", "high-pressure", "crystal", "stacking", "rhombohedral", "monoclinic"),
         ("晶体结构", "相选择", "堆垛", "多型", "高压", "crystal", "phase")),
        (("epitaxial", "film", "cvd", "mocvd", "growth", "deposition", "substrate", "miscut", "nucleation"),
         ("气相生长", "CVD", "MOCVD", "外延", "薄膜", "生长")),
        (("defect", "vacancy", "oxidation", "raman", "stem", "afm", "grain", "dislocation"),
         ("缺陷", "氧化", "Raman", "STEM", "AFM", "晶界")),
        (("space", "microgravity", "ground", "bridgman", "spaceflight"),
         ("空间微重力", "空间与地面对照", "Bridgman", "微重力")),
        (("photodetector", "mobility", "transistor", "waveguide", "exciton", "homojunction", "optoelectronic"),
         ("器件", "迁移率", "光电", "激子", "铁电")),
    )
    lead_text = " ".join(str(row.get("title") or "") for row in leads or []).casefold()

    last_seen = {}
    for index, issue in enumerate(previous_issues or []):
        for paper_id in issue.get("recommended") or []:
            last_seen.setdefault(paper_id, index)

    def score(paper):
        text = " ".join(str(value or "") for value in (
            paper.get("title"), paper.get("titleZh"), paper.get("question"), paper.get("method"),
            *list(paper.get("topics") or []), *list(paper.get("tags") or []),
        )).casefold()
        points = 0
        for triggers, targets in groups:
            if any(token.casefold() in lead_text for token in triggers) and any(token.casefold() in text for token in targets):
                points += 1
        return points

    ordered = list(enumerate(pool))
    ordered.sort(key=lambda item: (
        -score(item[1]),
        -(last_seen.get(item[1]["id"], -1)),
        _rotation_rank(item[0], len(pool), end or "2026-01-02"),
        item[1]["id"],
    ))
    return [paper for _, paper in ordered[:limit]]