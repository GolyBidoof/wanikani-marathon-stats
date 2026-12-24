#!/usr/bin/env python3
"""Fetch WaniKani Discourse marathon threads and cache raw JSON under data-analysis/raw/."""
import json
import math
import ssl
import time
import urllib.request
from pathlib import Path

from marathon_config import RAW_SNAPSHOT_EXCLUDED, SLUGS

SSL_CONTEXT = ssl._create_unverified_context()

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(__file__).resolve().parent / "raw"
RAW.mkdir(parents=True, exist_ok=True)


HEADERS = {"User-Agent": "Mozilla/5.0 (research data curation)"}


def fetch(url, attempts=4):
    last = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=40, context=SSL_CONTEXT) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(2 + attempt * 2)
    raise RuntimeError(f"failed {url}: {last}")


def fetch_thread(season, thread_url):
    slug = SLUGS[season]
    tid = thread_url.rstrip("/").split("/")[-1]
    out = RAW / f"{slug}-{tid}.json"
    if out.exists():
        data = json.loads(out.read_text())
        if data.get("posts"):
            print(f"{season}: cached {len(data['posts'])} posts")
            return data

    meta = fetch(f"https://community.wanikani.com/t/{tid}.json")
    total = int(meta.get("posts_count") or 0)
    pages = int(math.ceil(total / 20)) if total else 1
    by_number = {}
    for page in range(0, pages + 1):
        url = f"https://community.wanikani.com/t/{tid}.json?page={page}"
        try:
            payload = fetch(url)
        except Exception as exc:  # noqa: BLE001
            print(f"{season}: page {page} failed: {exc}")
            break
        posts = payload.get("post_stream", {}).get("posts", [])
        if not posts:
            break
        for post in posts:
            by_number[int(post["post_number"])] = {
                "post_number": int(post["post_number"]),
                "username": post.get("username"),
                "display_username": post.get("display_username"),
                "created_at": post.get("created_at"),
                "cooked": post.get("cooked"),
                "raw": post.get("raw"),
                "post_url": post.get("post_url"),
            }
        if max(by_number) >= total:
            break
        time.sleep(0.3)

    data = {
        "season": season,
        "thread_id": tid,
        "thread_url": f"https://community.wanikani.com/t/{tid}",
        "title": meta.get("title"),
        "posts_count": total,
        "fetched_count": len(by_number),
        "posts": [by_number[n] for n in sorted(by_number)],
    }
    out.write_text(json.dumps(data, ensure_ascii=False))
    print(f"{season}: fetched {len(by_number)}/{total} posts -> {out.name}")
    return data


def main():
    threads = json.loads((ROOT / "data" / "marathon-threads.json").read_text())
    for season, url in threads.items():
        if season in RAW_SNAPSHOT_EXCLUDED:
            continue
        fetch_thread(season, url)


if __name__ == "__main__":
    main()
