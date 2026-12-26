"""Guarantee a transparent weekly issue even when the old reviewed source is late.

The publisher never turns an unchecked metadata lead into a paper card. It emits
one of three honest machine-checked states:
  * no-major-progress: the configured sources completed and found no weekly lead;
  * pending-review: leads were found but full-text evidence is still unchecked;
  * search-limited: source coverage was incomplete, so no field-wide conclusion.
A later reviewed issue from the original catalog replaces the generated issue.
"""

import argparse
from datetime import datetime, timedelta
import json
from pathlib import Path
import sys

TOOLS_DIR = Path(__file__).resolve().parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))
from weekly_common import BEIJING, issue_period, latest_friday, leads_in_period, select_historical_papers


AUTO_MARKER = "github-actions-independent-weekly-v1"
SOURCE_ENDPOINTS = {
    "Crossref": "https://api.crossref.org/works",
    "arXiv": "https://export.arxiv.org/api/query",
    "DataCite": "https://api.datacite.org/dois",
}
TYPE_LABELS = {
    "journal-article": "期刊书目（同行评议状态与全文证据待核）",
    "preprint": "预印本（未经同行评议，全文证据待核）",
    "unknown": "出版类型待核",
}


def parse_now(value):
    if not value:
        return datetime.now(BEIJING)
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.astimezone(BEIJING) if parsed.tzinfo else parsed.replace(tzinfo=BEIJING)


def source_is_complete(snapshot, end=None, checked=None):
    if not isinstance(snapshot, dict) or snapshot.get("status") != "ok":
        return False
    statuses = {row.get("name"): row.get("status") for row in snapshot.get("sources", []) if isinstance(row, dict)}
    if statuses.get("Crossref") != "ok" or statuses.get("arXiv") != "ok":
        return False
    # An old successful snapshot must not masquerade as this week's successful scan.
    try:
        stamp = datetime.fromisoformat(str(snapshot.get("checkedAt", "")).replace("Z", "+00:00")).date()
    except ValueError:
        return False
    if end is not None and stamp < end:
        return False
    if checked is not None and stamp > checked:
        return False
    return True


def source_status_text(row):
    status = row.get("status")
    label = {"ok": "已完成", "partial": "部分完成", "failed": "失败"}.get(status, str(status or "未知"))
    message = str(row.get("message") or "").strip()
    return label + ("：" + message if message else "")


def build_search_log(snapshot, period_leads, start, end, recovery=False):
    if recovery:
        return [{
            "query": "补发历史周报 · 当前滚动索引回看",
            "url": SOURCE_ENDPOINTS["Crossref"],
            "result": "当周没有保存独立检索快照；本次仅从当前滚动索引按日期回看，无法还原当周完整来源状态，因此标记检索受限。",
        }]
    rows = []
    for source in snapshot.get("sources", []):
        if not isinstance(source, dict):
            continue
        name = str(source.get("name") or "来源")
        rows.append({
            "query": f"{name} · InSe 主题滚动检索",
            "url": SOURCE_ENDPOINTS.get(name, SOURCE_ENDPOINTS["Crossref"]),
            "result": f"{source_status_text(source)}；滚动窗口 {snapshot.get('start', '')}—{snapshot.get('end', '')} 合并去重后共 {source.get('count', 0)} 条可定位线索。",
        })
    for record in period_leads:
        date = record.get("versionDate") or record.get("date") or "日期待核"
        version = f"，版本 {record['versionLabel']}" if record.get("versionLabel") else ""
        rows.append({
            "query": "线索：" + str(record.get("title") or "未题名"),
            "url": str(record.get("url") or ""),
            "result": f"{TYPE_LABELS.get(record.get('publicationType'), '出版类型待核')}；记录日期 {date}{version}；来自 {record.get('source', '索引')}。自动流程只读取索引元数据，未核查全文，不计入正式论文卡或实质性进展。",
        })
    if not rows:
        rows.append({
            "query": "InSe 主题滚动检索",
            "url": SOURCE_ENDPOINTS["Crossref"],
            "result": "本次未取得可用来源状态；按检索受限处理，不作实质性进展判断。",
        })
    return rows


