#!/usr/bin/env python3
"""Dump plain-text posts for selected all_stats users from cached thread JSON."""
import json
import re
import sys
from html import unescape
from pathlib import Path

from marathon_config import SLUGS

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent


def html_to_text(html):
    if not html:
        return ""
    s = html
    s = re.sub(r"<br\s*/?>", "\n", s, flags=re.I)
    s = re.sub(r"</p>|</div>|</li>|</h\d>|</tr>", "\n", s, flags=re.I)
    s = re.sub(r"</t[dh]>", " | ", s, flags=re.I)
    s = re.sub(r"<img[^>]*alt=\"([^\"]*)\"[^>]*>", r"\1", s, flags=re.I)
    s = re.sub(r"<img[^>]*title=\"([^\"]*)\"[^>]*>", r"\1", s, flags=re.I)
    s = re.sub(r"<a[^>]*href=\"([^\"]*)\"[^>]*>(.*?)</a>", r"\2", s, flags=re.I | re.S)
    s = re.sub(r"<[^>]+>", "", s)
    s = unescape(s)
    s = s.replace("\xa0", " ")
    s = re.sub(r"[ \t]+\n", "\n", s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    s = re.sub(r"[ \t]{2,}", " ", s)
    return s.strip()


def load(season):
    slug = SLUGS[season]
    tid = json.loads((ROOT / "data" / "marathon-threads.json").read_text())[season].rstrip("/").split("/")[-1]
    path = BASE / "raw" / f"{slug}-{tid}.json"
    return json.loads(path.read_text())


def main():
    season = sys.argv[1]
    users_arg = sys.argv[2:] or None
    thread = load(season)
    stats = json.loads((ROOT / "data" / "all_stats.json").read_text())[season]
    wanted = {u.lower() for u in users_arg} if users_arg else {s["user"].lower() for s in stats}
    for post in thread["posts"]:
        if (post["username"] or "").lower() in wanted:
            text = html_to_text(post["cooked"])
            print(f"\n===== POST {post['post_number']} by {post['username']} =====")
            print(text)
    missing = [s["user"] for s in stats if not any((p["username"] or "").lower() == s["user"].lower() for p in thread["posts"])]
    if missing:
        print("\nNO POSTS FOR:", ", ".join(missing))


if __name__ == "__main__":
    main()
