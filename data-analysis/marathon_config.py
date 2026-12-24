"""Shared marathon registry for the data-analysis scripts.

To add a new marathon, add its display name -> folder slug in SLUGS (and an
EVENT_NAMES entry when its forum event title differs from the season name),
then update data/marathon-threads.json and data/all_stats.json.
"""

DEFAULT_SEASON = "Winter 2026"

SLUGS = {
    "Summer 2024": "summer-2024",
    "Fall 2024": "fall-2024",
    "Winter 2024": "winter-2024",
    "Spring 2025": "spring-2025",
    "Summer 2025": "summer-2025",
    "Autumn 2025": "autumn-2025",
    "Winter 2025": "winter-2025",
    "Spring 2026": "spring-2026",
    "Summer 2026": "summer-2026",
    "Autumn 2026": "autumn-2026",
    "Winter 2026": "winter-2026",
}

EVENT_NAMES = {
    "Summer 2024": "Summer 2024 (2024 Summer Solstice 24-hour Readathon)",
    "Fall 2024": "Fall 2024 (2024 Fall Equinox 24-hour Readathon)",
    "Winter 2024": "Winter 2024 (2024 Winter Solstice 24-hour Readathon)",
    "Spring 2025": "Spring 2025 (2025 Spring Equinox 24-hour Readathon)",
    "Summer 2025": "Summer 2025 (2025 Summer Solstice 24-hour Readathon)",
    "Autumn 2025": "Autumn 2025 (2025 Autumn Equinox 24-hour Readathon)",
    "Winter 2025": "Winter 2025 (2025 Winter Solstice 24-hour Readathon)",
    "Spring 2026": "Spring 2026 (2026 Spring Equinox 24-hour Readathon)",
    "Summer 2026": "Summer 2026 (2026 Summer Solstice 24-hour Readathon)",
    "Autumn 2026": "Autumn 2026 (2026 Autumn Equinox 24-hour Readathon)",
    "Winter 2026": "Winter 2026 (2026 Winter Solstice 24-hour Readathon)",
}

# Winter 2026 was curated directly from the live thread; its raw snapshot was not
# stored under data-analysis/raw/. Future marathons should be fetched normally.
RAW_SNAPSHOT_EXCLUDED = {"Winter 2026"}
