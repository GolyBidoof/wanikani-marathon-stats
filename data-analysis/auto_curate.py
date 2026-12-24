#!/usr/bin/env python3
"""Generate a best-effort curation.json for a marathon from thread tables/posts.

Used for marathons where full manual curation is not available: verified
per-source tables are used first; single-source users get an auto-extracted
title candidate; multi-source users without a clean table become flagged
placeholders with their evidence posts. Every uncertain item is marked
needs_review with explanatory notes.
"""
import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
sys.path.insert(0, str(BASE))
from extract_candidates import (  # noqa: E402
    SLUGS,
    extract_tables,
    find_result_posts,
    html_to_text,
    load_stats,
    load_thread,
    parse_hms_seconds,
    posts_by_user,
)
from auto_draft import auto_table_sources, norm_title  # noqa: E402

STOP = {
    "日本語", "読書", "時間", "今日", "明日", "自分", "本", "漫画", "小説", "ページ", "文字", "合計", "結果",
    "目標", "感想", "更新", "参加", "読了", "完読", "開始", "終了", "途中", "全部", "最後", "最初", "一冊", "一巻",
    "巻", "話", "章", "記事", "単行本", "雑誌", "教科書", "問題集", "辞書", "本棚", "記録", "みんな", "すごい",
    "楽しい", "面白い", "難しい", "簡単", "時間割", "読む", "読んだ", "読み", "終わった", "最高", "感想文",
}
BAD_TITLE = re.compile(r"^(backpack|skull_and_crossbones|ninja|penguin|cat_with_wry_smile|woman_elf|cookie|artist_palette|school|wolf|books|book|star|crossed_swords|ogre|camera|crown|apple|yarn|hair_pick|chopsticks|princess|tropical_drink|roller_coaster|fireworks|coffee|punch|sunglasses|mobile_phone|rainbow|laughing|woman_dancing|woman_bowing|women_holding_hands|flag_de|old_woman|high_voltage|heart_hands|trophy|four_leaf_clover|house|ribbon|purple_heart|raccoon|heart|trumpet|slight_smile|airplane|turtle|hot_beverage|military_helmet|convenience_store|dragon|clock|men_holding_hands|meat_on_bone|woman_and_man_holding_hands|school|books|book|star|name|title|total|totals|novel|manga|game|vn|rpg|source|sources)$", re.I)
BAD_TITLE_SUB = re.compile(r"^(image image|unknown|closed_book:|green_book:|video_game:|total|totals|subtotal|sum$|book name|title$)", re.I)


def clean_cand(t):
    t = norm_title(t)
    t = re.sub(r"\s*-\s*L\d+.*$", "", t).strip()
    t = re.sub(r"\s*\|\s*L\d+.*$", "", t).strip()
    t = re.sub(r"^(?:Finished|Read|Started|Reading|Finish|of|from)\s+", "", t, flags=re.I).strip()
    t = re.sub(r"[:：]$", "", t).strip()
    return t


HEADERISH = re.compile(r"^(goals?|my |final|results?|pages?|time|progress|update|book|type|level|notes?|start|end|read|readathon|summary|characters?|amount|total|source|what i read|tracking|home post|participants?|currently|previous|running|stats|reading|finished|comments?|intro|session|day |currently reading|the readathon|spring |summer |autumn |winter |fall |week |call ing|see you|thanks|good luck|i |i'|it'|this |that |also |well |so |now |just |and |but |for |with |after |before |when |if |no |yes |here |there |can |will |would |should |could |have |has |had |was |were |is |are |be |been |being )", re.I)