def make_issue(end, checked, snapshot, papers, previous_issues, start, leads, status_override=None, recovery=False):
    if recovery:
        status = "search-limited"
    elif status_override:
        status = status_override
    elif not source_is_complete(snapshot, end, checked):
        status = "search-limited"
    elif leads:
        status = "pending-review"
    else:
        status = "no-major-progress"

    picks = select_historical_papers(papers, leads, previous_issues, end, limit=2)
    pick_text = "；".join(f"《{paper.get('titleZh') or paper.get('title')}》（{paper.get('date')}，既有文献）" for paper in picks)
    history_text = f"回溯精读 {pick_text}。" if pick_text else "本期暂无可回溯的既有精读卡片。"

    if recovery:
        head = "补发期次：当周自动任务未形成记录，本次仅回看当前滚动索引，无法还原当周完整检索；检索尚不完整，不能据此判断是否出现实质性进展。"
    elif status == "pending-review":
        journal_count = sum(row.get("publicationType") == "journal-article" for row in leads)
        preprint_count = sum(row.get("publicationType") == "preprint" for row in leads)
        other_count = len(leads) - journal_count - preprint_count
        kinds = [f"期刊书目 {journal_count} 条" if journal_count else "", f"预印本 {preprint_count} 条" if preprint_count else "", f"类型待核 {other_count} 条" if other_count else ""]
        kind_text = "、".join(part for part in kinds if part)
        head = f"本期自动索引发现 {len(leads)} 条 InSe 相关新线索（{kind_text}），已列在检索记录中。这些线索尚未完成原文与全文证据核查，因此本期不作实质性进展判断。"
    elif status == "search-limited":
        problems = "、".join(
            f"{row.get('name')}（{source_status_text(row)}）" for row in snapshot.get("sources", [])
            if isinstance(row, dict) and row.get("status") != "ok"
        ) or "来源状态不完整"
        head = f"本期自动索引未能完整返回：{problems}。检索尚不完整，不能据此判断领域是否出现实质性进展；本期不作“本期无重大进展”结论。"
    else:
        head = "本期无重大进展（在本次已核查来源范围内）。自动索引在本次覆盖的 Crossref 与 arXiv 中未检出本周期的新 InSe 相关线索；该结论仅限本次机器检索覆盖范围。"
    summary = head + history_text

    searched = f"{start}—{end}"
    window = f"{snapshot.get('start', '')}—{snapshot.get('end', '')}" if snapshot else "未取得"
    if recovery:
        scope = f"补发周期 {searched}（北京时间，含首尾）。当周独立检索日志缺失，本次只按出版、修订或首次发现日期回看当前滚动索引；不能替代当周检索。"
    else:
        scope = (
            f"本期自动核查周期 {searched}（北京时间，含首尾），滚动检索窗口 {window}。"
            "来源为 Crossref 与 arXiv，必要时由 DataCite 补查 arXiv 登记记录；按 DOI、arXiv 标识与题名去重。"
            "线索仅用于定位原文，未进入正式论文卡片。"
        )
    limitations = (
        "本流程为模型无关的公开元数据自动检索与发布，只读取书目、版本和摘要字段，不逐篇下载或复核全文，"
        "不自动提取性能数值、机制、配方或复现参数，也不自动新增论文卡。"
        "索引覆盖与延迟可能造成遗漏；出现线索时标记“线索待核”，来源不完整时标记“检索受限”。"
        "只有本次配置来源完整返回且本周期未检出线索时，才在已核查来源范围内使用“本期无重大进展”表述。"
    )
    iso = end.isocalendar()
    return {
        "id": f"weekly-{end.isoformat()}",
        "title": f"{iso.year}年第{iso.week}周 · InSe 研究动态",
        "start": start.isoformat(),
        "end": end.isoformat(),
        "checkedAt": checked.isoformat(),
        "status": status,
        "summary": summary,
        "recommended": [paper["id"] for paper in picks],
        "newPaperIds": [],
        "searchScope": scope,
        "searchLog": build_search_log(snapshot, leads, start, end, recovery=recovery),
        "limitations": limitations,
        "generatedBy": AUTO_MARKER,
    }


