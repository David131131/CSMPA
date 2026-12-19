# CSMPA website

Use Node 24. From `web/`, run `npm ci` and `npm run dev`. To preview the deployable files, run `npm run build` and `npm run preview`.

## Data

The app requests each file from `data/`. A 404 switches that file to its counterpart in `mock/` and the view displays a sample-data label. An empty real export is valid. Other errors surface on the page. Match times use the visitor's local timezone.

The build copies `data/`, `mock/` and `content/` into the static artifact. Add model notes at `content/methodology.md` and list new chart IDs in `data/eda/index.json`. The contract is in [the handoff](../docs/CODEX_HANDOFF.md).

## Tests and deployment

Run `npm run build`, `npx playwright install chromium` and `npm test`. Browser tests serve the artifact at `/CSMPA/` and exercise mock, live, mixed and failed exports.

Select **GitHub Actions** under the repository's **Settings → Pages → Build and deployment**. Merging website changes into `main` triggers the Pages workflow. Data updates take the same path.

## Major Pick’Em

The Stage 3 board uses a frozen pre-stage snapshot in `pickem/singapore-stage3.json`. The eight opening probabilities and team Elo values come from the linked CSMPA export. The first eight seeds follow the invited teams’ [Valve pre-event order](https://github.com/ValveSoftware/counter-strike_regional_standings/blob/main/live/2026/standings_global_2026_11_02.md). Each opener pairs seed 1–8 with its counterpart 9–16. Singapore Stage 3 uses BO3 throughout.

Vite computes the static board during the build. Later daily exports leave these pre-stage picks reproducible. The board targets expected correct slots and reports the five-hit rate on a separate set of simulated stages.

The interactive board starts with the recommendations. Click a slot or drag a team sticker to edit it. Moving an already placed team swaps the two slots. Drafts are saved in the visitor’s browser for this stage and data snapshot. Submit official picks in CS2.

Singapore 2026 sticker art comes from the Steam Community image CDN, matched to the event items in the [CSGO-API sticker catalog](https://github.com/ByMykel/CSGO-API/blob/main/public/api/en/stickers.json). The original ImageGen banner depicts Marina Bay at night with copper lighting, a red beam and open space to the left of the skyline. The compressed artwork ships with the site.

The Chinese edition uses a locally hosted [Noto Sans SC subset](https://github.com/google/fonts/tree/main/ofl/notosanssc) covering the current translations. Additional characters use system Chinese fonts. The [SIL Open Font License](public/licenses/OFL-NotoSansSC.txt) ships with the site.

## 2026 player forecast

The bilingual Top 20 feature lives at `/top20/` and `/zh/top20/`. It reads a frozen [forecast](top20/forecast.json) and can also be opened with `?view=top20` during development. The regular match exporter does not update this snapshot.

With the project Python requirements and the CSMPA SQLite database available, run from the **repository root**:

```sh
python web/top20/build.py data/csmpa.db --tune
```

This opens SQLite read-only and regenerates the JSON using the pinned configuration. The optional flag also reports a 90-configuration comparison. It does not change the chosen parameters. Inspect any diff before publishing. Keep the [event awards](top20/awards.json) in sync with each linked HLTV event page. Award counts are scoped to those sources. The player autographs use Singapore 2026 Gold stickers from the Steam CDN via the same catalogue as the Major page.

The displayed **CSMPA Form Index** is the mean of HLTV map scores weighted by rounds played. Each split uses that same definition. The model separately applies event weights and shrinkage, counts weighted awards and estimates a ranking. The Form Index is not a probability. Opponent rank comes from the match page. Stage filters use match descriptions and can miss non-standard bracket names. Map scores are retrospective, including formula revisions. The sample covers recorded core events through 13 December 2026 UTC.

The [2024 list](https://www.hltv.org/news/40608/top-20-players-of-2024-final-list) and [2025 list](https://www.hltv.org/news/43492/top-20-players-of-2025-final-list) provide ordinal labels. Each season is standardized separately. Players outside the published twenty are tied below them. Fit uses nonnegative pairwise logistic regression with L2 regularization. Candidates require at least 35 maps across four event IDs. Major preliminary stages count as separate IDs.

The grid compares five feature sets, two award transforms, three weights for comparisons to unlisted players and three penalties. We minimize total absolute rank displacement across the union of both lists, treating absence as rank 21. We train on 2024 to replay 2025 and reverse years for sensitivity. Both years were used for selection, so neither estimates independent future accuracy. The selected model adds performance against top-five opposition, uses linear weighted awards, scales comparisons to unlisted players by 0.08 and keeps L2 at 4. The final fit uses both years. Single-year ranks are sensitivity checks only.
