/**
 * Generates static HTML pages (dist/clade/<CLADE>/index.html), shared CSS, A–Z directory,
 * and dist/sitemap.xml for every subclade in ydna-world-atlas.
 */
import { readFileSync } from 'node:fs';
import type { AtlasData, MajorClade, PhyloNode } from '../src/types.ts';
import {
  buildFullPaths,
  cladeNickname,
  generateAtlasCladePages,
  type AtlasPageConfig,
  type CladeCountryRow,
  type CladePageModel,
} from './clade_pages_core.ts';

const SITE = 'https://davrock.github.io/ydna-world-atlas';
const data = JSON.parse(readFileSync('public/data/ydna-world-atlas.json', 'utf8')) as AtlasData;
const day = data.meta.generated_at_utc.slice(0, 10);

const config: AtlasPageConfig = {
  atlasId: 'world',
  siteUrl: SITE,
  atlasTitle: 'World Y-DNA Macro Atlas',
  atlasShort: 'World',
  rootClade: 'A-PR2921',
  discoverVersion: data.meta.discover_tree_version,
  generatedDate: day,
  totalTesters: data.meta.global_world_testers,
  totalTestersLabel: 'FTDNA testers worldwide',
  primaryMetricLabel: 'Men tested',
  groupBy: 'prefix',
  includePosterInSitemap: true,
  footerHtml:
    `Snapshot of FTDNA Discover v${data.meta.discover_tree_version} (${day}) with published academic ancient DNA records. ` +
    `Aggregate counts only — zero kit IDs, zero surnames, zero personal records (EU GDPR-clean). ` +
    `Independent project, not affiliated with FamilyTreeDNA / Gene by Gene, Ltd.`,
};

const phyloByClade = new Map<string, PhyloNode>(data.phylogeny.nodes.map((n) => [n.clade, n]));
const majorByClade = new Map<string, MajorClade>(data.major_clades.map((m) => [m.clade, m]));
const starburstSet = new Set(data.phylogeny.starbursts.map((n) => n.clade));
const bottleneckSet = new Set(data.phylogeny.bottlenecks.map((n) => n.clade));
const fullPaths = buildFullPaths(data.lookup.clades, 'A-PR2921');

function featuredFor(path: string[]): MajorClade {
  for (let i = path.length - 1; i >= 0; i--) {
    const f = majorByClade.get(path[i]);
    if (f) return f;
  }
  return majorByClade.get('A-PR2921')!;
}

const total = Math.max(1, data.meta.global_world_testers);
const models: CladePageModel[] = data.lookup.clades.map((c) => {
  const path = fullPaths.get(c.clade) ?? [c.clade];
  const node = phyloByClade.get(c.clade);
  const exactMajor = majorByClade.get(c.clade);
  const featured = featuredFor(path);
  const pct = (100 * c.testers) / total;
  const countries: CladeCountryRow[] = featured.countries.map((r) => ({
    country: r.country,
    count: r.count,
    prevalencePct: r.prevalence_pct,
    ciLow: r.prevalence_ci95_low,
    ciHigh: r.prevalence_ci95_high,
    shareOfKnownPct: r.share_of_known_pct,
    estLivingMen: r.est_living_men,
    isDiaspora: r.is_diaspora,
  }));

  return {
    clade: c.clade,
    parent: c.parent ?? node?.parent ?? null,
    title: exactMajor && exactMajor.label !== c.clade ? `${exactMajor.label} (${c.clade})` : c.clade,
    subtitle: exactMajor ? exactMajor.region_tag : `Within ${featured.label}`,
    groupLabel: featured.label || c.major_clade,
    groupColor: node?.color || featured.color || '#1d4ed8',
    majorClade: featured.clade,
    majorCladeLabel: cladeNickname(featured.label) || featured.label,
    isMajorClade: Boolean(exactMajor),
    isStarburst: starburstSet.has(c.clade),
    isBottleneck: bottleneckSet.has(c.clade),
    testers: c.testers,
    testersLabel: 'Men tested (FTDNA)',
    shareStat: {
      value: `${pct >= 1 ? pct.toFixed(1) : pct >= 0.01 ? pct.toFixed(2) : '<0.01'}%`,
      label: 'Share of global testers',
    },
    formedMean: c.formed_mean ?? node?.formed_mean ?? null,
    tmrcaMean: c.tmrca_mean ?? node?.tmrca_mean ?? null,
    bottleneckYrs: node?.bottleneck_yrs ?? null,
    variantsCount: node?.variants_count ?? null,
    childCount: node?.child_count ?? 0,
    depth: node?.depth,
    ancestors: path,
    countries: {
      ofClade: featured.clade,
      isInherited: !exactMajor,
      rows: countries,
    },
    deepAtlasUrl: exactMajor?.deep_atlas_url ?? null,
    discoverUrl: node?.discover_url || `https://discover.familytreedna.com/y-dna/${encodeURIComponent(c.clade)}/story`,
  };
});

generateAtlasCladePages({
  config,
  models,
  ancientSamples: [...data.ancient.geocoded, ...data.ancient.pending_coords],
  fullPaths,
});
