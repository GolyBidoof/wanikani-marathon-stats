#!/usr/bin/env python3
"""Anonymize generated marathon analysis JSON files.

Every participant receives a stable person ID derived from their canonical
username. Derived output JSON files replace structured username references
with person IDs; usernames are retained only for IDs listed in
``data-analysis/allowlist.json``. Free-text notes are scrubbed of
non-allowlisted usernames as well.

Raw forum snapshots (``data-analysis/raw/*``) and hand-authored curation
inputs (``curation.json``) are internal build inputs and are intentionally not
rewritten by this pass.

Usage:
  python3 data-analysis/anonymize_outputs.py            # rewrite derived outputs
  python3 data-analysis/anonymize_outputs.py --id NAME  # print a person ID
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
ROOT = BASE.parent
ALLOWLIST_FILE = BASE / "allowlist.json"
USERS_FILE = ROOT / "data" / "users.json"

OUTPUT_SUFFIXES = (
    "-sources.json",
    "-sources-by-user.json",
    "-scores-by-user.json",
    "-category-wrapup.json",
    "-audit.json",
    "-reading-breakdown-by-user.json",
    "-reading-breakdown-marathon.json",
    "curation.json",
)

PROTECTED_STRING_KEYS = {
    "title_ja",
    "title_en",
    "title_en_or_romaji",
    "base_title_ja",
    "title",
    "label",
    "labels",
    "raw",
    "volume_or_part",
    "subcategories",
    "format_tags",
}


def fnv1a32(text: str, offset: int) -> int:
    value = offset
    for byte in text.encode("utf-8"):
        value ^= byte
        value = (value * 0x01000193) & 0xFFFFFFFF
    return value


def person_id_for_username(username: str) -> str:
    normalized = username.strip().lower()
    return f"p_{fnv1a32(normalized, 0x811C9DC5):08x}{fnv1a32(normalized, 0x050C5D1F):08x}"


def load_allowlist() -> set[str]:
    if not ALLOWLIST_FILE.exists():
        return set()
    data = json.loads(ALLOWLIST_FILE.read_text())
    return {str(value) for value in data.get("allowlist", []) if isinstance(value, str)}


def load_usernames() -> list[str]:
    by_lower: dict[str, str] = {}
    canonical_users = json.loads(USERS_FILE.read_text())
    for name in canonical_users:
        if isinstance(name, str) and name.strip():
            by_lower[name.strip().lower()] = name.strip()

    raw_dir = BASE / "raw"
    for path in sorted(raw_dir.glob("*.json")):
        try:
            data = json.loads(path.read_text())
        except Exception:
            continue
        posts = data.get("posts", []) if isinstance(data, dict) else data
        if not posts and isinstance(data, dict):
            posts = data.get("post_stream", {}).get("posts", [])
        for post in posts or []:
            if isinstance(post, dict):
                username = post.get("username")
                if isinstance(username, str) and username.strip():
                    by_lower.setdefault(username.strip().lower(), username.strip())

    for path in sorted(BASE.glob("*/curation.json")):
        try:
            data = json.loads(path.read_text())
        except Exception:
            continue
        users = data.get("users")
        if isinstance(users, dict):
            for key in users:
                if (
                    isinstance(key, str)
                    and key.strip()
                    and not re.fullmatch(r"p_[0-9a-f]{16}", key.strip())
                ):
                    by_lower.setdefault(key.strip().lower(), key.strip())

    return sorted(by_lower.values(), key=str.lower)


def output_files() -> list[Path]:
    files: list[Path] = []
    for folder in sorted(path for path in BASE.iterdir() if path.is_dir()):
        if folder.name in {"raw", "__pycache__"}:
            continue
        for path in sorted(folder.glob("*.json")):
            if any(path.name.endswith(suffix) for suffix in OUTPUT_SUFFIXES):
                files.append(path)
    return files


class Anonymizer:
    def __init__(self, usernames: list[str], allowed_ids: set[str]):
        self.canonical_by_lower = {name.lower(): name for name in usernames}
        self.id_by_lower = {name.lower(): person_id_for_username(name) for name in usernames}
        self.username_by_id = {
            self.id_by_lower[name.lower()]: name for name in usernames
        }
        self.allowed_ids = allowed_ids
        self.allowed_usernames = {
            name for name in usernames if self.id_by_lower[name.lower()] in allowed_ids
        }
        self.allowed_username_by_id = {
            self.id_by_lower[name.lower()]: name for name in self.allowed_usernames
        }
        self.non_allowed_usernames = [
            name for name in sorted(usernames, key=len, reverse=True) if name not in self.allowed_usernames
        ]
        self.patterns = [
            (
                name,
                self.id_by_lower[name.lower()],
                re.compile(
                    r"(?<![A-Za-z0-9_])" + re.escape(name) + r"(?![A-Za-z0-9_])",
                    re.IGNORECASE,
                ),
            )
            for name in self.non_allowed_usernames
        ]
        self.unknown_usernames: set[str] = set()

    def resolve_username(self, value: str) -> tuple[str, str] | None:
        key = value.strip().lower()
        canonical = self.canonical_by_lower.get(key)
        if canonical is not None:
            return canonical, self.id_by_lower[key]
        canonical_from_id = self.username_by_id.get(value.strip())
        if canonical_from_id is not None:
            return canonical_from_id, value.strip()
        return None

    def scrub_text(self, text: str) -> str:
        if not text:
            return text
        for _name, pid, pattern in self.patterns:
            text = pattern.sub(pid, text)
        return text

    def transform(self, node, parent_key: str | None = None):
        if isinstance(node, dict):
            result = {}
            for key, value in node.items():
                if key == "user" and isinstance(value, str):
                    resolved = self.resolve_username(value)
                    if resolved is not None:
                        canonical, pid = resolved
                        result["user_id"] = pid
                        if canonical in self.allowed_usernames:
                            result["username"] = canonical
                        continue
                if key == "username" and isinstance(value, str):
                    resolved = self.resolve_username(value)
                    if resolved is not None and resolved[0] in self.allowed_usernames:
                        result["username"] = resolved[0]
                        continue
                    if resolved is not None:
                        continue

                new_key = key
                if isinstance(key, str):
                    resolved_key = self.resolve_username(key)
                    if resolved_key is not None:
                        new_key = resolved_key[1]

                result[new_key] = self.transform(value, key if isinstance(key, str) else None)
            person_id = result.get("user_id")
            if isinstance(person_id, str):
                allowed_name = self.allowed_username_by_id.get(person_id)
                if allowed_name and not result.get("username"):
                    result["username"] = allowed_name
                elif not allowed_name:
                    result.pop("username", None)
            return result
        if isinstance(node, list):
            return [self.transform(item, parent_key) for item in node]
        if isinstance(node, str):
            if parent_key in PROTECTED_STRING_KEYS:
                return node
            resolved = self.resolve_username(node)
            if resolved is not None:
                # Structured username string (e.g. an id in a list): always use ID.
                return resolved[1]
            return self.scrub_text(node)
        return node

    def transform_breakdown_by_user(self, data: dict) -> dict:
        users = data.get("users")
        if not isinstance(users, dict):
            return self.transform(data)
        transformed = {}
        for key, value in data.items():
            if key != "users":
                transformed[key] = self.transform(value)
                continue
            new_users = {}
            for raw_name, record in users.items():
                resolved = self.resolve_username(str(raw_name))
                if resolved is None:
                    new_users[self.scrub_text(str(raw_name))] = self.transform(record)
                    continue
                canonical, pid = resolved
                entry = {"user_id": pid}
                if canonical in self.allowed_usernames:
                    entry["username"] = canonical
                transformed_record = self.transform(record)
                if isinstance(transformed_record, dict):
                    entry.update({k: v for k, v in transformed_record.items() if k not in ("user_id", "username")})
                new_users[pid] = entry
            transformed[key] = new_users
        return transformed

    def transform_scores_by_user(self, data: dict) -> dict:
        transformed = {}
        for raw_name, record in data.items():
            resolved = self.resolve_username(str(raw_name))
            key = resolved[1] if resolved is not None else self.scrub_text(str(raw_name))
            transformed[key] = self.transform(record)
        return transformed

    def transform_curation(self, data: dict) -> dict:
        users = data.get("users")
        if not isinstance(users, dict):
            return self.transform(data)
        transformed = {}
        for key, value in data.items():
            if key != "users":
                transformed[key] = self.transform(value)
                continue
            new_users = {}
            for raw_name, record in users.items():
                resolved = self.resolve_username(str(raw_name))
                if resolved is None:
                    new_users[self.scrub_text(str(raw_name))] = self.transform(record)
                    continue
                canonical, pid = resolved
                entry = {"user_id": pid}
                if canonical in self.allowed_usernames:
                    entry["username"] = canonical
                transformed_record = self.transform(record)
                if isinstance(transformed_record, dict):
                    entry.update(
                        {k: v for k, v in transformed_record.items() if k not in ("user_id", "username")}
                    )
                new_users[pid] = entry
            transformed[key] = new_users
        return transformed

    def transform_file(self, path: Path):
        data = json.loads(path.read_text())
        if path.name.endswith("-reading-breakdown-by-user.json"):
            return self.transform_breakdown_by_user(data)
        if path.name.endswith("-scores-by-user.json"):
            return self.transform_scores_by_user(data)
        if path.name == "curation.json":
            return self.transform_curation(data)
        return self.transform(data)


def validate_anonymized(anonymizer: Anonymizer, files: list[Path]) -> None:
    for path in files:
        data = json.loads(path.read_text())

        def check_string(value: str, parent_key: str | None, location: str) -> None:
            if parent_key in PROTECTED_STRING_KEYS:
                return
            for username, _pid, pattern in anonymizer.patterns:
                if pattern.search(value):
                    raise RuntimeError(
                        f"username {username!r} still appears in {path} ({location})"
                    )

        def walk(node, parent_key: str | None = None, location: str = "") -> None:
            if isinstance(node, dict):
                if "user" in node and isinstance(node["user"], str):
                    raise RuntimeError(f"legacy structured user key left in {path}")
                for key, value in node.items():
                    if (
                        isinstance(key, str)
                        and parent_key not in PROTECTED_STRING_KEYS
                        and key not in anonymizer.username_by_id
                    ):
                        resolved = anonymizer.resolve_username(key)
                        if resolved is not None:
                            raise RuntimeError(f"username key {key!r} left in {path} ({location})")
                    walk(value, key if isinstance(key, str) else None, location + "/" + str(key))
            elif isinstance(node, list):
                for index, item in enumerate(node):
                    walk(item, parent_key, location + f"[{index}]")
            elif isinstance(node, str):
                check_string(node, parent_key, location)

        walk(data)


def main() -> int:
    if len(sys.argv) >= 3 and sys.argv[1] == "--id":
        print(person_id_for_username(" ".join(sys.argv[2:])))
        return 0
    if len(sys.argv) >= 2 and sys.argv[1] in {"-h", "--help"}:
        print(__doc__)
        return 0

    usernames = load_usernames()
    allowed_ids = load_allowlist()
    anonymizer = Anonymizer(usernames, allowed_ids)
    files = output_files()
    if not files:
        print("No derived analysis JSON files found.")
        return 1

    for path in files:
        transformed = anonymizer.transform_file(path)
        path.write_text(json.dumps(transformed, ensure_ascii=False, indent=2) + "\n")

    validate_anonymized(anonymizer, files)
    print(
        f"Anonymized {len(files)} derived JSON files: {len(usernames)} people assigned IDs, "
        f"{len(anonymizer.allowed_usernames)} allowlisted username(s)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
