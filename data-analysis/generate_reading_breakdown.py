"""Build per-user and whole-marathon reading breakdowns for one season.

Usage: python3 data-analysis/generate_reading_breakdown.py "<Season>"

Reads <slug>-sources-by-user.json and data/all_stats.json, then writes the
compact profile and marathon breakdown JSON files consumed by the app.
"""

import json
import re
from collections import OrderedDict
from pathlib import Path

import sys

from marathon_config import DEFAULT_SEASON, SLUGS

SEASON = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SEASON
SLUG = SLUGS[SEASON]
BASE = Path(__file__).resolve().parent / SLUG
SOURCES_FILE = BASE / f"{SLUG}-sources.json"
SOURCE_BY_USER_FILE = BASE / f"{SLUG}-sources-by-user.json"
OUTPUT = BASE / f"{SLUG}-reading-breakdown-by-user.json"
MARATHON_OUTPUT = BASE / f"{SLUG}-reading-breakdown-marathon.json"
CURATION_FILE = BASE / "curation.json"
ALL_STATS_FILE = Path(__file__).resolve().parent.parent / "data" / "all_stats.json"
ALL_STATS_MARATHON = SEASON

BROAD_KEYS = [
    "manga_and_comics",
    "prose",
    "video_games_and_visual_novels",
    "others",
]

SUBCATEGORY_ORDER = {
    "manga_and_comics": ["manga", "webcomic", "unspecified"],
    "prose": [
        "novel",
        "light_novel",
        "childrens_novel",
        "short_story",
        "nonfiction",
        "unspecified",
    ],
    "video_games_and_visual_novels": ["visual_novel", "video_game", "unspecified"],
    "others": ["textbook", "graded_reader", "unknown", "unspecified"],
}

METRICS = ["time", "pages", "characters", "sources"]
FIELD_FOR_METRIC = {
    "time": "time_read_seconds",
    "pages": "pages_read",
    "characters": "characters_read",
}

KANJI_NUMBERS = {
    "一": 1,
    "二": 2,
    "三": 3,
    "四": 4,
    "五": 5,
    "六": 6,
    "七": 7,
    "八": 8,
    "九": 9,
    "十": 10,
}


def make_volume(label, labels, numbers, count, raw):
    return OrderedDict(
        [
            ("label", label),
            ("labels", labels),
            ("numbers", numbers),
            ("count", count),
            ("raw", raw),
        ]
    )


def clean_chapter_suffix(base):
    """Strip a trailing chapter marker from a base title (volume stays null)."""
    return re.sub(
        r"\s+(?:Ch\.?\s*\d+|第\s*\d+\s*話|第[一二三四五六七八九十]+\s*話)"
        r"(?:\s*[〜~～–—-]\s*(?:第\s*)?\d+\s*話)?\s*$",
        "",
        base,
    ).strip()