def good_title(t):
    if not t or len(t) < 2 or len(t) > 55:
        return False
    t = t.strip()
    if "|" in t or "：" in t or ":" in t and not re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", t):
        return False
    if BAD_TITLE.match(t) or BAD_TITLE_SUB.match(t) or HEADERISH.match(t):
        return False
    if re.fullmatch(r"[\d\s.,:+\-/]+", t):
        return False
    if t in STOP:
        return False
    if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", t):
        # reject sentence-like Japanese
        if len(re.findall(r"[。、！？]", t)) >= 1 or t.endswith(("です", "ます", "した", "ました", "ない", "いる", "ある")):
            return False
        return True
    # ASCII-only: short title-case-ish phrase without sentence punctuation
    words = t.split()
    if 1 <= len(words) <= 6 and re.match(r"^[A-Z0-9]", t) and not re.search(r"[.!?。！？]", t):
        if re.fullmatch(r"[A-Z][a-z]+", t) and t.lower() in {"pages", "time", "total", "results", "goals", "update", "notes", "book", "manga", "novel", "game", "type", "name", "title", "level", "source", "reading", "finished", "progress", "summary", "stats", "read", "start", "end", "amount", "characters", "session"}:
            return False
        return True
    return False


def narrative_candidates(posts, rep_sources):
    scores = {}
    strong = {}
    for p in posts:
        html = p.get("cooked") or ""
        txt = html_to_text(html)
        pn = p["post_number"]
        # Natively-styled titles
        for m in re.finditer(r"([^\n|]{2,60}?)\s*\|\s*L\d", txt):
            t = clean_cand(m.group(1))
            if good_title(t):
                # remove leading sentence noise
                t = re.sub(r"^.*?(?:Finished|finished|Read|read|of|from|started|started reading|reading)\s+", "", t)
                if good_title(t):
                    scores[t] = scores.get(t, 0) + 5
                    strong[t] = strong.get(t, 0) + 5
        # bold text titles
        for m in re.finditer(r"<strong>(.*?)</strong>", html, re.S | re.I):
            t = clean_cand(re.sub(r"<[^>]+>", "", m.group(1)))
            if good_title(t):
                scores[t] = scores.get(t, 0) + 3
        # short pure-ish Japanese lines in final results post
        for line in txt.split("\n"):
            l = line.strip(" •*->|")
            if not l or len(l) > 36 or l.endswith(("。", "！", "？", "!", "?")):
                continue
            # strip metric suffixes
            l2 = re.sub(r"\s+(?:\d+\s*(?:pages?|pgs?|mins?|minutes?|hours?|hrs?|char|chars|文字|ページ|分)|~?\d+[:：]\d+).*$", "", l, flags=re.I).strip()
            l2 = re.sub(r"\s*(?:——|—|-|–).*$", "", l2).strip()
            l2 = clean_cand(l2)
            if good_title(l2) and len(l2) <= 32:
                scores[l2] = scores.get(l2, 0) + 1
    # prefer candidates without fragments
    ranked = sorted(scores.items(), key=lambda kv: (-kv[1], -len(kv[0])))
    ranked_strong = sorted(strong.items(), key=lambda kv: (-kv[1], -len(kv[0])))
    return [t for t, _ in ranked], [t for t, _ in ranked_strong]


def category_for(title, rep_pages, rep_chars, lexicon):
    base = norm_title(title)
    cat = lexicon.get(title) or lexicon.get(base)
    if cat:
        return cat, "high", False, None
    if re.search(r"ゲーム|video game|RPG|visual novel|VN", title, re.I):
        return "video_game", "low", True, "Category auto-inferred from title keywords; verify."
    if rep_chars and not rep_pages:
        return "novel", "low", True, "Category auto-inferred from character-count tracking (prose default); verify."
    if rep_pages:
        return "manga", "low", True, "Category auto-inferred from page-count tracking (manga default); verify."
    return "unknown", "low", True, "Category unknown."


