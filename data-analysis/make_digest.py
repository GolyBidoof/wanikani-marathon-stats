#!/usr/bin/env python3
"""Compact per-user digest of thread evidence for manual semantic curation."""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from extract_candidates import (  # noqa: E402
    SLUGS,
    extract_tables,
    find_result_posts,
    html_to_text,
    load_stats,
    load_thread,
    posts_by_user,
)


def table_lines(tables):
    lines = []
    for t in tables:
        for row in t:
            cells = [c.strip() for c in row]
            if not any(cells):
                continue
            lines.append("  T| " + " | ".join(cells))
    return lines


def metric_lines(text):
    out = []
    for line in text.split("\n"):
        l = line.strip()
        if not l:
            continue
        if re.search(r"\d", l) and (
            re.search(r"page|pages|pgs|pg\b|char|minutes|mins|hour|時間|分|ページ|文字|読了|finished|started|total|source", l, re.I)
            or re.search(r"[+\-]\s*\d", l)
        ):
            if len(l) > 240:
                l = l[:240] + "…"
            out.append(l)
    # dedupe preserving order
    seen = []
    for line in out:
        if line not in seen:
            seen.append(line)
    return seen


def digest(season, max_chars=1800, only_user=None, max_other=12):
    thread = load_thread(season)
    stats = load_stats(season)
    by = posts_by_user(thread)
    for s in stats:
        if only_user and s["user"].lower() != only_user.lower():
            continue
        ps = by.get(s["user"].lower(), [])
        print(f"\n########## {s['user']} | {json.dumps({k: v for k, v in s.items() if k != 'user'}, ensure_ascii=False)}")
        print("posts:", [p["post_number"] for p in ps] or "NONE")
        if not ps:
            continue
        rp = find_result_posts(ps)
        shown = []
        for p in rp:
            html = p.get("cooked") or ""
            txt = html_to_text(html)
            tables = extract_tables(html)
            tl = table_lines([t for t in tables if len(t) >= 2 and any(re.search(r"[ぁ-んァ-ヶ一-龯]", c) for r in t for c in r)])
            body = txt[:max_chars] + ("…" if len(txt) > max_chars else "")
            print(f"-- RESULTS POST {p['post_number']} --")
            if tl:
                print("\n".join(tl[:45]))
            print(body)
            shown.append(p["post_number"])
        # metric lines from other posts
        others = []
        for p in ps:
            if p["post_number"] in shown:
                continue
            txt = html_to_text(p.get("cooked") or "")
            ml = metric_lines(txt)
            for line in ml:
                if re.search(r"[ぁ-んァ-ヶ一-龯]", line) or re.search(r"[A-Za-z]{4,}", line):
                    if line not in others:
                        others.append(f"  p{p['post_number']}: {line}")
        if others:
            print("-- OTHER METRIC LINES (recent 12) --")
            print("\n".join(others[-max_other:]))


if __name__ == "__main__":
    season = sys.argv[1]
    only = sys.argv[2] if len(sys.argv) > 2 else None
    digest(season, only_user=only)