def parse_source_volume(source):
    """Return (base_title_ja, structured volume or None) for a source.

    Only explicit volume/part markers are parsed; "volume not stated" and
    chapter-only markers stay null rather than being guessed.
    """
    title_ja = (source.get("title_ja") or "").strip()
    title_en = (source.get("title_en_or_romaji") or "").strip()
    raw = (source.get("volume_or_part") or "").strip()
    base = title_ja

    if raw:
        lowered = raw.lower()

        if lowered.startswith("volume not stated"):
            return clean_chapter_suffix(base), None

        if lowered == "chapter 21" or lowered.startswith("chapter "):
            return clean_chapter_suffix(base), None

        # Compound source: "vol. 27 ch. ... + vol. 28 ch. ... (grouped...)"
        separate_vols = [int(value) for value in re.findall(r"vol\.\s*(\d+)", raw, re.I)]
        if len(separate_vols) > 1 and not re.search(r"\bvols\.", raw, re.I):
            labels = [str(value) for value in separate_vols]
            range_match = re.search(r"\s*\d+\s*[–\-~〜]\s*\d+\s*$", base)
            if range_match:
                base = base[: range_match.start()].strip()
            is_contiguous = separate_vols == list(
                range(separate_vols[0], separate_vols[-1] + 1)
            )
            label = (
                f"{separate_vols[0]}–{separate_vols[-1]}"
                if is_contiguous
                else ", ".join(labels)
            )
            return base, make_volume(
                label, labels, separate_vols, len(labels), raw
            )

        # Volume ranges: "vols. 2–3", "tomes 2–5", with optional notes.
        range_match = re.search(
            r"(vols?\.|tomes?)\s*(\d+)\s*[–\-~〜]\s*(\d+)", raw, re.I
        )
        if range_match:
            start, end = int(range_match.group(2)), int(range_match.group(3))
            if end >= start:
                labels = [str(number) for number in range(start, end + 1)]
                base = re.sub(
                    r"\s*" + str(start) + r"\s*[–\-~〜]\s*" + str(end) + r"\s*$",
                    "",
                    base,
                ).strip()
                return base, make_volume(
                    f"{start}–{end}",
                    labels,
                    list(range(start, end + 1)),
                    len(labels),
                    raw,
                )

        # "Spring Log VII" is a named volume/sub-entry rather than a number.
        if lowered.startswith("spring log"):
            base = re.sub(
                r"\s*Spring\s*Log\s*[IVXLCDM]+\s*$", "", base, flags=re.I
            ).strip()
            return base, make_volume(raw, [raw], [], 1, raw)

        # Japanese part markers "上" / "下", e.g. "下 (vol. 3)".
        if raw.startswith("上") or raw.startswith("下"):
            part = raw[0]
            base = re.sub(r"\s*[（(]?[上下][）)]?\s*$", "", base).strip()
            numbers = [
                int(value) for value in re.findall(r"vol\.\s*(\d+)", raw, re.I)
            ]
            return base, make_volume(part, [part], numbers, 1, raw)

        # First story part, e.g. "第一話 上" for Higurashi.
        if raw.startswith("第一話"):
            part = "上" if "上" in raw else ("下" if "下" in raw else raw)
            base = re.sub(r"\s*[（(][上下][）)]\s*$", "", base).strip()
            return base, make_volume(part, [part], [], 1, raw)

        # "Part 2 vol. 4".
        part_match = re.match(r"Part\s+(\d+)\s+vol\.\s*(\d+)", raw, re.I)
        if part_match:
            number = int(part_match.group(2))
            candidate = re.sub(
                r"\s*第[一二三四五六七八九十]+部\s*\d+\s*$", "", base
            ).strip()
            if candidate == base:
                candidate = re.sub(r"\s*" + str(number) + r"\s*$", "", base).strip()
            label = f"第二部 {number}"
            return candidate, make_volume(label, [label], [number], 1, raw)

        # Single volume: "vol. N" with optional notes.
        single_match = re.match(r"vol\.\s*(\d+)", raw, re.I)
        if single_match:
            number = int(single_match.group(1))
            label = str(number)
            stripped = None

            for pattern, candidate_label in (
                (r"\s*" + str(number) + r"巻\s*$", str(number) + "巻"),
                (r"\s*その" + str(number) + r"\s*$", "その" + str(number)),
                (r"\s*" + str(number) + r"\s*$", str(number)),
            ):
                if re.search(pattern, base):
                    stripped = re.sub(pattern, "", base).strip()
                    label = candidate_label
                    break

            if stripped is None:
                kanji_match = re.search(
                    r"\s*([一二三四五六七八九十]+)巻\s*$", base
                )
                if kanji_match:
                    stripped = base[: kanji_match.start()].strip()
                    label = kanji_match.group(0).strip()

            if stripped is None:
                # Subtitle form: "放課後ミステリクラブ 1 金魚の泳ぐプール事件".
                middle_pattern = r"\s+" + str(number) + r"\s+"
                if re.search(middle_pattern, base):
                    stripped = re.sub(middle_pattern, " ", base).strip()
                    label = str(number)

            if stripped is None:
                stripped = base

            labels = [label]
            return stripped, make_volume(label, labels, [number], 1, raw)

    # Explicit series book markers in the English title, e.g.
    # "(Naruse series #3)" or "(十二国記 0)".
    series_match = re.search(r"series\s*#\s*(\d+)", title_en, re.I)
    if series_match:
        number = int(series_match.group(1))
        label = f"#{number}"
        return base, make_volume(label, [label], [number], 1, raw or None)

    series_number_match = re.search(
        r"\(([^()]*?)\s+(\d+)\)\s*$", title_en
    )
    if series_number_match and "十二国記" in title_en:
        number = int(series_number_match.group(2))
        label = f"#{number}"
        return base, make_volume(label, [label], [number], 1, raw or None)

    return clean_chapter_suffix(base), None