def generate(season):
    slug = SLUGS[season]
    outdir = BASE / slug
    outdir.mkdir(parents=True, exist_ok=True)
    stats = load_stats(season)
    thread = load_thread(season)
    by = posts_by_user(thread)
    lexicon = json.loads((BASE / "title_categories.json").read_text()) if (BASE / "title_categories.json").exists() else {}
    cur = {"generated_on": "2026-12-25", "important_caveats": [], "users": {}}

    n_table = n_single = n_multi = 0
    multi_placeholders = []
    for entry in stats:
        user = entry["user"]
        rep_sources = entry.get("sources")
        rep_time = parse_hms_seconds(entry.get("time"))
        rep_pages = entry.get("pages")
        rep_chars = entry.get("characters")
        ps = by.get(user.lower(), [])
        posts_nums = [p["post_number"] for p in ps]
        cspec = {"notes": "", "sources": []}
        if rep_sources is None:
            cur["users"][user] = {"notes": f"all_stats.json has no sources field for this user (posts: {posts_nums[:8]}); excluded from primary source entries."}
            continue
        if rep_sources == 0:
            cur["users"][user] = cspec
            continue

        # 1) verified table
        table_cands = auto_table_sources(ps, rep_sources) if ps else []
        valid_table = [c for c in table_cands if good_title(clean_cand(c["title"]))]
        consistent = len(table_cands) == rep_sources and len(valid_table) == rep_sources
        if consistent:
            for key, rep in (("time", rep_time), ("pages", rep_pages), ("characters", rep_chars)):
                vals = [c.get(key) for c in valid_table]
                if rep is not None and all(v is not None for v in vals) and abs(sum(vals) - rep) > max(2, 0.02 * abs(rep)):
                    consistent = False
                    break
        if consistent:
            n_table += 1
            specs = []
            for c in valid_table:
                title = clean_cand(c["title"])
                cat, class_conf, needs, note = category_for(title, rep_pages, rep_chars, lexicon)
                spec = {
                    "title_ja": title,
                    "category": cat,
                    "classification_confidence": class_conf,
                    "title_confidence": "high",
                    "needs_review": needs,
                    "evidence_posts": c["posts"],
                    "notes": note,
                }
                if c.get("time") is not None:
                    spec["time_read_seconds"] = c["time"]
                    spec["time_confidence"] = c.get("time_conf") or "exact_reported"
                else:
                    spec["time_confidence"] = "not_reported_only_user_total"
                if c.get("pages") is not None:
                    spec["pages_read"] = c["pages"]
                    if c.get("pages_conf") == "approximate_reported":
                        spec["pages_read_note"] = "Approximate page count in table."
                if c.get("characters") is not None:
                    spec["characters_read"] = c["characters"]
                    if c.get("characters_conf") == "approximate_reported":
                        spec["characters_read_note"] = "Approximate character count in table."
                specs.append(spec)
            cspec["sources"] = specs
            cspec["notes"] = "Sources auto-extracted from a complete per-source results table; categories use the shared title lexicon or are flagged for review."
            cur["users"][user] = cspec
            continue

        # 2) single-source auto-extraction
        if rep_sources == 1:
            n_single += 1
            cands_all, cands_strong = narrative_candidates(ps, 1)
            strong_ext = list(cands_strong)
            for t in cands_all:
                if (t in lexicon or norm_title(t) in lexicon) and t not in strong_ext:
                    strong_ext.append(t)
            title = strong_ext[0] if strong_ext else None
            if title:
                cat, class_conf, needs, note = category_for(title, rep_pages, rep_chars, lexicon)
                spec = {
                    "title_ja": title,
                    "category": cat,
                    "classification_confidence": class_conf,
                    "title_confidence": "low",
                    "needs_review": True,
                    "evidence_posts": posts_nums[-6:] if posts_nums else [],
                    "notes": f"Single-source title auto-extracted as top candidate from the user's posts; not manually verified. {note or ''}".strip(),
                }
            else:
                spec = {
                    "title_ja": "UNKNOWN_SOURCE",
                    "category": "unknown",
                    "classification_confidence": "low",
                    "title_confidence": "low",
                    "needs_review": True,
                    "evidence_posts": posts_nums[-6:] if posts_nums else [],
                    "notes": "Single source but title could not be extracted from text posts; placeholder preserves the reported source count.",
                }
            if rep_time is not None:
                spec["time_read_seconds"] = rep_time
                spec["time_confidence"] = "exact_reported" if ":" in str(entry.get("time")) else "approximate_reported"
            else:
                spec["time_confidence"] = "user_total_but_source_unknown"
            if rep_pages is not None:
                spec["pages_read"] = rep_pages
            if rep_chars is not None:
                spec["characters_read"] = rep_chars
            cspec["sources"] = [spec]
            cspec["notes"] = "Single-source user; title/category auto-extracted and flagged for review where not in the shared lexicon."
            cur["users"][user] = cspec
            continue

        # 3) multi-source narrative extraction attempt
        cands_all, cands = narrative_candidates(ps, rep_sources)
        strong_multi = [t for t in cands if good_title(t)]
        for t in cands_all:
            if t not in strong_multi and (t in lexicon or norm_title(t) in lexicon):
                strong_multi.append(t)
        if strong_multi:
            n_multi += 1
            specs = []
            for t in strong_multi[:rep_sources]:
                cat, class_conf, needs, note = category_for(t, rep_pages, rep_chars, lexicon)
                specs.append({
                    "title_ja": t,
                    "category": cat,
                    "classification_confidence": "low",
                    "title_confidence": "low",
                    "needs_review": True,
                    "evidence_posts": posts_nums[-4:] if posts_nums else [],
                    "time_confidence": "not_reported_only_user_total",
                    "notes": f"Auto-extracted candidate from the user's posts (multi-source user); not manually verified. {note or ''}".strip(),
                })
            for i in range(len(specs), rep_sources):
                specs.append({
                    "title_ja": f"UNKNOWN_SOURCE_{i+1}",
                    "category": "unknown",
                    "classification_confidence": "low",
                    "title_confidence": "low",
                    "needs_review": True,
                    "evidence_posts": posts_nums[-6:] if posts_nums else [],
                    "time_confidence": "not_reported_only_user_total",
                    "group_pages_total": rep_pages,
                    "notes": f"Unresolved source {i+1} of {rep_sources}; title/split not reliably extractable from thread posts.",
                })
            cspec["sources"] = specs
            cspec["notes"] = "Some source titles auto-extracted from post text candidates (not a verified table) and flagged for review; remaining sources are placeholders; per-source page/time splits were not assigned."
            cur["users"][user] = cspec
            continue

        # 4) placeholder entries
        n_multi += 1
        multi_placeholders.append((user, rep_sources))
        specs = []
        for i in range(rep_sources):
            specs.append({
                "title_ja": f"UNKNOWN_SOURCE_{i+1}",
                "category": "unknown",
                "classification_confidence": "low",
                "title_confidence": "low",
                "needs_review": True,
                "evidence_posts": posts_nums[-6:] if posts_nums else [],
                "time_confidence": "not_reported_only_user_total",
                "group_pages_total": rep_pages,
                "notes": f"One of {rep_sources} reported sources; titles/splits could not be extracted automatically from thread posts (posts {posts_nums[:12]}). See thread for details.",
            })
        cspec["sources"] = specs
        cspec["notes"] = f"Auto-curation fallback: {rep_sources} sources reported; titles not reliably extractable from post text, placeholders used with user totals preserved in reported_totals."
        cur["users"][user] = cspec

    cur["important_caveats"] = [
        f"Best-effort automated curation for {season}: {n_table} users have verified per-source tables, {n_single} single-source users have auto-extracted titles, and {n_multi} multi-source narrative users use auto-extracted candidates or placeholders.",
        f"Placeholder-only multi-source users: {', '.join(f'{u} ({n})' for u, n in multi_placeholders[:40]) if multi_placeholders else 'none'}.",
        "Auto-extracted titles/categories with low title_confidence or low classification_confidence are explicitly flagged with needs_review and must not be treated as verified.",
        "all_stats.json remains authoritative for every user's reported totals; grouped per-source page/time splits are not invented.",
    ]
    (outdir / "curation.json").write_text(json.dumps(cur, ensure_ascii=False, indent=2) + "\n")
    print(f"{season}: table={n_table} single={n_single} multi_placeholder={len(multi_placeholders)} -> {outdir/'curation.json'}")


if __name__ == "__main__":
    generate(sys.argv[1])
