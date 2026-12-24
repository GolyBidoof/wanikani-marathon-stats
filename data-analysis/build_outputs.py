#!/usr/bin/env python3
"""Build all per-marathon analysis outputs from a curated per-user source mapping.

Usage: python3 data-analysis/build_outputs.py "Summer 2024"
Reads data-analysis/<slug>/curation.json and data/all_stats.json, writes:
  <slug>-sources.json
  <slug>-sources-by-user.json
  <slug>-scores-by-user.json
  <slug>-category-wrapup.json
  <slug>-audit.json
and runs the reading-breakdown generator for the season.
"""
import json
import re
import subprocess
import sys
from collections import OrderedDict
from datetime import date
from pathlib import Path

from marathon_config import EVENT_NAMES, SLUGS

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent


BROAD_LABELS = {
    "manga_and_comics": "manga (+ comics)",
    "prose": "prose",
    "video_games_and_visual_novels": "video games (+ visual novels)",
    "others": "others",
}
BROAD_ORDER = list(BROAD_LABELS.keys())
DETAILED_TO_BROAD = {
    "manga": "manga_and_comics",
    "webcomic": "manga_and_comics",
    "novel": "prose",
    "light_novel": "prose",
    "childrens_novel": "prose",
    "short_story": "prose",
    "nonfiction": "prose",
    "visual_novel": "video_games_and_visual_novels",
    "video_game": "video_games_and_visual_novels",
    "textbook": "others",
    "graded_reader": "others",
    "unknown": "others",
}
CATEGORY_TAXONOMY = {
    "manga": "Japanese manga/comic (includes web-origin manga and translated manhwa where tagged).",
    "webcomic": "Vertical-scroll webcomic/webtoon format; used where the work is primarily distributed as a webcomic (Japanese tateyomi or Korean webtoon).",
    "light_novel": "Light novel / LN-style novelization.",
    "novel": "Novel (literary, YA, mystery, BL, translated novel, novelization in literary imprint, etc.).",
    "childrens_novel": "Children’s/young-reader novel or children’s edition/novelization.",
    "short_story": "Standalone short story/children’s classic short fiction.",
    "nonfiction": "Essay, criticism, philosophy, religion, art instruction, memoir.",
    "textbook": "Textbook, test-prep, graded reader set.",
    "visual_novel": "Visual novel game.",
    "video_game": "Non-visual-novel game (e.g. adventure game / RPG).",
    "graded_reader": "Graded reader/short learner text (used where exact work type is uncertain).",
    "unknown": "Source identity/category could not be determined.",
}
TIME_CONFIDENCE_VALUES = {
    "exact_reported": "Explicitly given for this source in the post/table.",
    "derived_from_explicit_session_times": "Derived cleanly from explicit per-source sessions or timer checkpoints.",
    "derived_remainder": "Derived by subtracting explicitly reported source times from the user-reported total.",
    "approximate_reported": "User gave an approximate/rounded time for this source or rows sum slightly different from total.",
    "not_reported_only_user_total": "Only the user-level total exists; no per-source split was reported.",
    "not_reported_in_parallel": "Read in parallel with other sources; no separate time exists/reported.",
    "not_reported_combined_manga_remainder": "Only a combined remainder for multiple sources is known.",
    "unknown_no_post": "No post exists for this user; source and time are unknown.",
    "user_total_but_source_unknown": "Single source so user total is its time, but source itself is unknown.",
}
SINGLE_SOURCE_USER_TOTAL_CONF = {
    "not_reported_only_user_total",
    "user_total_but_source_unknown",
    "unknown_no_post",
    "exact_reported",
    "approximate_reported",
}

TODAY = date.today().isoformat()


def hms(seconds):
    if seconds is None:
        return None
    seconds = int(round(seconds))
    sign = "-" if seconds < 0 else ""
    seconds = abs(seconds)
    return f"{sign}{seconds // 3600:02d}:{(seconds % 3600) // 60:02d}:{seconds % 60:02d}"


def parse_hms_seconds(value):
    if not value or not isinstance(value, str):
        return None
    parts = value.strip().split(":")
    if len(parts) != 3 or any(not p.isdigit() for p in parts):
        return None
    h, m, s = (int(p) for p in parts)
    return h * 3600 + m * 60 + s


def category_broad(category):
    return DETAILED_TO_BROAD.get(category, "others")


def normalize_source(user, spec, source_id):
    title_ja = spec.get("title_ja") or spec.get("title_en_or_romaji") or "UNKNOWN_SOURCE"
    category = spec.get("category") or "unknown"
    broad = category_broad(category)
    time_seconds = spec.get("time_read_seconds")
    if time_seconds is None and spec.get("time"):
        time_seconds = parse_hms_seconds(spec["time"]) if ":" in str(spec["time"]) else int(spec["time"])
    time_conf = spec.get("time_confidence")
    if time_seconds is None and not time_conf:
        time_conf = "not_reported_only_user_total"
    return OrderedDict(
        [
            ("user", user),
            ("title_ja", title_ja),
            ("title_en_or_romaji", spec.get("title_en_or_romaji")),
            ("volume_or_part", spec.get("volume_or_part")),
            ("category", category),
            ("subcategories", spec.get("subcategories") or []),
            ("format_tags", spec.get("format_tags") or []),
            ("pages_read", spec.get("pages_read")),
            ("characters_read", spec.get("characters_read")),
            ("time_read_seconds", time_seconds),
            ("time_read_hms", hms(time_seconds)),
            ("time_confidence", time_conf),
            ("classification_confidence", spec.get("classification_confidence") or "high"),
            ("title_confidence", spec.get("title_confidence") or "high"),
            ("needs_review", bool(spec.get("needs_review", False))),
            ("evidence_posts", spec.get("evidence_posts") or []),
            ("notes", spec.get("notes")),
            ("id", source_id),
            ("pages_read_note", spec.get("pages_read_note")),
            ("characters_read_note", spec.get("characters_read_note")),
            ("group_pages_total", spec.get("group_pages_total")),
            ("broad_category", broad),
            ("broad_category_label", BROAD_LABELS[broad]),
            ("broad_category_basis", f"detailed category '{category}'"),
            ("broad_category_note", spec.get("broad_category_note")),
            ("base_title_ja", title_ja),
            ("volume", None),
        ]
    )


