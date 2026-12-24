#!/usr/bin/env python3
"""Heuristic candidate extraction from marathon threads (shared pipeline helpers)."""
import json
import re
from html import unescape
from pathlib import Path

from marathon_config import SLUGS

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent


JP_RE = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f々〆ヵヶー]")


def load_thread(season):
    slug = SLUGS[season]
    tid = json.loads((ROOT / "data" / "marathon-threads.json").read_text())[season].rstrip("/").split("/")[-1]
    path = BASE / "raw" / f"{slug}-{tid}.json"
    return json.loads(path.read_text())


def load_stats(season):
    return json.loads((ROOT / "data" / "all_stats.json").read_text())[season]


def html_to_text(html):
    if not html:
        return ""
    s = html
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</p>|</div>|</li>|</h\d>|</tr>", "\n", s, flags=re.I)
    s = re.sub(r"</t[dh]>", " | ", s, flags=re.I)
    s = re.sub(r"<img[^>]*alt=\"([^\"]*)\"[^>]*>", r"\1", s, flags=re.I)
    s = re.sub(r"<img[^>]*title=\"([^\"]*)\"[^>]*>", r"\1", s, flags=re.I)
    s = re.sub(r"<[^>]+>", "", s)
    s = unescape(s).replace("\xa0", " ")
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def cell_text(cell):
    c = re.sub(r"<br\s*/?>", " ", cell)
    c = re.sub(r"<img[^>]*alt=\"([^\"]*)\"[^>]*>", r"\1", c)
    c = re.sub(r"<[^>]+>", " ", c)
    return re.sub(r"\s+", " ", unescape(c)).strip()