def ensure_weekly_issue(data, snapshot, now):
    """Fill every missing Friday through the current week; return (data, changed)."""
    original = json.dumps(data, ensure_ascii=False, sort_keys=True)
    issues = list(data.get("issues") or [])
    if not issues:
        raise ValueError("existing data must contain at least one issue")
    papers = data.get("papers") or []
    friday = latest_friday(now)
    latest_existing = max(datetime.fromisoformat(issue["end"]).date() for issue in issues)
    missing = []
    cursor = latest_existing + timedelta(days=7)
    while cursor <= friday:
        missing.append(cursor)
        cursor += timedelta(days=7)
    if not missing:
        # Keep independent-publication metadata stable even if an older sync pass ran first.
        if any(issue.get("generatedBy") == AUTO_MARKER for issue in issues):
            latest = issues[0]
            meta = data.setdefault("meta", {})
            meta["cadence"] = "每周五自动发布（北京时间）"
            meta["scheduleStatus"] = "每周自动检索并发布；原站核查内容可用时自动替换升级"
            meta["snapshotStatus"] = f"周报更新至 {latest['end']}（核查 {latest['checkedAt']}），证据范围与状态见更新档案。"
            changed = json.dumps(data, ensure_ascii=False, sort_keys=True) != original
            if changed:
                meta["snapshotGeneratedAt"] = now.isoformat(timespec="seconds")
            return data, changed
        return data, False

    snapshot = snapshot if isinstance(snapshot, dict) else {}
    all_records = snapshot.get("candidates") if isinstance(snapshot.get("candidates"), list) else []
    for index, end in enumerate(missing):
        start, _ = issue_period(end)
        is_current = end == friday and index == len(missing) - 1
        recovery = not is_current
        checked_limit = now.date() if is_current else end
        leads = leads_in_period(all_records, start, end, checked_limit) if all_records else []
        ordered = sorted(issues, key=lambda issue: (issue["end"], issue.get("checkedAt", "")), reverse=True)
        issue = make_issue(end, now.date(), snapshot if is_current else {}, papers, ordered, start, leads, recovery=recovery)
        issues.append(issue)

    issues.sort(key=lambda issue: (issue["end"], issue.get("checkedAt", "")), reverse=True)
    data["issues"] = issues
    latest = issues[0]
    meta = data.setdefault("meta", {})
    meta["updatedAt"] = latest["checkedAt"]
    meta["cadence"] = "每周五自动发布（北京时间）"
    meta["scheduleStatus"] = "每周自动检索并发布；原站核查内容可用时自动替换升级"
    meta["snapshotStatus"] = f"周报更新至 {latest['end']}（核查 {latest['checkedAt']}），证据范围与状态见更新档案。"
    meta["snapshotGeneratedAt"] = now.isoformat(timespec="seconds")
    changed = json.dumps(data, ensure_ascii=False, sort_keys=True) != original
    return data, changed


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", type=Path, default=Path("data.json"))
    parser.add_argument("--candidates", type=Path, default=Path("candidates.json"))
    parser.add_argument("--now", help="ISO timestamp for reproducible tests (Asia/Shanghai when naive)")
    parser.add_argument("--check-due", action="store_true", help="exit 0 only when this week's issue is missing")
    args = parser.parse_args()
    now = parse_now(args.now)
    data = json.loads(args.data.read_text(encoding="utf-8"))
    if args.check_due:
        friday = latest_friday(now).isoformat()
        due = not any(issue.get("end", "") >= friday for issue in data.get("issues", []))
        return 0 if due else 1
    snapshot = json.loads(args.candidates.read_text(encoding="utf-8")) if args.candidates.exists() else {}
    updated, changed = ensure_weekly_issue(data, snapshot, now)
    if changed:
        scratch = args.data.with_name(args.data.name + ".tmp")
        scratch.write_text(json.dumps(updated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        scratch.replace(args.data)
    latest = updated["issues"][0]
    print(json.dumps({"issue": latest["id"], "status": latest["status"], "changed": changed}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main())