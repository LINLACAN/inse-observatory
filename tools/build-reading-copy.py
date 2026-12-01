from html import escape
import json
from pathlib import Path

SITE = Path(__file__).resolve().parents[1]

def read(path):
    return path.read_text(encoding='utf-8')

def write(path, data):
    path.write_text(data, encoding='utf-8')

def build_reading_copy():
    record = json.loads(read(SITE / "data.json"))
    def item(title, value):
        return f'<dt>{title}</dt><dd>{escape(str(value))}</dd>' if value else ""
    def a(url, title):
        return f'<a href="{escape(url, quote=True)}">{escape(title)}</a>' if url.startswith(("https://", "http://")) else escape(title)
    parts = ['<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>InSe 薄片生长研究动态 · 文献与期次</title><link rel="stylesheet" href="./style.css"><main class="v3-static-reading"><h1 class="display h2">InSe 薄片生长研究动态</h1>']
    parts.append('<p>资料截至 '+escape(record["meta"]["updatedAt"])+' · <a href="#issues">更新档案</a> · <a href="#papers">论文库</a></p>')
    index = {paper["id"]:paper for paper in record["papers"]}
    parts.append('<h2 id="issues">更新档案</h2>')
    for issue in record["issues"]:
        rec = "".join(f'<li><a href="#{escape(identifier)}">{escape(index[identifier]["titleZh"])}</a></li>' for identifier in issue.get("recommended",[]) if identifier in index)
        log = "".join(f'<li>{a(row.get("url",""),row.get("query","原始来源"))}<p>{escape(row.get("result",""))}</p></li>' for row in issue.get("searchLog",[]))
        parts.append(f'<article><h3>{escape(issue["title"])}</h3><p>{escape(issue["start"])} — {escape(issue["end"])}</p><p>{escape(issue["summary"])}</p><dl>{item("核查日期",issue.get("checkedAt"))}{item("检索范围",issue.get("searchScope"))}{item("局限",issue.get("limitations"))}</dl><h4>值得精读</h4><ul>{rec}</ul><h4>检索记录</h4><ul>{log}</ul></article>')
    parts.append('<h2 id="papers">论文库</h2>')
    fields = {
        "date":"发表日期","dateNote":"日期说明","journal":"出版物","method":"制备方法","question":"研究问题",
        "design":"实验设计","mechanism":"关键物理机制","reproducibility":"可复现实验方法","limitations":"局限性",
        "difference":"与既有研究的差异","sourceAccess":"来源核查深度","readingReason":"推荐理由"
    }
    for paper in record["papers"]:
        details = ''.join(item(label,paper.get(field)) for field,label in fields.items())
        details += item("论文类型","预印本 · 未经同行评议" if paper["publicationType"] == "preprint" else "同行评议论文")
        details += item("材料体系","、".join(paper.get("materials",[]))) + item("主题","、".join(paper.get("topics",[])))
        metrics = ''.join(f'<li><strong>{escape(m["label"])}</strong><p>{escape(m["value"])}</p><p>{escape(m.get("conditions") or "测试条件未完整核实，请核查原文。")}</p></li>' for m in paper.get("metrics",[]) if isinstance(m,dict))
        guide = ''.join(f'<li>{escape(str(row))}</li>' for row in paper.get("readingGuide",[]))
        links = "".join(f'<li>{a(row.get("url",""),row.get("label","原始来源"))}</li>' for row in paper.get("sources",[]))
        parts.append(f'<article id="{escape(paper["id"])}"><h3>{escape(paper["titleZh"])}</h3><p lang="en">{escape(paper["title"])}</p><dl>{details}</dl><h4>性能与测试条件</h4><ul>{metrics}</ul><h4>图表阅读顺序</h4><ol>{guide}</ol><h4>原始来源</h4><ul>{links}</ul></article>')
    write(SITE / "reading-copy.html", "\n".join(parts) + "\n</main>\n")

if __name__ == '__main__':
    build_reading_copy()