def extract_tables(html):
    tables = []
    for m in re.finditer(r"<table.*?</table>", html or "", re.S | re.I):
        rows = []
        for rm in re.finditer(r"<tr.*?</tr>", m.group(0), re.S | re.I):
            cells = [cell_text(c) for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", rm.group(0), re.S | re.I)]
            if any(cells):
                rows.append(cells)
        if rows:
            tables.append(rows)
    return tables


def posts_by_user(thread):
    out = {}
    for post in thread["posts"]:
        out.setdefault((post.get("username") or "").lower(), []).append(post)
    return out


RESULT_WORDS = re.compile(
    r"total|result|final|wrap|finished|done|pages|characters|sources|時間|合計|結果|まとめ|読了|読み終わ",
    re.I,
)

TABLE_HEADER_WORDS = re.compile(
    r"title|book|source|manga|novel|pages?|time|char|title|作品|本|時間|ページ|文字|読んだ", re.I
)


def is_results_table(rows):
    flat = " ".join(c for row in rows[:2] for c in row)
    has_header = bool(TABLE_HEADER_WORDS.search(flat))
    has_jp = any(JP_RE.search(c) for row in rows for c in row)
    return has_jp and has_header


def find_result_posts(posts):
    """Best-effort results posts ordered chronologically."""
    tables = []
    texty = []
    for p in posts:
        html = p.get("cooked") or ""
        ts = extract_tables(html)
        jp_tables = [t for t in ts if is_results_table(t)]
        if jp_tables:
            tables.append(p)
        txt = html_to_text(html)
        if RESULT_WORDS.search(txt) and JP_RE.search(txt):
            texty.append(p)
    if tables:
        last = tables[-1]
        return [last]
    if texty:
        return [texty[-1]]
    jp_posts = [p for p in posts if JP_RE.search(html_to_text(p.get("cooked") or ""))]
    return [jp_posts[-1]] if jp_posts else posts[-1:]


def parse_time_seconds(value):
    """Parse a time cell/snippet. Returns (seconds|None, confidence|None, note)."""
    if not value:
        return None, None, None
    s = value.strip().lower()
    s = s.replace("：", ":")
    # h:m:s or h:m
    m = re.fullmatch(r"(\d+):(\d{1,2})(?::(\d{1,2}))?", s)
    if m:
        h, mi, sec = int(m.group(1)), int(m.group(2)), int(m.group(3) or 0)
        return h * 3600 + mi * 60 + sec, "exact_reported", None
    total = 0
    found = False
    approx = "~" in s or "approx" in s or "about" in s or "ish" in s or "+" in s or "ぐらい" in s
    for num, unit in re.findall(r"(\d+(?:\.\d+)?)\s*(?:h(?:rs?|ours?)?|時間|時間)", s):
        total += int(float(num) * 3600)
        found = True
    for num in re.findall(r"(\d+(?:\.\d+)?)\s*(?:m(?:ins?|inutes?)?|分)", s):
        total += int(float(num) * 60)
        found = True
    for num in re.findall(r"(\d+(?:\.\d+)?)\s*(?:s(?:ecs?|econds?)?|秒)", s):
        total += int(float(num))
        found = True
    # bare hour phrase like "5 hours" handled above
    if found:
        return total, ("approximate_reported" if approx else "exact_reported"), None
    return None, None, None


def parse_hms_seconds(value):
    if not value or not isinstance(value, str):
        return None
    parts = value.strip().split(":")
    if len(parts) != 3 or any(not p.isdigit() for p in parts):
        return None
    h, m, sec = (int(p) for p in parts)
    return h * 3600 + m * 60 + sec


def clean_title(text):
    t = text.strip()
    t = re.sub(r"\s*\|\s*L\d+\??\s*$", "", t).strip()
    t = re.sub(r"\s*\|.*$", "", t).strip() if re.match(r"^[^|]+\s*\|", t) else t
    t = re.sub(r"^[\s•*\-–—>]+", "", t).strip()
    t = re.sub(r"\s+", " ", t).strip(" :：")
    return t


def find_metric_columns(header_row):
    cols = {}
    for idx, cell in enumerate(header_row):
        c = cell.lower()
        if re.search(r"title|book|source|works?|作品|本|書名|タイトル", c):
            cols.setdefault("title", idx)
        if re.search(r"time|時間|分", c):
            cols.setdefault("time", idx)
        if re.search(r"page|ページ|pgs?|頁", c):
            cols.setdefault("pages", idx)
        if re.search(r"char|文字", c):
            cols.setdefault("char", idx)
    return cols


def title_like_ja(text):
    """Keep Japanese title candidates that are not obvious sentence fragments."""
    if not JP_RE.search(text):
        return False
    if len(text) > 60:
        return False
    return True


def extract_ja_runs(text):
    return [m.group(0) for m in re.finditer(r"[^\s|,;:：。、「」『』（）()\[\]【】!?！？0-9A-Za-z+*~〜`\"'“”‘’/\\-]+", text) if JP_RE.search(m.group(0))]


def extract_candidates(post):
    """Extract candidate sources from one post (tables first, then text lines)."""
    html = post.get("cooked") or ""
    tables = [t for t in extract_tables(html) if is_results_table(t)]
    out = []
    for table in tables:
        header = table[0]
        cols = find_metric_columns(header)
        if "title" not in cols:
            # sometimes no header: treat first cell as title
            cols = {"title": 0}
            data_rows = table
        else:
            data_rows = table[1:]
        for row in data_rows:
            if len(row) <= cols["title"]:
                continue
            title = clean_title(row[cols["title"]])
            if not title or re.search(r"^(total|totals|合計|source|title|book)", title, re.I):
                continue
            if not (JP_RE.search(title) or re.search(r"[A-Za-z]{3,}", title)):
                continue
            if re.fullmatch(r"[\d\s.,~+-]+", title):
                continue
            item = {"title": title, "time": None, "pages": None, "characters": None, "notes": None, "post": post["post_number"]}
            if "time" in cols and cols["time"] < len(row):
                item["time"] = row[cols["time"]]
            if "pages" in cols and cols["pages"] < len(row):
                item["pages"] = row[cols["pages"]]
            if "char" in cols and cols["char"] < len(row):
                item["characters"] = row[cols["char"]]
            out.append(item)
    return out
