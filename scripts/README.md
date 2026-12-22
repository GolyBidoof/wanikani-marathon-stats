# Data tooling

Editable community and organizer copy lives in `data/site.json`:

- `latestMarathon` — season name and forum thread link shown at the top of the site and README.
- `organizationUrl` — link for the organizer crew in the README credits.
- `credits` — founder, how many instances they hosted, current organizers, previous organizers, and data curator. App copy and README credits are generated from these fields.

Run `npm run sync-data` after editing `data/site.json` to refresh the README intro/credits and latest thread links, plus the derived users and GIF lists. Add `--bump-date` to update the last-updated date.

## Add a new season

Import a forum results table (or delete a season / clear participant data in `data/all_stats.json` and run `npm run sync-data`):

```bash
npm run import-marathon -- --name "Spring 2027" --file results.md \
  --thread-url "https://community.wanikani.com/t/..." \
  --gif ~/Downloads/spring2027.gif
```

- `--thread-url` records the marathon thread in `data/marathon-threads.json` (used by individual cards) and updates the latest thread link in `data/site.json` and the README.
- `--gif` installs `public/spring2027.gif` and generates its card preview and accent color in `data/card-previews.json` and `public/card-previews/`.
- `--dry-run` previews parsed participants and files without writing anything.
- Both optional flags can be added later if the art or thread is not ready yet.

Add or replace a season GIF separately:

```bash
npm run add-marathon-gif -- --name "Spring 2027" --file ~/Downloads/spring2027.gif
```

Regenerate every card preview and accent color:

```bash
npm run generate-card-previews
```

## Update nicknames

Rename a participant across every marathon:

```bash
npm run rename-user -- --from "old_name" --to "New_Name"
```

Use `--dry-run` to preview the replacement count. The old alias is removed from `data/users.json` automatically, and `--bump-date` updates the last-updated date.

After editing results by hand, run `npm run sync-data`.