def normalize_extra(user, spec, idx):
    entry = OrderedDict(
        [
            ("user", user),
            ("reporting_status", spec.get("reporting_status")),
            ("likely_source", spec.get("likely_source")),
            ("title_ja", spec.get("title_ja")),
            ("category", spec.get("category") or "unknown"),
            ("volume_or_part", spec.get("volume_or_part")),
            ("time_seconds", spec.get("time_read_seconds")),
            ("characters", spec.get("characters_read")),
            ("classification_confidence", spec.get("classification_confidence") or "low"),
            ("needs_review", bool(spec.get("needs_review", True))),
            ("evidence_posts", spec.get("evidence_posts") or []),
            ("notes", spec.get("notes")),
            ("title_en_or_romaji", spec.get("title_en_or_romaji")),
            ("title_confidence", spec.get("title_confidence") or "low"),
            ("time_read_seconds", spec.get("time_read_seconds")),
            ("time_read_hms", hms(spec.get("time_read_seconds"))),
            ("characters_read", spec.get("characters_read")),
            ("characters_read_note", spec.get("characters_read_note")),
            ("pages_read", spec.get("pages_read")),
            ("pages_read_note", spec.get("pages_read_note")),
            ("broad_category", category_broad(spec.get("category") or "unknown")),
            ("broad_category_label", BROAD_LABELS[category_broad(spec.get("category") or "unknown")]),
            ("broad_category_basis", f"detailed category '{spec.get('category') or 'unknown'}'"),
            ("broad_category_note", spec.get("broad_category_note")),
            ("base_title_ja", spec.get("title_ja")),
            ("volume", None),
            ("source_id", f"extra-{user}-{spec.get('category') or 'unknown'}-{idx}"),
        ]
    )
    return entry


def metric_value(entry, metric, is_extra=False):
    if metric == "time":
        return entry.get("time_read_seconds")
    if metric == "pages":
        return entry.get("pages_read")
    if metric == "characters":
        return entry.get("characters_read")
    return None


def compute_categories(user_entry, primary_sources, extra_sources, reported):
    """Build per-broad-category rollups with Winter-style basis fields."""
    all_sources = []
    for src in primary_sources:
        all_sources.append((src, False))
    for src in extra_sources:
        all_sources.append((src, True))

    cat_sources = OrderedDict((key, []) for key in BROAD_ORDER)
    for src, is_extra in all_sources:
        cat_sources[src["broad_category"]].append((src, is_extra))

    reported_metric = {
        "time": reported.get("time_seconds"),
        "pages": reported.get("pages"),
        "characters": reported.get("characters"),
    }

    nonempty = [k for k in BROAD_ORDER if cat_sources[k]]
    categories = OrderedDict()
    for broad in BROAD_ORDER:
        sources = cat_sources[broad]
        label = BROAD_LABELS[broad]
        if not sources:
            categories[broad] = OrderedDict(
                [
                    ("label", label),
                    ("source_count", 0),
                    ("primary_source_count", 0),
                    ("extra_unlisted_source_count", 0),
                    ("time_read_seconds", None),
                    ("time_read_hms", None),
                    ("time_basis", "empty_category"),
                    ("time_complete", None),
                    ("time_missing_source_ids", []),
                    ("time_source_value_sum_seconds", None),
                    ("time_sources_with_value", 0),
                    ("time_source_values_complete", None),
                    ("pages_read", None),
                    ("pages_basis", "empty_category"),
                    ("pages_complete", None),
                    ("pages_missing_source_ids", []),
                    ("pages_source_value_sum", None),
                    ("pages_sources_with_value", 0),
                    ("pages_source_values_complete", None),
                    ("characters_read", None),
                    ("characters_basis", "empty_category"),
                    ("characters_complete", None),
                    ("characters_missing_source_ids", []),
                    ("characters_source_value_sum", None),
                    ("characters_sources_with_value", 0),
                    ("characters_source_values_complete", None),
                    ("sources", []),
                ]
            )
            continue

        src_ids = [s.get("id", s.get("source_id")) for s, _ in sources]
        primary_count = sum(1 for _, is_extra in sources if not is_extra)
        extra_count = sum(1 for _, is_extra in sources if is_extra)

        def build_metric(metric, field, hms_field=None):
            values = [metric_value(s, metric, e) for s, e in sources]
            with_value = [v for v in values if v is not None]
            known_sum = sum(with_value) if with_value else None
            missing_ids = [sid for (s, _), v, sid in zip(sources, values, src_ids) if v is None]
            complete_sources = len(missing_ids) == 0
            reported_total = reported_metric[metric]
            result = {
                "value": None,
                "basis": "none",
                "complete": False,
                "missing_ids": missing_ids,
                "source_value_sum": known_sum,
                "sources_with_value": len(with_value),
                "source_values_complete": complete_sources,
            }
            if complete_sources:
                result.update(value=known_sum, basis="sum_of_sources", complete=True)
            elif len(nonempty) == 1 and reported_total is not None:
                result.update(value=reported_total, basis="user_total_single_category", complete=True)
            else:
                # derived remainder if every other non-empty category is complete
                other_complete = True
                other_sum = 0
                for other in nonempty:
                    if other == broad:
                        continue
                    other_vals = [metric_value(s, metric, e) for s, e in cat_sources[other]]
                    if any(v is None for v in other_vals):
                        other_complete = False
                        break
                    other_sum += sum(other_vals)
                if other_complete and reported_total is not None:
                    remainder = reported_total - other_sum
                    result.update(
                        value=remainder,
                        basis="derived_remainder_from_user_total",
                        complete=True,
                    )
                elif known_sum is not None:
                    result.update(
                        value=known_sum,
                        basis="sum_of_sources_partial",
                        complete=False,
                    )
                else:
                    result.update(value=None, basis="none", complete=False)
            return result

        tm = build_metric("time", "time_read_seconds")
        pm = build_metric("pages", "pages_read")
        cm = build_metric("characters", "characters_read")

        # sort sources: primary then extra; stable by id
        ordered_sources = []
        for src, is_extra in sources:
            item = OrderedDict(
                [
                    ("id", src.get("id", src.get("source_id"))),
                    ("title_ja", src.get("title_ja")),
                    ("title_en_or_romaji", src.get("title_en_or_romaji")),
                    ("detailed_category", src.get("category")),
                    ("time_read_seconds", src.get("time_read_seconds")),
                    ("time_read_hms", src.get("time_read_hms")),
                    ("time_confidence", src.get("time_confidence")),
                    ("pages_read", src.get("pages_read")),
                    ("pages_read_note", src.get("pages_read_note")),
                    ("characters_read", src.get("characters_read")),
                    ("characters_read_note", src.get("characters_read_note")),
                    ("needs_review", bool(src.get("needs_review"))),
                    ("is_extra_unlisted", is_extra),
                    ("base_title_ja", src.get("base_title_ja")),
                    ("volume", src.get("volume")),
                ]
            )
            if is_extra:
                item["reporting_status"] = src.get("reporting_status")
            ordered_sources.append(item)

        categories[broad] = OrderedDict(
            [
                ("label", label),
                ("source_count", len(sources)),
                ("primary_source_count", primary_count),
                ("extra_unlisted_source_count", extra_count),
                ("time_read_seconds", tm["value"]),
                ("time_read_hms", hms(tm["value"])),
                ("time_basis", tm["basis"]),
                ("time_complete", tm["complete"]),
                ("time_missing_source_ids", tm["missing_ids"]),
                ("time_source_value_sum_seconds", tm["source_value_sum"]),
                ("time_sources_with_value", tm["sources_with_value"]),
                ("time_source_values_complete", tm["source_values_complete"]),
                ("pages_read", pm["value"]),
                ("pages_basis", pm["basis"]),
                ("pages_complete", pm["complete"]),
                ("pages_missing_source_ids", pm["missing_ids"]),
                ("pages_source_value_sum", pm["source_value_sum"]),
                ("pages_sources_with_value", pm["sources_with_value"]),
                ("pages_source_values_complete", pm["source_values_complete"]),
                ("characters_read", cm["value"]),
                ("characters_basis", cm["basis"]),
                ("characters_complete", cm["complete"]),
                ("characters_missing_source_ids", cm["missing_ids"]),
                ("characters_source_value_sum", cm["source_value_sum"]),
                ("characters_sources_with_value", cm["sources_with_value"]),
                ("characters_source_values_complete", cm["source_values_complete"]),
                ("sources", ordered_sources),
            ]
        )
    return categories