def annotate_source(source):
    base_title, volume = parse_source_volume(source)
    source["base_title_ja"] = base_title
    source["volume"] = volume
    return source


def annotate_sources_file(path):
    data = json.loads(path.read_text())
    for source in data.get("sources", []):
        annotate_source(source)
    for source in data.get("extra_unlisted_sources", []):
        annotate_source(source)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return data


def source_annotation_lookup(sources_data):
    by_id = {}
    for source in sources_data.get("sources", []):
        if source.get("id") is not None:
            by_id[str(source["id"])] = source
    by_user_title = {}
    for source in sources_data.get("extra_unlisted_sources", []):
        by_user_title[(source.get("user"), source.get("title_ja"))] = source
    return by_id, by_user_title


def annotate_sources_by_user_file(path, sources_data):
    by_id, by_user_title = source_annotation_lookup(sources_data)
    data = json.loads(path.read_text())
    for user in data.get("users", []):
        for category in user.get("categories", {}).values():
            for source in category.get("sources", []):
                source_id = str(source.get("id"))
                if source_id in by_id:
                    canonical = by_id[source_id]
                    source["base_title_ja"] = canonical.get("base_title_ja")
                    source["volume"] = canonical.get("volume")
                elif (user.get("user"), source.get("title_ja")) in by_user_title:
                    canonical = by_user_title[(user.get("user"), source.get("title_ja"))]
                    source["base_title_ja"] = canonical.get("base_title_ja")
                    source["volume"] = canonical.get("volume")
                else:
                    annotate_source(source)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    return data


def source_metric(source, metric):
    if metric == "sources":
        return 1
    return source.get(FIELD_FOR_METRIC[metric])


def allocate_group_metrics(category, groups, metric):
    """Return per-detailed-group values plus an optional unspecified remainder."""
    if metric == "sources":
        return {key: len(sources) for key, sources in groups.items()}, None

    field = FIELD_FOR_METRIC[metric]
    total = category.get(field)
    values = {
        key: [source.get(field) for source in sources]
        for key, sources in groups.items()
    }
    known = {
        key: sum(value for value in group_values if value is not None)
        for key, group_values in values.items()
    }
    missing_groups = [
        key
        for key, group_values in values.items()
        if any(value is None for value in group_values)
    ]

    if total is None:
        result = {
            key: known[key] if any(value is not None for value in values[key]) else None
            for key in groups
        }
        return result, None

    if not missing_groups:
        return dict(known), None

    if len(groups) == 1:
        only_key = next(iter(groups))
        return {only_key: total}, None

    if len(missing_groups) == 1:
        missing_key = missing_groups[0]
        result = {
            key: known[key] if key != missing_key else None for key in groups
        }
        allocated = sum(value for value in result.values() if value is not None)
        result[missing_key] = total - allocated
        return result, None

    result = {}
    for key in groups:
        has_known = any(value is not None for value in values[key])
        result[key] = known[key] if has_known else None
    allocated = sum(value for value in result.values() if value is not None)
    remainder = total - allocated
    return result, (remainder if remainder != 0 else None)


def aggregate_title_metrics(sources):
    metrics = {}
    for metric in METRICS:
        if metric == "sources":
            metrics[metric] = len(sources)
            continue
        field = FIELD_FOR_METRIC[metric]
        values = [source.get(field) for source in sources]
        if all(value is None for value in values):
            metrics[metric] = None
        else:
            metrics[metric] = sum(value for value in values if value is not None)
    return metrics


