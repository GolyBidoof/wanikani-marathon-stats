# Data inventory and anonymization audit

Generated 2026-12-25.

## Anonymized data (safe to ship with the app)

| Category                                                                      | Files | Location                                                                                                                        | Status                                                                                                         |
| ----------------------------------------------------------------------------- | ----: | ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Public-safe derived outputs: breakdowns by user/marathon, scores by user      |    33 | `data-analysis/<slug>/<slug>-{reading-breakdown-by-user,reading-breakdown-marathon,scores-by-user}.json` (11 seasons × 3 files) | Anonymized with stable person IDs; no correction notes                                                         |
| Allowlist                                                                     |     1 | `data-analysis/allowlist.json`                                                                                                  | IDs only; no usernames                                                                                         |
| Title/category lexicon                                                        |     1 | `data-analysis/title_categories.json`                                                                                           | Title-to-category metadata only; no personal data                                                              |
| Internal analysis outputs: sources, sources-by-user, category wrapups, audits |    44 | `data-analysis/<slug>/`                                                                                                         | Anonymized locally, but **gitignored** because they contain correction/discrepancy commentary; keep off remote |
| Build curation inputs                                                         |    10 | `data-analysis/<slug>/curation.json`                                                                                            | Anonymized locally, but **gitignored** because they contain audit/correction notes; keep off remote            |

Person identifiers are stable `p_<16 hex>` IDs. Across the anonymized derived outputs there are **134 distinct person IDs**. There are **0** legacy structured `user` fields and **0** email addresses. The only URLs are the 11 public readathon thread URLs.

Usernames are retained only for the thirteen allowlisted IDs configured in `data-analysis/allowlist.json`. The allowlist contains IDs only; username↔ID mapping lists are not stored in tracked files. Use the local tooling (`python3 data-analysis/anonymize_outputs.py --id USERNAME`) when a mapping is needed locally.

All other people appear only by person ID. The audit scanned every username known from `data/users.json`, the raw readathon threads, and the curation inputs: **0 non-allowlisted username references remain** in derived outputs or curation files outside protected book-title strings.

## Raw source snapshots (not anonymized)

- 10 files in `data-analysis/raw/` are public Discourse thread dumps containing post authors, post bodies, and usernames.
- They are raw source evidence equivalent to reading the actual forum threads (the stated cross-reference exception) and are intentionally not rewritten by the anonymizer.
- `data-analysis/raw/` is listed in `.gitignore` so these snapshots stay local and are not committed/published with the anonymized dataset.
- They should remain internal/provenance data and should not be bundled into the app.

## Gitignored correction/discrepancy files

`.gitignore` excludes every file that contains notes about people's stats being miscalculated, transcribed, omitted, or otherwise inconsistent:

- `data-analysis/*/*-audit.json`
- `data-analysis/*/curation.json`
- `data-analysis/*/*-sources.json`
- `data-analysis/*/*-sources-by-user.json`
- `data-analysis/*/*-category-wrapup.json`

They remain local anonymized working data only and are not part of the public/committable dataset.

## Username ↔ person-ID mapping lists

Standalone mapping lists (e.g. `person-id-map.json` / `*username*map*`) are gitignored via `.gitignore` so they cannot be committed to remote. The only tracked username references are the allowlisted usernames embedded in the anonymized public data and the allowlist IDs in `allowlist.json`.

## Existing actual data (pending the later actual-data anonymization pass)

- `data/*.json` (including `data/all_stats.json`, `data/users.json`, etc.) still contains public usernames. This is the existing site data, not the newly produced analysis data, and is deliberately unchanged for now.

## Residual linkability

- Person IDs are pseudonymous and contain no username text, but they are stable across files and marathons by design, so records can be linked to each other.
- Reading times, page/character counts, source lists, and `evidence_posts` post numbers can be cross-referenced against the public forum threads or `data/all_stats.json` to identify an individual. That is the accepted exception.
- IDs are derived deterministically from normalized usernames; knowing a username allows computing its ID. IDs alone do not reveal a username, but this makes pseudonym matching trivial once a username is already known.

## Re-running

`python3 data-analysis/anonymize_outputs.py` rewrites all 87 derived/curation JSON files, validates that no non-allowlisted username remains outside protected title strings, and preserves usernames only for allowlisted IDs.