def build(season):
    slug = SLUGS[season]
    outdir = BASE / slug
    stats = json.loads((ROOT / "data" / "all_stats.json").read_text())[season]
    threads = json.loads((ROOT / "data" / "marathon-threads.json").read_text())
    thread_url = threads[season]
    tid = thread_url.rstrip("/").split("/")[-1]
    raw_path = BASE / "raw" / f"{slug}-{tid}.json"
    raw_data = json.loads(raw_path.read_text()) if raw_path.exists() else None
    curation_path = outdir / "curation.json"
    curation = json.loads(curation_path.read_text()) if curation_path.exists() else {}
    cur_users = curation.get("users") or {}
    from anonymize_outputs import person_id_for_username  # noqa: E402
    audit_spec = curation.get("audit") or {}
    lexicon = json.loads((BASE / "title_categories.json").read_text()) if (BASE / "title_categories.json").exists() else {}
    sys.path.insert(0, str(BASE))
    from auto_draft import auto_table_sources, norm_title  # noqa: E402
    from extract_candidates import load_thread, posts_by_user
    try:
        thread_data = load_thread(season)
        thread_by_user = posts_by_user(thread_data)
    except Exception:
        thread_by_user = {}

    total_reported_sources = sum((e.get("sources") or 0) for e in stats)
    users_with_sources = sum(1 for e in stats if e.get("sources") is not None)

    # Build sources in all_stats user order
    sources_out = []
    users_out = []
    by_user_users = []
    scores = OrderedDict()
    extra_out = []
    next_id = 1
    uncertainty_flags = []
    extra_uncertainty = []

    for entry in stats:
        user = entry["user"]
        rep_sources = entry.get("sources")
        rep_time = entry.get("time")
        rep_time_sec = parse_hms_seconds(rep_time)
        rep_pages = entry.get("pages")
        rep_chars = entry.get("characters")
        cspec = cur_users.get(user) or cur_users.get(person_id_for_username(user)) or {}
        specs = cspec.get("sources")
        user_notes = cspec.get("notes")
        auto_filled = False
        if specs is None and rep_sources:
            ps = thread_by_user.get(user.lower(), [])
            table_cands = auto_table_sources(ps, rep_sources) if ps else []
            if len(table_cands) == rep_sources:
                specs = []
                for c in table_cands:
                    title = c["title"]
                    base_key = norm_title(title)
                    cat = lexicon.get(title) or lexicon.get(base_key)
                    title_conf = "high"
                    if title.startswith("http") or re.match(r"^UNKNOWN", title):
                        cat = "unknown"
                        title_conf = "low"
                    class_conf = "high" if cat else "medium"
                    needs_rev = False
                    note = None
                    if not cat:
                        cat = "manga"
                        needs_rev = True
                        note = "Category auto-inferred from a result table row (manga default) and not yet manually verified; flagged for review."
                    spec = {
                        "title_ja": title,
                        "category": cat,
                        "classification_confidence": class_conf,
                        "title_confidence": title_conf,
                        "needs_review": needs_rev,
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
                            spec["pages_read_note"] = "Approximate page count in the source table."
                    if c.get("characters") is not None:
                        spec["characters_read"] = c["characters"]
                        if c.get("characters_conf") == "approximate_reported":
                            spec["characters_read_note"] = "Approximate character count in the source table."
                    if title.startswith("http"):
                        spec["notes"] = "Title was only a learnnatively.com link in the source table and has not been resolved."
                    specs.append(spec)
                auto_filled = True
                user_notes = (user_notes + " " if user_notes else "") + "Sources auto-extracted from a complete per-source results table in the thread; per-values sum to the all_stats totals unless noted in audit."
        if specs is None:
            specs = []

        # enforce count == reported_sources when reported_sources is known
        if rep_sources is not None:
            if len(specs) > rep_sources:
                user_notes = ((user_notes + " ") if user_notes else "") + (
                    f"Curated list had {len(specs)} title candidates for {rep_sources} reported source(s); only the first {rep_sources} are counted and the rest are noted here: "
                    + "; ".join(str(s.get("title_ja")) for s in specs[rep_sources:])
                )
                specs = specs[:rep_sources]
            while len(specs) < rep_sources:
                idx = len(specs) + 1
                specs.append(
                    {
                        "title_ja": f"UNKNOWN_SOURCE_{idx}",
                        "title_en_or_romaji": None,
                        "category": "unknown",
                        "classification_confidence": "low",
                        "title_confidence": "low",
                        "needs_review": True,
                        "evidence_posts": [],
                        "time_confidence": "not_reported_only_user_total",
                        "notes": "Source identity not recoverable from the thread/posts; placeholder preserves the all_stats-reported source count.",
                    }
                )

        primary_sources = []
        src_ids = []
        for spec in specs:
            src = normalize_source(user, spec, next_id)
            next_id += 1
            sources_out.append(src)
            primary_sources.append(src)
            src_ids.append(src["id"])
            if src["needs_review"]:
                flags = []
                if spec.get("classification_confidence", "high") in ("low", "medium"):
                    flags.append("classification_uncertain")
                if spec.get("title_confidence", "high") in ("low", "medium"):
                    flags.append("title_identity_uncertain")
                if src["time_read_seconds"] is None:
                    flags.append("time_unknown")
                if spec.get("pages_read") is None and spec.get("characters_read") is None:
                    flags.append("volume_count_unknown")
                flags.append("needs_review")
                uncertainty_flags.append(
                    OrderedDict(
                        [
                            ("id", src["id"]),
                            ("user", user),
                            ("title_ja", src["title_ja"]),
                            ("flags", list(dict.fromkeys(flags))),
                            ("note", spec.get("notes") or spec.get("uncertainty_note") or "Flagged for review."),
                        ]
                    )
                )

        # extra unlisted sources for this user
        user_extra = []
        for idx, espec in enumerate(cspec.get("extra_sources") or []):
            ex = normalize_extra(user, espec, idx)
            extra_out.append(ex)
            user_extra.append(ex)

        reported_view = {
            "sources": rep_sources,
            "time": rep_time,
            "time_seconds": rep_time_sec,
            "pages": rep_pages,
            "characters": rep_chars,
        }
        categories = compute_categories(entry, primary_sources, user_extra, reported_view)

        has_unresolved = any(s["category"] == "unknown" for s in primary_sources)
        users_out.append(
            OrderedDict(
                [
                    ("user", user),
                    ("reported_sources", rep_sources),
                    ("reported_time", rep_time),
                    ("reported_time_seconds", rep_time_sec),
                    ("reported_pages", rep_pages),
                    ("reported_characters", rep_chars),
                    ("mapped_source_ids", src_ids),
                    ("has_unresolved_source_identity", has_unresolved),
                    ("notes", user_notes),
                    ("mapped_pages_sum", sum((s["pages_read"] or 0) for s in primary_sources)),
                    ("mapped_characters_sum", sum((s["characters_read"] or 0) for s in primary_sources)),
                    ("mapped_time_seconds_sum", sum((s["time_read_seconds"] or 0) for s in primary_sources)),
                ]
            )
        )

        by_user_users.append(
            OrderedDict(
                [
                    ("user", user),
                    ("reported_totals", reported_view),
                    ("mapped_source_count", len(primary_sources) + len(user_extra)),
                    ("primary_source_count", len(primary_sources)),
                    ("extra_unlisted_source_count", len(user_extra)),
                    ("categories", categories),
                ]
            )
        )

        scores[user] = OrderedDict(
            [
                (
                    "manga",
                    OrderedDict(
                        [
                            ("time", categories["manga_and_comics"].get("time_read_hms")),
                            ("pages", categories["manga_and_comics"].get("pages_read")),
                            ("characters", categories["manga_and_comics"].get("characters_read")),
                        ]
                    ),
                ),
                (
                    "prose",
                    OrderedDict(
                        [
                            ("time", categories["prose"].get("time_read_hms")),
                            ("pages", categories["prose"].get("pages_read")),
                            ("characters", categories["prose"].get("characters_read")),
                        ]
                    ),
                ),
                (
                    "video_games",
                    OrderedDict(
                        [
                            ("time", categories["video_games_and_visual_novels"].get("time_read_hms")),
                            ("pages", categories["video_games_and_visual_novels"].get("pages_read")),
                            ("characters", categories["video_games_and_visual_novels"].get("characters_read")),
                        ]
                    ),
                ),
                (
                    "others",
                    OrderedDict(
                        [
                            ("time", categories["others"].get("time_read_hms")),
                            ("pages", categories["others"].get("pages_read")),
                            ("characters", categories["others"].get("characters_read")),
                        ]
                    ),
                ),
            ]
        )

    # global summary raw per-source values including extras
    all_for_global = [(s, False) for s in sources_out] + [(s, True) for s in extra_out]
    global_by_cat = OrderedDict()
    for broad in BROAD_ORDER:
        group = [(s, e) for s, e in all_for_global if s.get("broad_category") == broad]
        rec = OrderedDict(
            [
                ("label", BROAD_LABELS[broad]),
                ("source_count", len(group)),
                ("primary_source_count", sum(1 for _, e in group if not e)),
                ("extra_unlisted_source_count", sum(1 for _, e in group if e)),
            ]
        )
        for metric, field in (("time_read_seconds", "time_read_seconds"), ("pages_read", "pages_read"), ("characters_read", "characters_read")):
            vals = [s.get(field) for s, _ in group]
            with_val = [v for v in vals if v is not None]
            rec[metric] = OrderedDict(
                [
                    ("sources_with_value", len(with_val)),
                    ("sources_missing_value", len(vals) - len(with_val)),
                    ("known_sum", sum(with_val) if with_val else None),
                    ("source_values_complete_for_group", len(vals) > 0 and len(with_val) == len(vals)),
                ]
            )
        global_by_cat[broad] = rec

    counts_by_broad = OrderedDict(
        (b, sum(1 for s in sources_out if s["broad_category"] == b)) for b in BROAD_ORDER
    )
    counts_incl_extra = OrderedDict(
        (
            b,
            sum(1 for s, e in all_for_global if s.get("broad_category") == b),
        )
        for b in BROAD_ORDER
    )
    extra_key = f"counts_including_extra_{len(extra_out)}" if extra_out else None

    # metadata for sources.json
    raw_used = (
        f"data-analysis/raw/{raw_path.name} ({raw_data['fetched_count']}/{raw_data['posts_count']} posts fetched from live Discourse JSON pages)"
        if raw_data
        else "thread not fetched"
    )
    methodology = [
        f"One primary entry per source counted in all_stats.json (sum of sources = {total_reported_sources} across the {users_with_sources} users with a sources field); when a user grouped volumes/series into one reported source, volumes are recorded in volume_or_part/notes to preserve the reported source count exactly.",
        "pages_read and characters_read contain the count for that specific source when explicitly reported in the thread/table, or when it is a single-source total. Combined group totals that cannot be attributed to an individual source are NOT invented: pages_read stays null, group_pages_total holds the combined count, and pages_read_note explains the grouping. Approximate/minimum counts are kept only with a note.",
        "Per-source time is used when explicitly reported per source or directly derivable from explicit timer checkpoints/session rows. Otherwise time_read_seconds is null and time_confidence explains why.",
        "Titles/categories were cross-checked against post text, attached tables, and the reported source counts in data/all_stats.json (which is kept authoritative for user totals).",
        "Uncertain identities/classifications are flagged with needs_review=true, low/medium confidence, and listed under uncertainty_flags. Deliberately conservative rule: don't guess a title if it cannot be identified quickly; mark low confidence / placeholder instead.",
    ] + (curation.get("methodology_extra") or [])

    metadata = OrderedDict(
        [
            ("event", EVENT_NAMES.get(season, season)),
            ("thread_url", thread_url),
            ("thread_json_used", raw_used),
            ("stats_source", f"wanikani-marathon-stats/data/all_stats.json → {season}"),
            ("total_sources_in_all_stats", total_reported_sources),
            ("total_source_entries", len(sources_out)),
            ("users_in_all_stats", len(stats)),
            ("users_with_mapped_sources", sum(1 for u in users_out if u["mapped_source_ids"])),
            ("generated_on", curation.get("generated_on") or TODAY),
            ("methodology", methodology),
            ("time_confidence_values", TIME_CONFIDENCE_VALUES),
            ("category_taxonomy", CATEGORY_TAXONOMY),
            ("important_caveats", curation.get("important_caveats") or []),
            (
                "count_policy",
                OrderedDict(
                    [
                        ("pages_read", "Specific-source page count, or null if not reported for that source. For single-source users, the user total equals the source count."),
                        ("characters_read", "Specific-source character count, or null if not reported for that source."),
                        ("pages_read_note", "Explains derivation, approximation, or why a page count is null/combined."),
                        ("characters_read_note", "Explains derivation/approximation or discrepancy."),
                        ("group_pages_total", "Combined page total spanning multiple source rows when no per-source split was provided; null otherwise."),
                    ]
                ),
            ),
        ]
    )

    broad_cats = OrderedDict(
        [
            (
                "policy",
                "Every primary source is assigned exactly one broad category. prose covers all non-comic prose books (novels, light novels, children’s novels, short stories, nonfiction/essays/criticism); textbooks, graded readers and unknown sources go to others unless/until identified as prose.",
            ),
            ("definitions", {
                "manga_and_comics": "Manga, webcomics/webtoons, and comic anthologies.",
                "prose": "Book-length written content: novels, light novels, children’s novels, short stories, nonfiction/essays/criticism.",
                "video_games_and_visual_novels": "Video games and visual novels.",
                "others": "Study/test-prep materials, graded readers, and unidentified sources that do not fit the other three groups.",
            }),
            ("detailed_to_broad_mapping", DETAILED_TO_BROAD),
            (f"counts_primary_{len(sources_out)}", counts_by_broad),
        ]
    )
    if extra_key:
        broad_cats[extra_key] = counts_incl_extra
    broad_cats["others_entry_ids"] = [s["id"] for s in sources_out if s["broad_category"] == "others"]
    broad_cats["notes"] = curation.get("broad_category_notes") or [
        "Visual novels are grouped with video games as requested.",
        "Unknown sources from users without identifiable posts are kept in others and flagged for review.",
    ]

    sources_doc = OrderedDict(
        [
            ("metadata", metadata),
            ("users", users_out),
            ("sources", sources_out),
            ("uncertainty_flags", uncertainty_flags),
            ("extra_unlisted_sources", extra_out),
            ("extra_uncertainty_flags", extra_uncertainty),
            ("broad_categories", broad_cats),
        ]
    )
    (outdir / f"{slug}-sources.json").write_text(json.dumps(sources_doc, ensure_ascii=False, indent=2) + "\n")

    # sources-by-user.json
    by_user_meta = OrderedDict(
        [
            ("description", f"Per-user rollup of {season} readathon sources, grouped into manga (+ comics), prose, video games (+ visual novels), and others."),
            ("source_mapping_file", f"data-analysis/{slug}/{slug}-sources.json"),
            ("generated_on", curation.get("generated_on") or TODAY),
            ("primary_source_count", len(sources_out)),
            ("extra_unlisted_source_count", len(extra_out)),
            ("user_count", len(stats)),
            ("includes_extra_unlisted_sources_in_user_categories", True),
            ("broad_categories", [
                {"key": "manga_and_comics", "label": BROAD_LABELS["manga_and_comics"], "definition": "Manga, webcomics/webtoons, and comic anthologies."},
                {"key": "prose", "label": BROAD_LABELS["prose"], "definition": "Book-length written content: novels, light novels, children’s novels, short stories, nonfiction/essays/criticism."},
                {"key": "video_games_and_visual_novels", "label": BROAD_LABELS["video_games_and_visual_novels"], "definition": "Video games and visual novels."},
                {"key": "others", "label": BROAD_LABELS["others"], "definition": "Study/test-prep materials, graded readers, and unidentified sources that do not fit the other three groups."},
            ]),
            ("aggregation_rules", OrderedDict([
                ("metric_object", "Each category has a value/basis set for time_read_seconds, pages_read, and characters_read, plus source_value_sum (sum of known per-source values), sources_with_value, missing_source_ids, and source_values_complete."),
                ("basis_sum_of_sources", "Every source in the category had a value; the category value is the sum of those source values."),
                ("basis_user_total_single_category", "Per-source values were incomplete, but all of this user’s sources fall in this category, so the user’s reported all_stats total is used as the category value (source_value_sum shows the smaller per-source sum)."),
                ("basis_derived_remainder_from_user_total", "Per-source values were incomplete in one category (or more than one, if the other categories are complete); the category value is the user-reported total minus the sum of the other complete categories."),
                ("basis_sum_of_sources_partial", "Some source values are missing and no category-level fallback applies; the value is the sum of known per-source values and complete=false."),
                ("basis_none", "No value exists for this category and no fallback applies."),
                ("basis_empty_category", "User has no sources in this category; value is null and sources is empty."),
                ("reported_totals", "Each user’s original all_stats.json total is preserved under reported_totals. Discrepancies between source sums and reported totals remain flagged in the source mapping file."),
            ])),
            ("global_summary", OrderedDict([
                ("note", "Global rollup uses raw per-source values only (no user-total fallbacks), includes extra unlisted sources where present, and known_sum is only a partial total where source values are missing."),
                ("by_broad_category", global_by_cat),
            ])),
        ]
    )
    (outdir / f"{slug}-sources-by-user.json").write_text(
        json.dumps(OrderedDict([("metadata", by_user_meta), ("users", by_user_users)]), ensure_ascii=False, indent=2) + "\n"
    )

    # scores-by-user.json
    (outdir / f"{slug}-scores-by-user.json").write_text(
        json.dumps(scores, ensure_ascii=False, indent=2) + "\n"
    )

    # category-wrapup.json
    wrap_cats = OrderedDict()
    participants_by_cat = OrderedDict()
    mapped_scores = {
        "manga": "manga_and_comics",
        "prose": "prose",
        "video_games": "video_games_and_visual_novels",
        "others": "others",
    }
    all_category_user_values = []
    for short, broad in mapped_scores.items():
        parts = [u for u in by_user_users if u["categories"][broad]["source_count"] > 0]
        rec = OrderedDict(
            [
                ("label", BROAD_LABELS[broad]),
                ("by_user_category_key", broad),
                ("source_count", sum(u["categories"][broad]["source_count"] for u in parts)),
                ("primary_source_count", sum(u["categories"][broad]["primary_source_count"] for u in parts)),
                ("extra_unlisted_source_count", sum(u["categories"][broad]["extra_unlisted_source_count"] for u in parts)),
                ("participant_count", len(parts)),
            ]
        )
        time_vals = [(u["user"], u["categories"][broad]["time_read_seconds"]) for u in parts]
        page_vals = [(u["user"], u["categories"][broad]["pages_read"]) for u in parts]
        char_vals = [(u["user"], u["categories"][broad]["characters_read"]) for u in parts]
        time_present = [(n, v) for n, v in time_vals if v is not None]
        page_present = [(n, v) for n, v in page_vals if v is not None]
        char_present = [(n, v) for n, v in char_vals if v is not None]
        rec["time_read_seconds"] = sum(v for _, v in time_present) if time_present else None
        rec["time_read_hms"] = hms(rec["time_read_seconds"])
        rec["time_participants_with_value"] = len(time_present)
        rec["time_participants_missing"] = [n for n, v in time_vals if v is None]
        rec["pages_read"] = sum(v for _, v in page_present) if page_present else None
        rec["pages_participants_with_value"] = len(page_present)
        rec["pages_participants_missing"] = [n for n, v in page_vals if v is None]
        rec["characters_read"] = sum(v for _, v in char_present) if char_present else None
        rec["characters_participants_with_value"] = len(char_present)
        rec["characters_participants_with_value_users"] = [n for n, _ in char_present]
        rec["characters_participants_missing_count"] = len(parts) - len(char_present)
        wrap_cats[short] = rec
        plist = []
        for u in parts:
            c = u["categories"][broad]
            plist.append(
                OrderedDict(
                    [
                        ("user", u["user"]),
                        ("source_count", c["source_count"]),
                        ("primary_source_count", c["primary_source_count"]),
                        ("extra_unlisted_source_count", c["extra_unlisted_source_count"]),
                        ("time_read_seconds", c["time_read_seconds"]),
                        ("time_read_hms", c["time_read_hms"]),
                        ("pages_read", c["pages_read"]),
                        ("characters_read", c["characters_read"]),
                    ]
                )
            )
        plist.sort(
            key=lambda p: (
                -(p["time_read_seconds"] if p["time_read_seconds"] is not None else -1),
                -(p["pages_read"] if p["pages_read"] is not None else -1),
                p["user"],
            )
        )
        participants_by_cat[short] = plist
        for u in parts:
            all_category_user_values.append((u["user"], broad, u["categories"][broad]))

    # shares
    total_time = sum(c["time_read_seconds"] for c in wrap_cats.values() if c["time_read_seconds"] is not None)
    total_pages = sum(c["pages_read"] for c in wrap_cats.values() if c["pages_read"] is not None)
    total_chars = sum(c["characters_read"] for c in wrap_cats.values() if c["characters_read"] is not None)
    for c in wrap_cats.values():
        c["share_of_all_categories_time_pct"] = round(100.0 * c["time_read_seconds"] / total_time, 2) if c["time_read_seconds"] is not None and total_time else None
        c["share_of_all_categories_pages_pct"] = round(100.0 * c["pages_read"] / total_pages, 2) if c["pages_read"] is not None and total_pages else None
        c["share_of_all_categories_characters_pct"] = round(100.0 * c["characters_read"] / total_chars, 2) if c["characters_read"] is not None and total_chars else None

    # user category membership counts
    membership_counts = {}
    for u in by_user_users:
        n = sum(1 for b in BROAD_ORDER if u["categories"][b]["source_count"] > 0)
        membership_counts[str(n)] = membership_counts.get(str(n), 0) + 1
    for i in range(1, 5):
        membership_counts.setdefault(str(i), 0)

    all_categories = OrderedDict(
        [
            ("source_count", sum(c["source_count"] for c in wrap_cats.values())),
            ("primary_source_count", sum(c["primary_source_count"] for c in wrap_cats.values())),
            ("extra_unlisted_source_count", sum(c["extra_unlisted_source_count"] for c in wrap_cats.values())),
            ("distinct_user_count", len(stats)),
            ("category_participant_memberships", sum(c["participant_count"] for c in wrap_cats.values())),
            ("users_by_number_of_categories_participated", OrderedDict(sorted(membership_counts.items()))),
            ("time_read_seconds", total_time if total_time else None),
            ("time_read_hms", hms(total_time) if total_time else None),
            ("pages_read", total_pages if total_pages else None),
            ("characters_read", total_chars if total_chars else None),
            ("notes", curation.get("wrapup_all_categories_notes") or []),
        ]
    )

    # cross-check against all_stats
    def user_category_totals(u):
        vals = {}
        for metric in ("time", "pages", "characters"):
            vals[metric] = sum(
                u["categories"][b][f"{'time_read_seconds' if metric == 'time' else 'pages_read' if metric == 'pages' else 'characters_read'}"] or 0
                for b in BROAD_ORDER
                if u["categories"][b][f"{'time_read_seconds' if metric == 'time' else 'pages_read' if metric == 'pages' else 'characters_read'}"] is not None
            )
        return vals

    stats_time = sum(parse_hms_seconds(e.get("time")) or 0 for e in stats)
    stats_pages = sum(e.get("pages") or 0 for e in stats)
    stats_chars = sum(e.get("characters") or 0 for e in stats)
    stats_sources = sum(e.get("sources") or 0 for e in stats)

    current_totals = OrderedDict(
        [
            ("users", len(stats)),
            ("time_seconds", stats_time),
            ("time_hms", hms(stats_time)),
            ("pages", stats_pages),
            ("characters", stats_chars),
            ("sources", stats_sources),
        ]
    )
    rollup_sources = all_categories["source_count"]
    rollup_time = all_categories["time_read_seconds"] or 0
    rollup_pages = all_categories["pages_read"] or 0
    rollup_chars = all_categories["characters_read"] or 0

    sources_diff = []
    time_diff = []
    pages_diff = []
    chars_diff = []
    for u in by_user_users:
        ut = user_category_totals(u)
        rep = u["reported_totals"]
        if u["mapped_source_count"] != (rep["sources"] or 0):
            sources_diff.append({
                "user": u["user"],
                "change": u["mapped_source_count"] - (rep["sources"] or 0),
                "reason": f"Category rollup counts {u['mapped_source_count']} source(s) vs all_stats {rep['sources']} (includes extra unlisted/unresolved entries).",
            })
        if rep["time_seconds"] is not None and ut["time"] != rep["time_seconds"]:
            time_diff.append({
                "user": u["user"],
                "change_seconds": ut["time"] - rep["time_seconds"],
                "change_hms": hms(ut["time"] - rep["time_seconds"]),
                "reason": f"Category-accounted time {hms(ut['time'])} vs all_stats {rep['time']} ({hms(ut['time'] - rep['time_seconds'])}).",
            })
        if rep["pages"] is not None and ut["pages"] != rep["pages"]:
            pages_diff.append({
                "user": u["user"],
                "change": ut["pages"] - rep["pages"],
                "reason": f"Category-accounted pages {ut['pages']} vs all_stats {rep['pages']}.",
            })
        if rep["characters"] is not None and ut["characters"] != rep["characters"]:
            chars_diff.append({
                "user": u["user"],
                "change": ut["characters"] - rep["characters"],
                "reason": f"Category-accounted characters {ut['characters']} vs all_stats {rep['characters']}.",
            })

    explanation_overrides = curation.get("cross_check_reasons") or {}
    for lst, key in ((sources_diff, "sources"), (time_diff, "time"), (pages_diff, "pages"), (chars_diff, "characters")):
        for item in lst:
            if item["user"] in explanation_overrides.get(key, {}):
                item["reason"] = explanation_overrides[key][item["user"]]

    wrapup = OrderedDict(
        [
            ("metadata", OrderedDict([
                ("description", f"{season} marathon-level wrapup across four broad categories (manga/comics, prose, video games/visual novels, others), with time, pages, and characters per category plus per-user participation within each category."),
                ("season", season),
                ("generated_on", curation.get("generated_on") or TODAY),
                ("based_on", [
                    f"data-analysis/{slug}/{slug}-sources-by-user.json",
                    f"data-analysis/{slug}/{slug}-audit.json",
                    f"data/all_stats.json ({season}, read-only reference for cross-check; not modified)",
                ]),
                ("category_keys", {
                    "manga": "manga (+ comics); detailed categories mapped here: manga, webcomic",
                    "prose": "prose; includes novel, light_novel, childrens_novel, short_story, nonfiction",
                    "video_games": "video games (+ visual novels); includes visual_novel and video_game",
                    "others": "others; includes textbook, graded_reader, and unknown",
                }),
                ("methodology", [
                    f"For each user and category, take the category-level time_read_seconds, pages_read, and characters_read from {slug}-sources-by-user.json (which includes single-category user-total fallback and derived remainders where per-source data was incomplete).",
                    "Sum those per-user category values across all users to get each category’s marathon totals. A null per-user category value is not treated as zero; it is reported in the missing list for that category/metric.",
                    "Pages and characters are alternative tracking units and are not convertible or additive with each other. Some users reported both for the same source; each metric is summed separately across all reported values.",
                    "Include extra unlisted sources where present (part of the source mapping but omitted from all_stats.json).",
                    "Category totals are not forced to reconcile to data/all_stats.json; differences are enumerated under cross_check_against_all_stats.",
                ]),
                ("counting_notes", curation.get("wrapup_counting_notes") or [
                    "A participant may appear in more than one category; participant_count by category therefore sums to more than the distinct user count.",
                    "Missing pages or characters usually means the source was tracked in the other unit or not reported, not that zero was read.",
                ]),
            ])),
            ("marathon_totals", OrderedDict([
                ("by_category", wrap_cats),
                ("all_categories", all_categories),
            ])),
            ("participants_by_category", participants_by_cat),
            ("cross_check_against_all_stats", OrderedDict([
                ("all_stats_current_totals", current_totals),
                ("category_rollup_totals", OrderedDict([
                    ("users", len(stats)),
                    ("sources", rollup_sources),
                    ("time_seconds", rollup_time),
                    ("time_hms", hms(rollup_time)),
                    ("pages", rollup_pages),
                    ("characters", rollup_chars),
                ])),
                ("category_rollup_minus_all_stats_current", OrderedDict([
                    ("sources", rollup_sources - stats_sources),
                    ("time_seconds", rollup_time - stats_time),
                    ("time_hms", hms(rollup_time - stats_time)),
                    ("pages", round(rollup_pages - stats_pages, 4)),
                    ("characters", rollup_chars - stats_chars),
                ])),
                ("difference_explanations", OrderedDict([
                    ("sources", sources_diff),
                    ("time", time_diff),
                    ("pages", pages_diff),
                    ("characters", chars_diff),
                ])),
                ("notes", curation.get("cross_check_notes") or []),
            ])),
        ]
    )
    (outdir / f"{slug}-category-wrapup.json").write_text(json.dumps(wrapup, ensure_ascii=False, indent=2) + "\n")

    # audit.json
    clear_mistakes = audit_spec.get("clear_mistakes")
    minor = audit_spec.get("minor_discrepancies")
    checked = audit_spec.get("items_checked_and_left_unchanged")
    if clear_mistakes is None:
        clear_mistakes = []
        # auto-detect only blatant cases where curated source totals sum exactly differ and source was labelled clear in curation
    if minor is None:
        minor = []
        for item in time_diff:
            if item["user"] not in [m.get("user") for m in clear_mistakes]:
                minor.append({
                    "user": item["user"],
                    "field": "time",
                    "current": next((e.get("time") for e in stats if e["user"] == item["user"]), None),
                    "thread_value": hms(parse_hms_seconds(next((e.get("time") for e in stats if e["user"] == item["user"]), None)) + item["change_seconds"]),
                    "difference_seconds": item["change_seconds"],
                    "why": item["reason"],
                })
    if checked is None:
        checked = []

    adjusted = None
    if clear_mistakes:
        adj_time = current_totals["time_seconds"]
        adj_pages = current_totals["pages"]
        adj_chars = current_totals["characters"]
        adj_sources = current_totals["sources"]
        for item in clear_mistakes:
            if item["field"] == "time":
                adj_time += item.get("change_seconds", 0)
            elif item["field"] == "pages":
                adj_pages += item.get("change", 0) or 0
            elif item["field"] == "characters":
                adj_chars += item.get("change", 0) or 0
            elif item["field"] == "sources":
                adj_sources += item.get("change", 0) or 0
        adjusted = OrderedDict([
            ("note", "Totals after applying only the clear mistakes above."),
            ("users", len(stats)),
            ("time_seconds", OrderedDict([
                ("current", current_totals["time_seconds"]),
                ("adjusted", adj_time),
                ("change_seconds", adj_time - current_totals["time_seconds"]),
                ("change_hms", hms(adj_time - current_totals["time_seconds"])),
                ("current_hms", current_totals["time_hms"]),
                ("adjusted_hms", hms(adj_time)),
            ])),
            ("pages", OrderedDict([("current", current_totals["pages"]), ("adjusted", adj_pages), ("change", adj_pages - current_totals["pages"])])),
            ("characters", OrderedDict([("current", current_totals["characters"]), ("adjusted", adj_chars), ("change", adj_chars - current_totals["characters"])])),
            ("sources", OrderedDict([("current", current_totals["sources"]), ("adjusted", adj_sources), ("change", adj_sources - current_totals["sources"])])),
        ])

    unresolved = [
        {"user": u["user"], "title": s["title_ja"], "id": s["id"], "category": s["category"]}
        for u in users_out
        for s in sources_out
        if s["user"] == u["user"] and s["category"] == "unknown"
    ]
    uncertain_count = len(uncertainty_flags)

    audit_doc = OrderedDict([
        ("metadata", OrderedDict([
            ("description", f"Audit notes for the {season} block of data/all_stats.json, comparing the repository scoring table with the readathon forum thread / source-level mapping. Headline adjustments are NOT applied to data/all_stats.json; this file records the findings."),
            ("season", season),
            ("thread_url", thread_url),
            ("audited_stats_file", "data/all_stats.json"),
            ("source_mapping_file", f"data-analysis/{slug}/{slug}-sources.json"),
            ("sources_by_user_file", f"data-analysis/{slug}/{slug}-sources-by-user.json"),
            ("scores_by_user_file", f"data-analysis/{slug}/{slug}-scores-by-user.json"),
            ("generated_on", curation.get("generated_on") or TODAY),
            ("applied_to_all_stats", False),
        ])),
        ("current_totals_in_all_stats", current_totals),
        ("clear_mistakes", clear_mistakes),
        ("adjusted_totals", adjusted),
        ("minor_discrepancies_not_in_headline", OrderedDict([
            ("note", "Small logging/rounding differences, unsplit grouped counts, or edits not treated as definite table errors. Optional corrections are shown separately and are not included in adjusted_totals."),
            ("items", minor),
        ])),
        ("items_checked_and_left_unchanged", checked),
        ("source_reconciliation", OrderedDict([
            ("users_in_all_stats", len(stats)),
            ("users_with_mapped_sources", sum(1 for u in users_out if u["mapped_source_ids"])),
            ("reported_sources_sum", total_reported_sources),
            ("mapped_primary_sources", len(sources_out)),
            ("extra_unlisted_sources", len(extra_out)),
            ("unresolved_source_placeholders", unresolved),
            ("users_with_no_sources_field", [e["user"] for e in stats if e.get("sources") is None]),
            ("uncertainty_flag_count", uncertain_count),
            ("needs_review_source_count", sum(1 for s in sources_out if s["needs_review"])),
            ("notes", curation.get("reconciliation_notes") or []),
        ])),
        ("summary", OrderedDict([
            ("headline_adjustments", curation.get("audit_headline_summary") or ("none recorded; all_stats totals left as-is" if not clear_mistakes else "see clear_mistakes")),
            ("adjusted_season_totals", OrderedDict([
                ("time_hms", adjusted["time_seconds"]["adjusted_hms"] if adjusted else current_totals["time_hms"]),
                ("pages", adjusted["pages"]["adjusted"] if adjusted else current_totals["pages"]),
                ("characters", adjusted["characters"]["adjusted"] if adjusted else current_totals["characters"]),
                ("sources", adjusted["sources"]["adjusted"] if adjusted else current_totals["sources"]),
                ("users", len(stats)),
            ])),
            ("coverage", OrderedDict([
                ("reported_sources", total_reported_sources),
                ("mapped_primary_sources", len(sources_out)),
                ("extra_unlisted_sources", len(extra_out)),
                ("unresolved_placeholders", len(unresolved)),
                ("uncertainty_flags", uncertain_count),
            ])),
        ])),
    ])
    (outdir / f"{slug}-audit.json").write_text(json.dumps(audit_doc, ensure_ascii=False, indent=2) + "\n")

    # reading breakdown
    subprocess.run(
        [sys.executable, str(BASE / "generate_reading_breakdown.py"), season],
        check=True,
    )
    print(f"built {season}: {len(sources_out)} primary sources, {len(extra_out)} extra, {len(stats)} users, {uncertain_count} uncertainty flags")
    auto_uncat = sorted({src["title_ja"] for src in sources_out if src["category"] == "manga" and any(fl["id"] == src["id"] and "classification_uncertain" in fl["flags"] for fl in uncertainty_flags)})
    if auto_uncat:
        print("AUTO_CATEGORY_NEEDS_REVIEW:", " | ".join(auto_uncat[:80]))


if __name__ == "__main__":
    build(sys.argv[1])
