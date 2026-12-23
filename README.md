# World Y-DNA Macro Atlas (A-PR2921) — 235,000 Years of Human Paternal History

**Live Interactive Atlas:** https://davrock.github.io/ydna-world-atlas/  
**1-Page Publication Poster:** [PNG (3200×2240)](./poster/YDNA-World-Atlas-2026-12.png) · [Vector PDF](./poster/YDNA-World-Atlas-2026-12.pdf) · [Print View](https://davrock.github.io/ydna-world-atlas/poster.html)

**Tier 1** of the open, **GDPR-clean** Y-DNA Atlas Suite (three tiers plus an Ireland companion):
- **Tier 1 · World Y-DNA Macro Atlas (`A-PR2921`):** https://davrock.github.io/ydna-world-atlas/
- **Tier 2 · Macro R1b Comparative Atlas (`R-M343`):** https://davrock.github.io/r1b-macro-atlas/
- **Tier 3 · Deep R-S1194 Subclade Atlas (Leaf-Level):** https://davrock.github.io/r-s1194-atlas/

Summarizes all **731,446 SNP-tested men** on FTDNA Discover (`v2026.11.29`) across a balanced global macro backbone (`R1b`, `R1a`, `I1`, `I2`, `J1`, `J2`, `E`, `G`, `N`, `O`, `Q`, `C`, `T`, `H`, `L`, `R2`, `D`, `B`, `A`) with zero living-person PII.

## The four atlases

They share one search box, clade card and link format, so a branch carries over when you switch.

- **World:** https://davrock.github.io/ydna-world-atlas/
- **R1b:** https://davrock.github.io/r1b-macro-atlas/
- **Ireland:** https://davrock.github.io/ireland-ydna-atlas/
- **R-S1194:** https://davrock.github.io/r-s1194-atlas/

Link to any branch with `?clade=R-M222`, or to a tab with `?tab=ancient&clade=R-U106`.

## Shared code

`src/suite.css`, `src/utils/{suite,atlasTools,editorialAtlas,lineage}.ts`, `scripts/{split_data,clade_pages_core}.ts` and `tests/{lineage,clade_pages}.test.ts` are the same in all four repos. Edit them in `ydna-world-atlas`, then run `scripts/sync_suite.sh` there (`--check` reports differences). Run the unit tests with `npm test`.

`npm run build` also writes a rich static atlas page for every subclade in the dataset (**1,772** branches under `dist/clade/`), an A–Z directory with quick filtering, and `dist/sitemap.xml`.

## Privacy, Attribution & Non-Affiliation

- **Zero member PII (EU GDPR-clean):** `public/data/ydna-world-atlas.json` contains **only** aggregate clade statistics and published ancient DNA records — zero kit IDs, zero living-person surnames, zero private emails. Verified automatically by `scripts/verify_atlas_data.py`.
- **Non-Affiliation & Attribution:** Independent, non-commercial community visualization — not affiliated with, sponsored by, or endorsed by FamilyTreeDNA / Gene by Gene, Ltd. All haplotree branch names, age estimates, and aggregate totals are credited to FamilyTreeDNA Discover; ancient DNA metadata originates from published academic studies.
- **Immediate Takedown Policy:** If FamilyTreeDNA / Gene by Gene, Ltd. requests removal or modification of any Discover-derived snapshot data, it will be honored immediately.