def order_volume_labels(labels):
    if all(re.fullmatch(r"\d+", label) for label in labels):
        return sorted(labels, key=int)
    return labels


def build_title_groups(sources, subcategory_metrics):
    grouped = OrderedDict()
    for source in sources:
        base_title = source.get("base_title_ja") or source.get("title_ja") or ""
        grouped.setdefault(base_title, []).append(source)

    title_groups = []
    single_title_group = len(grouped) == 1

    for base_title, group_sources in grouped.items():
        metrics = aggregate_title_metrics(group_sources)
        if single_title_group:
            for metric in METRICS:
                if metrics[metric] is None and subcategory_metrics.get(metric) is not None:
                    metrics[metric] = subcategory_metrics[metric]

        volumes = []
        volume_labels = []
        all_have_volume = True
        for source in group_sources:
            volume = source.get("volume")
            if volume is None:
                all_have_volume = False
            else:
                volume_labels.extend(volume.get("labels") or [])
            volumes.append(
                OrderedDict(
                    [
                        ("id", str(source["id"])),
                        ("title_ja", source.get("title_ja")),
                        ("title_en", source.get("title_en_or_romaji")),
                        ("volume", volume),
                        (
                            "metrics",
                            OrderedDict(
                                (metric, source_metric(source, metric))
                                for metric in METRICS
                            ),
                        ),
                    ]
                )
            )

        if all_have_volume and volume_labels:
            ordered_labels = order_volume_labels(volume_labels)
            volume_count = len(ordered_labels)
        else:
            ordered_labels = []
            volume_count = None

        title_groups.append(
            OrderedDict(
                [
                    ("title_ja", base_title),
                    ("title_en", group_sources[0].get("title_en_or_romaji")),
                    ("volume_count", volume_count),
                    ("volume_labels", ordered_labels),
                    ("metrics", OrderedDict((metric, metrics[metric]) for metric in METRICS)),
                    ("volumes", volumes),
                ]
            )
        )

    return title_groups


def build_user_categories(user):
    categories = OrderedDict()
    for broad in BROAD_KEYS:
        category = user["categories"][broad]
        if category["source_count"] == 0:
            continue

        groups = OrderedDict()
        for source in category["sources"]:
            groups.setdefault(source["detailed_category"], []).append(source)

        totals = {
            "time": category.get("time_read_seconds"),
            "pages": category.get("pages_read"),
            "characters": category.get("characters_read"),
            "sources": category["source_count"],
        }

        per_metric_group_values = {}
        unspecified_metrics = {metric: None for metric in METRICS}
        for metric in METRICS:
            group_values, remainder = allocate_group_metrics(category, groups, metric)
            per_metric_group_values[metric] = group_values
            unspecified_metrics[metric] = remainder

        group_rows = []
        for key, sources in groups.items():
            metrics = {
                metric: per_metric_group_values[metric].get(key) for metric in METRICS
            }
            group_rows.append(
                OrderedDict(
                    [
                        ("key", key),
                        ("metrics", OrderedDict((metric, metrics[metric]) for metric in METRICS)),
                        ("titles", build_title_groups(sources, metrics)),
                    ]
                )
            )

        order = SUBCATEGORY_ORDER[broad]

        def sort_key(row):
            row_metrics = row["metrics"]
            return (
                1 if row["key"] == "unspecified" else 0,
                tuple(
                    -(row_metrics[metric] if row_metrics[metric] is not None else -1)
                    for metric in METRICS
                ),
                order.index(row["key"]) if row["key"] in order else 999,
            )

        group_rows.sort(key=sort_key)

        if any(value is not None for value in unspecified_metrics.values()):
            group_rows.append(
                OrderedDict(
                    [
                        ("key", "unspecified"),
                        (
                            "metrics",
                            OrderedDict(
                                (metric, unspecified_metrics[metric]) for metric in METRICS
                            ),
                        ),
                        ("titles", []),
                    ]
                )
            )

        # Sanity check: every recorded metric total must be fully represented by
        # its detailed/unspecified subcategory values.
        for metric in METRICS:
            total = totals[metric]
            if total is None:
                continue
            represented = sum(
                row["metrics"][metric]
                for row in group_rows
                if row["metrics"][metric] is not None
            )
            if represented != total:
                raise ValueError(
                    f"{user['user']} {broad} {metric}: totals {total} != subcategory sum {represented}"
                )

        categories[broad] = OrderedDict(
            [
                ("totals", OrderedDict((metric, totals[metric]) for metric in METRICS)),
                ("subcategories", group_rows),
            ]
        )
    return categories



