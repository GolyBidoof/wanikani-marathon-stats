#!/usr/bin/env python3
"""Auto-draft table-based curation candidates and report mismatches for manual review."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_candidates import (  # noqa: E402
    SLUGS,
    cell_text,
    extract_tables,
    html_to_text,
    load_stats,
    load_thread,
    parse_hms_seconds,
    posts_by_user,
)

HEADER_TITLE = re.compile(r"title|book|source|manga|novel|works?|作品|本|書名|タイトル|名前|name", re.I)
HEADER_TIME = re.compile(r"time|時間|minutes|mins|分", re.I)
HEADER_PAGES = re.compile(r"pages?|pgs?|ページ|頁", re.I)
HEADER_CHARS = re.compile(r"char|文字", re.I)
SKIP_TITLE = re.compile(r"^(total|totals|subtotal|sub-total|合計|小計|source|sources|title|book|participant|user|名前|作品名|時間|ページ|goal|result|results)$", re.I)


def norm_title(text):
    t = cell_text(text)
    t = re.sub(r"\s*\|\s*L\d+[^|]*$", "", t).strip()
    if re.search(r"\(\d+\+?\??\)\s*$", t):
        t = re.sub(r"\s*\(\d+\+?\??\)\s*$", "", t).strip()
    t = re.sub(r"^[-–—•*\s]+", "", t).strip()
    # strip leading Discourse emoji alt tokens such as "books: " or "woman_elf: "
    m = re.match(r"^([a-z0-9_+\-]+(?:\s*:\s*[a-z0-9_+\-]+)*)\s*:\s*(.+)$", t)
    if m and re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", m.group(2)):
        t = m.group(2).strip()
    t = re.sub(r"^image(?: image)?\s*\d+×\d+\s*[^|]*\|\s*", "", t).strip()
    t = re.sub(r"\s+", " ", t).strip(" :：")
    return t


def parse_number_cell(cell, kind):
    """Return (value, confidence, note)."""
    if cell is None:
        return None, None, None
    s = cell_text(cell).strip()
    if not s or s in ("-", "—", "?", "??", "n/a", "N/A", ":x:", ":white_check_mark:"):
        return None, None, None
    s_clean = s.replace(",", "").replace("−", "-")
    approx = bool(re.search(r"[~〜]|approx|about|ish|maybe|around|→|–|-", s_clean, re.I)) and not re.fullmatch(r"\d+(?:\.\d+)?", s_clean)
    if kind == "time":
        sec = None
        m = re.fullmatch(r"(\d+):(\d{1,2})(?::(\d{1,2}))?", s_clean)
        if m:
            sec = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + int(m.group(3) or 0)
        if sec is None and re.fullmatch(r"\d+(?:\.\d+)?", s_clean):
            return int(float(s_clean) * 60), ("approximate_reported" if approx else "exact_reported"), None
        if sec is None:
            total = 0
            found = False
            for num, unit in re.findall(r"(\d+(?:\.\d+)?)\s*(h(?:rs?|ours?)?(?:\s*\d+\s*m(?:in)?)?|hours?|hrs?|時間)", s_clean, re.I):
                total += int(float(num) * 3600)
                found = True
            # handle "1hr 5m" via general unit regex
            if not found:
                for num in re.findall(r"(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|時間)", s_clean, re.I):
                    total += int(float(num) * 3600)
                    found = True
            for num in re.findall(r"(\d+(?:\.\d+)?)\s*(?:m|min|mins|minute|minutes|分)", s_clean, re.I):
                total += int(float(num) * 60)
                found = True
            for num in re.findall(r"(\d+(?:\.\d+)?)\s*(?:s|sec|secs|second|seconds|秒)", s_clean, re.I):
                total += int(float(num))
                found = True
            if found and total > 0:
                sec = total
        if sec is None:
            return None, None, f"unparsed time cell '{s}'"
        return sec, ("approximate_reported" if approx else "exact_reported"), None
    # pages / chars
    m = re.search(r"(\d+(?:\.\d+)?)\s*([kK])?", s_clean)
    if not m:
        return None, None, f"unparsed {kind} cell '{s}'"
    val = float(m.group(1))
    if m.group(2):
        val *= 1000
    if val.is_integer():
        val = int(val)
    return val, ("approximate_reported" if approx else "exact_reported"), None


def parse_table(rows):
    """Return list of candidate rows with title/time/pages/chars if table looks like sources."""
    if len(rows) < 2:
        return []
    # find header row among first 2
    header = rows[0]
    cols = {}
    for idx, c in enumerate(header):
        if re.fullmatch(r"[a-z0-9_+\-: ]+", c.strip()):
            continue
        if HEADER_TITLE.search(c) and "title" not in cols:
            cols["title"] = idx
        if HEADER_TIME.search(c) and "time" not in cols:
            cols["time"] = idx
        if HEADER_PAGES.search(c) and "pages" not in cols:
            cols["pages"] = idx
        if HEADER_CHARS.search(c) and "characters" not in cols:
            cols["characters"] = idx
    data_rows = rows[1:]
    if "title" not in cols:
        # detect title col: first col with non-numeric text in majority of data rows
        for idx in range(len(header)):
            vals = [r[idx] for r in data_rows if idx < len(r)]
            if vals and sum(1 for v in vals if v and not re.fullmatch(r"[\d\s.,:+-]+", v)) >= max(1, len(vals) // 2):
                cols["title"] = idx
                break
    if "title" not in cols:
        return []
    if not any(k in cols for k in ("time", "pages", "characters")):
        return []
    # ensure at least one JP title or known title in data
    out = []
    for r in data_rows:
        if len(r) <= cols["title"]:
            continue
        title = norm_title(r[cols["title"]])
        if not title or SKIP_TITLE.search(title) or re.fullmatch(r"[\d\s.,:+-]+", title):
            continue
        if not (re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", title) or re.search(r"[A-Za-z]{3,}", title)):
            continue
        item = {"title": title}
        for key in ("time", "pages", "characters"):
            if key in cols and cols[key] < len(r):
                val, conf, note = parse_number_cell(r[cols[key]], key)
                item[key] = val
                item[f"{key}_conf"] = conf
                item[f"{key}_note"] = note
                item[f"{key}_raw"] = r[cols[key]]
        if any(item.get(k) is not None for k in ("time", "pages", "characters")):
            out.append(item)
    return out


JP_CHAR = re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]")


def base_group_title(title):
    t = re.sub(r"\s*[（(]\s*\d+\s*[）)]\s*$", "", title).strip()
    t = re.sub(r"\s*(?:vol\.?|volume|巻|第)?\s*\d+\s*(?:巻)?\s*$", "", t, flags=re.I).strip()
    t = re.sub(r"\s+[０-９0-9]+$", "", t).strip()
    t = re.sub(r"\s+(?:Ch\.?|ch\.?)\s*\d+.*$", "", t, flags=re.I).strip()
    return t or title


def aggregate_rows(rows, post_number, group=False):
    merged = {}
    order = []
    for r in rows:
        title = r["title"]
        key = base_group_title(title) if group else title
        if key not in merged:
            merged[key] = {"title": key, "time": None, "pages": None, "characters": None,
                             "time_conf": None, "pages_conf": None, "characters_conf": None,
                             "notes": [], "posts": [post_number]}
            order.append(key)
        m = merged[key]
        if r.get("time") is not None:
            m["time"] = (m["time"] or 0) + r["time"]
            conf = r.get("time_conf")
            m["time_conf"] = "approximate_reported" if "approximate_reported" in (m["time_conf"], conf) else (conf or m["time_conf"])
        if r.get("pages") is not None:
            m["pages"] = (m["pages"] or 0) + r["pages"]
            m["pages_conf"] = "approximate_reported" if "approximate_reported" in (m["pages_conf"], r.get("pages_conf")) else (r.get("pages_conf") or m["pages_conf"])
        if r.get("characters") is not None:
            m["characters"] = (m["characters"] or 0) + r["characters"]
            m["characters_conf"] = r.get("characters_conf") or m["characters_conf"]
        for key in ("time_note", "pages_note", "characters_note"):
            if r.get(key):
                m["notes"].append(r[key])
    return [merged[t] for t in order]


def auto_table_sources(posts, reported_sources=None):
    """Pick the best source-like table post; aggregate rows within a post by title."""
    candidates = []
    for p in posts:
        tables = extract_tables(p.get("cooked") or "")
        rows = []
        for table in tables:
            rows.extend(parse_table(table))
        if not rows:
            continue
        agg = aggregate_rows(rows, p["post_number"])
        if not agg:
            continue
        if reported_sources is not None and len(agg) != reported_sources:
            grouped = aggregate_rows(rows, p["post_number"], group=True)
            if len(grouped) == reported_sources:
                agg = grouped
        # ignore tables that look like per-session logs with only 1-2 columns? keep, score handles
        exact = reported_sources is not None and len(agg) == reported_sources
        candidates.append((exact, len(agg), p["post_number"], agg))
    if not candidates:
        return []
    # prefer exact count; then latest post with largest count reasonably close
    exact_cands = [c for c in candidates if c[0]]
    if exact_cands:
        exact_cands.sort(key=lambda c: c[2], reverse=True)
        return exact_cands[0][3]
    # else choose latest table that has at least 2 columns metrics and highest row count
    candidates.sort(key=lambda c: (c[1], c[2]), reverse=True)
    return candidates[0][3]


if __name__ == "__main__":
    season = sys.argv[1]
    only = sys.argv[2].lower() if len(sys.argv) > 2 else None
    th = load_thread(season)
    stats = load_stats(season)
    by = posts_by_user(th)
    for s in stats:
        if only and s["user"].lower() != only:
            continue
        ps = by.get(s["user"].lower(), [])
        cands = auto_table_sources(ps, s.get("sources"))
        match = "MATCH" if len(cands) == (s.get("sources") or 0) else f"MISMATCH({len(cands)} vs {s.get('sources')})"
        print(f"\n## {s['user']} {match} stats={ {k:v for k,v in s.items() if k!='user'} }")
        for c in cands:
            print("  ", json.dumps({k: v for k, v in c.items() if v not in (None, [], False)}, ensure_ascii=False))
