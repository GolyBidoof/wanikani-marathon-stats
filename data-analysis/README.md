# Readathon data pipeline

The marathon folders contain derived JSON outputs (`*-sources.json`, `*-sources-by-user.json`, `*-scores-by-user.json`, `*-category-wrapup.json`, `*-audit.json`, `*-reading-breakdown-by-user.json`, `*-reading-breakdown-marathon.json`) used by the reading-breakdown views, plus the anonymized `curation.json` build inputs.

## Adding the next marathon

1. Add the season to `data/marathon-threads.json` and its results to `data/all_stats.json`. Update `data/site.json` `latestMarathon` when the new event becomes the current release.
2. Add the season name → folder slug (and event name, if needed) in `data-analysis/marathon_config.py`. All pipeline scripts read this shared registry.
3. Fetch the raw thread snapshot with `python3 data-analysis/fetch_threads.py`. Snapshots stay under gitignored `data-analysis/raw/`.
4. Create `data-analysis/<slug>/curation.json` (start with `python3 data-analysis/auto_curate.py "<Season>"`, then review it).
5. Build the derived outputs with `python3 data-analysis/build_outputs.py "<Season>"`.
6. Anonymize the outputs with `python3 data-analysis/anonymize_outputs.py`.
7. The app discovers `*-reading-breakdown-by-user.json` and `*-reading-breakdown-marathon.json` automatically from their `metadata.season`; no TypeScript season list needs editing. Add the marathon GIF/card preview with the existing card scripts if it needs artwork.
8. Run `npm run ci` before release.

## Anonymization

Generated output JSON files and `curation.json` inputs are anonymized with stable person IDs (`p_<16 hex>`). Only person IDs in `allowlist.json` keep username references; all other people appear only by ID. Free-text notes are scrubbed of non-allowlisted usernames too.

```bash
# print a person ID for a username (for adding to allowlist.json)
python3 data-analysis/anonymize_outputs.py --id Username

# rebuild derived outputs from source inputs first, then run the anonymizer
python3 data-analysis/anonymize_outputs.py
```

Raw forum snapshots (`raw/`), internal analysis notes containing correction/discrepancy commentary (`*-audit.json`, `curation.json`, `*-sources.json`, `*-sources-by-user.json`, `*-category-wrapup.json`), and any username↔person-ID mapping lists are gitignored and stay local-only. Raw snapshots are intentionally not rewritten by the anonymizer; the other ignored files are anonymized locally but must not be published. `title_categories.json` is a title/category lexicon with no personal data.

## Release checklist

- Run the anonymizer and confirm its validation passes.
- Confirm none of the gitignored raw snapshots, audit/correction notes, curation files, source mappings, category wrapups, or ID mapping lists are staged.
- Run `npm run ci` (format check, lint, typecheck, tests, production build).
- Never commit unless you intend to publish the anonymized outputs.