def parse_hms_seconds(value):
    if not value or not isinstance(value, str):
        return None
    parts = value.strip().split(":")
    if len(parts) != 3 or any(not part.isdigit() for part in parts):
        return None
    hours, minutes, seconds = (int(part) for part in parts)
    return hours * 3600 + minutes * 60 + seconds


def all_stats_metric_value(entry, metric):
    if not entry:
        return None
    if metric == "time":
        return parse_hms_seconds(entry.get("time"))
    value = entry.get(metric)
    return value if isinstance(value, (int, float)) else None


def accounted_metric_total(categories, metric):
    values = [
        category["totals"].get(metric)
        for category in categories.values()
        if category["totals"].get(metric) is not None
    ]
    return sum(values) if values else None


def reconcile_with_source_totals(categories, source_entry):
    """Return accounted totals, all_stats reported totals and signed residuals.

    The table/pie use the accounted totals so rows always add up. The
    all_stats-reported totals remain the source of truth for the tooltip
    comparison, and any mismatch (including a negative overshoot) is preserved
    in not_accounted_for rather than clamped.
    """
    totals = OrderedDict()
    reported_totals = OrderedDict()
    residuals = OrderedDict()
    has_residual = False
    for metric in METRICS:
        accounted = accounted_metric_total(categories, metric)
        source_total = all_stats_metric_value(source_entry, metric)
        totals[metric] = accounted
        reported_totals[metric] = source_total
        if source_total is not None:
            residual = source_total - (accounted if accounted is not None else 0)
            residuals[metric] = residual if residual != 0 else None
            if residual != 0:
                has_residual = True
        else:
            # If all_stats does not report this metric, extra semantic data is
            # allowed and there is no reported total to compare against.
            residuals[metric] = None

    not_accounted = OrderedDict(residuals) if has_residual else None
    return totals, reported_totals, not_accounted



UNKNOWN_TITLE_MARKERS = (
    "unknown_manga",
    "unknown_source",
    "exact publication unknown",
    "reported story title",
    "(likely",
    "likely;",
)


def is_unknown_title(title_ja, title_en):
    haystack = f"{title_ja or ''} {title_en or ''}".lower()
    if any(marker in haystack for marker in UNKNOWN_TITLE_MARKERS):
        return True
    if (title_ja or "").strip().lower().startswith("unknown"):
        return True
    if (title_en or "").strip().lower().startswith("unknown"):
        return True
    return False


def aggregate_metric_values(entries):
    totals = OrderedDict()
    for metric in METRICS:
        values = [
            entry.get("metrics", {}).get(metric)
            for entry in entries
            if entry.get("metrics", {}).get(metric) is not None
        ]
        totals[metric] = sum(values) if values else None
    return totals


def marathon_title_sort_key(title):
    metrics = title["metrics"]

    def descending(metric):
        value = metrics.get(metric)
        return (value is None, -(value or 0))

    return (
        descending("time"),
        descending("pages"),
        descending("characters"),
        descending("sources"),
        title.get("title_ja") or "",
    )


def build_marathon_breakdown(users):
    """Aggregate known source rows across all readers without mapping people.

    Source rows are known titles only; unknown/placeholder titles, and
    unknown/unspecified subcategories, are not shown. A user's subcategory
    totals are included only when that subcategory has at least one known
    title for that user, so hidden-only contributions (and their fallback
    totals) do not leak into the marathon aggregate. Displayed totals sum the
    visible subcategory totals; reported_totals keeps all_stats totals.
    """
    title_buckets = OrderedDict()
    subcategory_metrics = {}

    for username, record in users.items():
        for broad in BROAD_KEYS:
            category = record.get(broad)
            if not category:
                continue
            for subcategory in category["subcategories"]:
                sub_key = subcategory["key"]
                if sub_key in ("unknown", "unspecified"):
                    continue

                known_titles = []
                for title in subcategory.get("titles", []):
                    title_ja = title.get("title_ja") or title.get("title_en") or ""
                    title_en = title.get("title_en") or ""
                    if is_unknown_title(title_ja, title_en):
                        continue
                    known_titles.append((title, title_ja, title_en))

                if not known_titles:
                    continue

                sub_key_pair = (broad, sub_key)
                accumulated = subcategory_metrics.setdefault(
                    sub_key_pair, {metric: None for metric in METRICS}
                )
                for metric in METRICS:
                    value = subcategory.get("metrics", {}).get(metric)
                    if value is not None:
                        accumulated[metric] = (accumulated[metric] or 0) + value

                for title, title_ja, title_en in known_titles:
                    key = (broad, sub_key, title_ja)
                    bucket = title_buckets.get(key)
                    if bucket is None:
                        bucket = {
                            "title_ja": title_ja,
                            "title_en": title_en,
                            "metrics": {metric: None for metric in METRICS},
                            "volume_unknown": False,
                            "volume_labels": [],
                            "readers": [],
                        }
                        title_buckets[key] = bucket
                    if not bucket["title_en"] and title_en:
                        bucket["title_en"] = title_en
                    for metric in METRICS:
                        value = title.get("metrics", {}).get(metric)
                        if value is not None:
                            bucket["metrics"][metric] = (
                                bucket["metrics"][metric] or 0
                            ) + value
                    volume_count = title.get("volume_count")
                    volume_labels = title.get("volume_labels") or []
                    if not volume_count or not volume_labels:
                        bucket["volume_unknown"] = True
                    else:
                        bucket["volume_labels"].extend(volume_labels)
                    bucket["readers"].append(
                        OrderedDict(
                            [
                                ("user", username),
                                (
                                    "metrics",
                                    OrderedDict(
                                        (
                                            metric,
                                            title.get("metrics", {}).get(metric),
                                        )
                                        for metric in METRICS
                                    ),
                                ),
                                ("volume_count", volume_count),
                                ("volume_labels", list(volume_labels)),
                            ]
                        )
                    )

    categories = OrderedDict()
    for broad in BROAD_KEYS:
        sub_buckets = OrderedDict()
        for (bucket_broad, sub_key, _title_ja), bucket in title_buckets.items():
            if bucket_broad != broad:
                continue
            if bucket["volume_unknown"] or not bucket["volume_labels"]:
                volume_labels = []
                volume_count = None
            else:
                volume_labels = order_volume_labels(
                    sorted(set(bucket["volume_labels"]))
                )
                volume_count = len(volume_labels)
            title_entry = OrderedDict(
                [
                    ("title_ja", bucket["title_ja"]),
                    ("title_en", bucket["title_en"]),
                    ("reader_count", len(bucket["readers"])),
                    (
                        "readers",
                        sorted(bucket["readers"], key=lambda reader: reader["user"].lower()),
                    ),
                    ("volume_count", volume_count),
                    ("volume_labels", volume_labels),
                    (
                        "metrics",
                        OrderedDict(
                            (metric, bucket["metrics"][metric]) for metric in METRICS
                        ),
                    ),
                    ("volumes", []),
                ]
            )
            sub_buckets.setdefault(sub_key, []).append(title_entry)

        if not sub_buckets:
            continue

        order = SUBCATEGORY_ORDER[broad]
        ordered_subkeys = [key for key in order if key in sub_buckets]
        ordered_subkeys += [key for key in sub_buckets if key not in ordered_subkeys]
        subcategories = []
        for sub_key in ordered_subkeys:
            titles = sorted(sub_buckets[sub_key], key=marathon_title_sort_key)
            aggregated = subcategory_metrics[(broad, sub_key)]
            sub_metrics = OrderedDict(
                (metric, aggregated.get(metric)) for metric in METRICS
            )
            subcategories.append(
                OrderedDict(
                    [
                        ("key", sub_key),
                        ("metrics", sub_metrics),
                        ("titles", titles),
                    ]
                )
            )

        category_metrics = OrderedDict()
        for metric in METRICS:
            values = [
                subcategory["metrics"][metric]
                for subcategory in subcategories
                if subcategory["metrics"][metric] is not None
            ]
            category_metrics[metric] = sum(values) if values else None
        categories[broad] = OrderedDict(
            [
                ("totals", category_metrics),
                ("subcategories", subcategories),
            ]
        )

    totals = OrderedDict()
    for metric in METRICS:
        values = [
            category["totals"][metric]
            for category in categories.values()
            if category["totals"][metric] is not None
        ]
        totals[metric] = sum(values) if values else None
    return categories, totals

def main():
    sources_data = annotate_sources_file(SOURCES_FILE)
    by_user = annotate_sources_by_user_file(SOURCE_BY_USER_FILE, sources_data)
    all_stats_entries = json.loads(ALL_STATS_FILE.read_text())[ALL_STATS_MARATHON]
    all_stats_by_user = {
        str(entry.get("user", "")).lower(): entry for entry in all_stats_entries
    }

    users = OrderedDict()
    for user in by_user["users"]:
        username = user["user"]
        categories = build_user_categories(user)
        totals, reported_totals, not_accounted = reconcile_with_source_totals(
            categories, all_stats_by_user.get(username.lower())
        )
        record = OrderedDict(
            [
                ("totals", totals),
                ("reported_totals", reported_totals),
            ]
        )
        if not_accounted is not None:
            record["not_accounted_for"] = not_accounted
        record.update(categories)
        users[username] = record

    marathon_categories, marathon_totals = build_marathon_breakdown(users)
    marathon_reported_totals = OrderedDict()
    for metric in METRICS:
        values = [
            all_stats_metric_value(entry, metric)
            for entry in all_stats_entries
            if all_stats_metric_value(entry, metric) is not None
        ]
        marathon_reported_totals[metric] = sum(values) if values else None
    marathon_not_accounted = OrderedDict()
    for metric in METRICS:
        reported = marathon_reported_totals[metric]
        accounted = marathon_totals[metric]
        if reported is not None:
            residual = reported - (accounted if accounted is not None else 0)
            marathon_not_accounted[metric] = residual if residual != 0 else None
        else:
            marathon_not_accounted[metric] = None

    marathon_output = OrderedDict(
        [
            (
                "metadata",
                OrderedDict(
                    [
                        ("season", SEASON),
                        ("scope", "whole marathon"),
                        (
                            "description",
                            f"Whole-marathon {SEASON} reading breakdown aggregating known source rows across all readers without mapping rows to individual people.",
                        ),
                        (
                            "based_on",
                            [
                                "data/all_stats.json",
                                f"data-analysis/{SLUG}/{SLUG}-reading-breakdown-by-user.json",
                            ],
                        ),
                        ("main_category_order", BROAD_KEYS),
                        (
                            "subcategory_order",
                            OrderedDict(
                                (broad, SUBCATEGORY_ORDER[broad]) for broad in BROAD_KEYS
                            ),
                        ),
                        ("metric_order", METRICS),
                        (
                            "methodology",
                            [
                                "Source rows aggregate known titles by Japanese base title across readers within each broad category and subcategory; rows are not mapped to individual people.",
                                "Subcategory and category totals aggregate the per-reader subcategory metrics for subcategories that contain at least one known source; source rows show their known title metrics and can be partial where titles lack per-source values.",
                                "unknown/unspecified subcategories and titles marked unknown, likely, or with unknown publication are omitted instead of shown as source rows; per-reader subcategories with only unknown titles are excluded from the marathon totals.",
                                "reported_totals is the sum of data/all_stats.json reported totals across readers where that metric is present. not_accounted_for is reported_totals minus accounted totals (signed; negative means the semantic source breakdown overshoots the reported total).",
                                "Volume counts on aggregated source rows use the union of known volume labels; if any contributing row has an unknown volume status, volume metadata is hidden for that source.",
                                "reader_count is the number of distinct readers contributing to an aggregated source row and readers lists each reader's per-metric contribution and volume labels for drill-down.",
                            ],
                        ),
                    ]
                ),
            ),
            (
                "marathon",
                OrderedDict(
                    [
                        ("totals", marathon_totals),
                        ("reported_totals", marathon_reported_totals),
                        ("not_accounted_for", marathon_not_accounted),
                    ]
                ),
            ),
        ]
    )
    marathon_output["marathon"].update(marathon_categories)

    output = OrderedDict(
        [
            (
                "metadata",
                OrderedDict(
                    [
                        ("season", SEASON),
                        (
                            "description",
                            f"Per-user {SEASON} reading breakdown by broad category, detailed subcategory, grouped title and volume, with time, pages, characters, source count and source titles.",
                        ),
                        (
                            "based_on",
                            [
                                "data/all_stats.json",
                                f"data-analysis/{SLUG}/{SLUG}-sources-by-user.json",
                                f"data-analysis/{SLUG}/{SLUG}-scores-by-user.json",
                            ],
                        ),
                        ("main_category_order", BROAD_KEYS),
                        (
                            "subcategory_order",
                            OrderedDict(
                                (broad, SUBCATEGORY_ORDER[broad]) for broad in BROAD_KEYS
                            ),
                        ),
                        ("metric_order", METRICS),
                        (
                            "methodology",
                            [
                                f"Broad-category totals (time, pages, characters, sources) are taken from {SLUG}-sources-by-user.json category totals; those totals feed {SLUG}-scores-by-user.json and the marathon category wrapup.",
                                f"Subcategory splits use per-source values from {SLUG}-sources-by-user.json grouped by detailed_category.",
                                "When every source in a detailed category has a value, the subcategory value is their exact sum.",
                                "When a category has missing source values, a recorded category total is only assigned to a detailed category when there is exactly one detailed category, or when exactly one detailed category has missing values; otherwise the unsplit remainder is placed in an “unspecified” subcategory rather than guessed.",
                                f"Each source has a structured volume property and base_title_ja added in {SLUG}-sources.json and {SLUG}-sources-by-user.json. Only explicit volume/part markers are parsed (vol. N, volume ranges, 上/下, 巻, part markers, explicit series numbers); “volume not stated” and chapter-only entries stay null.",
                                "Title rows group sources within a detailed subcategory by their Japanese base title. Volume count and volume labels come from the volume properties (ranges expand to each volume). A single-title subcategory can reuse the subcategory total when the per-source values are missing.",
                                "Titles keep their reported per-source values; missing title values remain null. A subcategory aggregate can therefore exceed the sum of its known title values when the category total fills an incomplete source row.",
                                f"Per-user reported totals (reported_totals) are taken from data/all_stats.json ({SEASON}) whenever the entry reports the metric; metrics absent from all_stats stay null. The accounted totals (totals) are the sums of the category values so the main table rows always add up.",
                                "If the accounted categories differ from the all_stats-reported total, a not_accounted_for map stores the signed difference (positive when under-accounted, negative when the semantic breakdown overshoots). Overshoots are allowed to stand rather than clamped or redistributed. The UI keeps this out of the table rows, pie slices and share calculation, and exposes it as a tooltip on the metric total.",
                                "Sources count every mapped title in the category. Percentages are calculated per metric from the accounted breakdown total; metrics with no accounted value are omitted from that metric’s chart.",
                                *((json.loads(CURATION_FILE.read_text()).get("breakdown_notes") or []) if CURATION_FILE.exists() else []),
                            ],
                        ),
                    ]
                ),
            ),
            ("users", users),
        ]
    )

    OUTPUT.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n")
    MARATHON_OUTPUT.write_text(
        json.dumps(marathon_output, ensure_ascii=False, indent=2) + "\n"
    )
    print(f"wrote {OUTPUT} ({len(users)} users)")
    print(f"wrote {MARATHON_OUTPUT}")


if __name__ == "__main__":
    main()
