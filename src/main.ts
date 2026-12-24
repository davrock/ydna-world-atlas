import type { AtlasData, LookupClade, MajorClade } from './types';
import { fmtYear, initLttModule } from './charts/ltt';
import { initPhyloExplorerModule } from './charts/phyloExplorer';
import { initGeoExplorerModule } from './charts/geoExplorer';
import { initMrcaCalculator } from './utils/mrcaCompare';
import { downloadCsv, downloadJson, exportSvgWithCitation, mountResearchExportBar } from './utils/researchExport';
import {
  enableHistory,
  mountCiteButton,
  readUrlState,
  syncUrlState,
  wireKeyboardShortcuts,
  wireShareButton,
} from './utils/atlasTools';
import { initThemeToggle } from './utils/editorialAtlas';
import { findNearestBurials, orientRootFirst, type UrlState } from './utils/lineage';
import { initCladeSearch, mountSuiteNav, setSuiteClade, type CladeCardModel, type CladeSearch } from './utils/suite';

function createTooltip() {
  const tip = document.getElementById('tooltip')!;
  function showTip(ev: MouseEvent, html: string) {
    tip.innerHTML = html;
    tip.hidden = false;
    const pad = 14;
    const rect = tip.getBoundingClientRect();
    let x = ev.clientX + pad;
    let y = ev.clientY + pad;
    if (x + rect.width > window.innerWidth - 10) x = ev.clientX - rect.width - pad;
    if (y + rect.height > window.innerHeight - 10) y = ev.clientY - rect.height - pad;
    tip.style.left = `${Math.max(8, x)}px`;
    tip.style.top = `${Math.max(8, y)}px`;
  }
  function showTipAtEl(el: HTMLElement, html: string) {
    tip.innerHTML = html;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const tr = tip.getBoundingClientRect();
    tip.style.left = `${Math.min(Math.max(8, r.left), window.innerWidth - tr.width - 10)}px`;
    tip.style.top = `${r.bottom + 8 + tr.height < window.innerHeight ? r.bottom + 8 : Math.max(8, r.top - tr.height - 8)}px`;
  }
  function hideTip() {
    tip.hidden = true;
  }
  return { showTip, showTipAtEl, hideTip };
}

function hydrateSummary(data: AtlasData) {
  const { meta } = data;
  const set = (id: string, text: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const knownPct = Math.round((meta.global_known_origin_testers / Math.max(1, meta.global_world_testers)) * 100);
  const mcMap = new Map(data.major_clades.map((c) => [c.clade, c]));
  const em2 = mcMap.get('E-M2');
  const r1b = mcMap.get('R-M343');
  const r1a = mcMap.get('R-M420');

  set('hdr-global-testers', meta.global_world_testers.toLocaleString());
  set('hdr-tree-ver', `v${meta.discover_tree_version}`);
  set('ov-total', meta.global_world_testers.toLocaleString());

  set('kpi-global', meta.global_world_testers.toLocaleString());
  set('kpi-global-sub', `${meta.global_known_origin_testers.toLocaleString()} (${knownPct}%) listed a country`);
  set('kpi-clades', String(meta.discover_clades_loaded));
  set('kpi-clades-sub', `${meta.discover_clades_expanded} world backbone nodes expanded`);
  set('kpi-bottleneck', em2?.bottleneck_yrs ? `${em2.bottleneck_yrs.toLocaleString()} yrs` : '22,557 yrs');
  set('kpi-bottleneck-sub', `E-M2 (${fmtYear(em2?.formed_mean ?? -25000)} → ${fmtYear(em2?.tmrca_mean ?? -2400)})`);
  set('kpi-ancient', meta.ancient_total.toLocaleString());
  set('kpi-ancient-sub', `${meta.ancient_geocoded.toLocaleString()} geocoded worldwide`);
  if (r1b && r1a) {
    set('kpi-top', `R1b (${r1b.share_of_world_pct.toFixed(0)}%)`);
    set('kpi-top-sub', `FTDNA kits · O leads living men globally`);
  }
  set('ftr-ver', `v${meta.discover_tree_version}`);
  set('ftr-date', meta.generated_at_utc.slice(0, 10));
}

function hydrateKpiTips(showTip: (ev: MouseEvent, html: string) => void, showTipAtEl: (el: HTMLElement, html: string) => void, hideTip: () => void) {
  document.querySelectorAll<HTMLElement>('.kpi-card.has-tip').forEach((card) => {
    const text = card.dataset.tip;
    if (!text) return;
    card.addEventListener('mousemove', (ev) => showTip(ev, text));
    card.addEventListener('mouseleave', hideTip);
    card.addEventListener('focus', () => showTipAtEl(card, text));
    card.addEventListener('blur', hideTip);
  });
}

function createLookup(
  data: AtlasData,
  burialsReady: () => boolean,
  actions: {
    jumpPhyloClade: (cladeKey: string) => void;
    jumpGeoClade: (cladeKey: string) => void;
    jumpAncientClade: (bucketKey: string | null, sampleCode?: string) => void;
    jumpAncientSample: (sampleCode: string) => void;
    jumpGeoCountry: (topClade: string) => void;
    jumpCompare: (cladeKey: string) => void;
  },
): CladeSearch {
  const major = new Map<string, MajorClade>(data.major_clades.map((c) => [c.clade, c]));
  const paths = new Map(data.lookup.clades.map((c) => [c.clade, orientRootFirst(c.ancestors, c.clade)]));

  const countryStats = new Map<string, { topClade: string; topPrev: number; testers: number }>();
  for (const mc of data.major_clades) {
    for (const r of mc.countries) {
      if (r.count <= 0) continue;
      const prev = r.prevalence_pct ?? 0;
      const cur = countryStats.get(r.country);
      if (!cur) {
        countryStats.set(r.country, { topClade: mc.clade, topPrev: prev, testers: r.ftdna_denominator ?? r.count });
      } else {
        if (prev > cur.topPrev) {
          cur.topPrev = prev;
          cur.topClade = mc.clade;
        }
        if (r.ftdna_denominator && r.ftdna_denominator > cur.testers) cur.testers = r.ftdna_denominator;
      }
    }
  }
  const searchCountries = [...countryStats.entries()].map(([country, s]) => ({
    country,
    topClade: s.topClade,
    testers: s.testers,
  }));

  function featuredFor(path: string[]): MajorClade {
    for (let i = path.length - 1; i >= 0; i--) {
      const f = major.get(path[i]);
      if (f) return f;
    }
    return major.get('A-PR2921')!;
  }

  function model(c: LookupClade): CladeCardModel {
    const path = orientRootFirst(c.ancestors, c.clade);
    const featured = featuredFor(path);
    const nearest = burialsReady()
      ? findNearestBurials(path, [...data.ancient.geocoded, ...data.ancient.pending_coords], (k) => paths.get(k))
      : undefined;
    const rows = [...featured.countries]
      .filter((r) => r.count > 0 && r.prevalence_pct !== null)
      .sort((a, b) => (b.prevalence_pct ?? 0) - (a.prevalence_pct ?? 0))
      .slice(0, 5)
      .map((r) => ({ country: r.country, pct: r.prevalence_pct ?? 0, count: r.count }));
    return {
      clade: c.clade,
      title: c.clade === featured.clade && featured.label !== c.clade ? `${featured.label} (${c.clade})` : c.clade,
      region: c.clade === featured.clade ? featured.region_tag : `Within ${featured.label}`,
      formed: c.formed_mean,
      tmrca: c.tmrca_mean,
      testers: c.testers,
      testersLabel: 'Men tested (FTDNA)',
      extraStat: { value: `${((c.testers / data.meta.global_world_testers) * 100).toFixed(2)}%`, label: 'Share of FTDNA testers' },
      path,
      nearest,
      countries: { of: featured.clade, rows },
      actions: [
        { label: 'Show on the family tree', run: () => actions.jumpPhyloClade(c.clade) },
        { label: `Compare countries (${featured.clade})`, run: () => actions.jumpGeoClade(featured.clade) },
        { label: 'Show burials on the map', run: () => actions.jumpAncientClade(c.major_clade, nearest?.samples[0]?.code) },
      ],
    };
  }

  return initCladeSearch({
    current: 'world',
    clades: data.lookup.clades,
    testersOf: (c) => c.testers,
    model,
    scope: 'It covers the larger branches worldwide; smaller ones are grouped under their parent.',
    examples: ['R-M343', 'R-M420', 'I-M253', 'J-M172'],
    surprise: ['R-M222', 'R-L21', 'I-M253', 'I-M223', 'E-V13', 'G-M201', 'J-M172', 'Q-M3', 'N-M231', 'O-M175', 'R-Z93', 'T-M184', 'H-L901', 'R-U152'],
    getBurials: () => [...data.ancient.geocoded, ...data.ancient.pending_coords],
    getCountries: () => searchCountries,
    onSelectBurial: (code) => actions.jumpAncientSample(code),
    onSelectCountry: (g) => actions.jumpGeoCountry(g.topClade || 'R-M343'),
    onCompare: (clade) => actions.jumpCompare(clade),
  });
}

function hydrateOverview(data: AtlasData, jumpGeoClade: (k: string) => void, activateTab: (idx: number) => void) {
  const mcMap = new Map(data.major_clades.map((c) => [c.clade, c]));
  const total = data.meta.global_world_testers;
  const barEl = document.getElementById('overview-root-bar');
  const segDefs = [
    { key: 'R-M343', label: 'R1b', color: '#2563EB' },
    { key: 'I-M253', label: 'I1', color: '#0284C7' },
    { key: 'R-M420', label: 'R1a', color: '#7C3AED' },
    { key: 'E-M96', label: 'E', color: '#DC2626' },
    { key: 'I-P215', label: 'I2', color: '#0D9488' },
    { key: 'J-M172', label: 'J2', color: '#D97706' },
    { key: 'J-M267', label: 'J1', color: '#EA580C' },
  ];
  if (barEl) {
    let acc = 0;
    const segs = segDefs
      .map((s) => {
        const n = mcMap.get(s.key)?.global_testers || 0;
        acc += n;
        const pct = (n / Math.max(1, total)) * 100;
        return `<button type="button" class="root-seg" data-clade="${s.key}" style="width:${pct.toFixed(2)}%;background:${s.color};" title="${s.label}: ${n.toLocaleString()} kits (${pct.toFixed(1)}%)"><span>${pct >= 5 ? s.label : ''}</span><span>${pct >= 9 ? `${pct.toFixed(0)}%` : ''}</span></button>`;
      })
      .join('');
    const otherPct = (Math.max(0, total - acc) / Math.max(1, total)) * 100;
    barEl.innerHTML = segs + `<button type="button" class="root-seg" data-clade="G-M201" style="width:${otherPct.toFixed(2)}%;background:#475569;" title="G, N, O, Q, C, T, H, L, D, B, A (${otherPct.toFixed(1)}%)"><span>G/N/O/Q+</span><span>${otherPct.toFixed(0)}%</span></button>`;
    barEl.querySelectorAll<HTMLButtonElement>('[data-clade]').forEach((b) => b.addEventListener('click', () => jumpGeoClade(b.dataset.clade!)));
  }

  const gridEl = document.getElementById('overview-branches');
  if (gridEl) {
    const cards = ['R-M343', 'R-M420', 'I-M253', 'I-P215', 'J-M172', 'J-M267', 'E-M96', 'G-M201', 'N-M231', 'O-M175'];
    gridEl.innerHTML = cards
      .map((k) => mcMap.get(k))
      .filter((c): c is MajorClade => Boolean(c))
      .map((c) => {
        const pct = (c.global_testers / Math.max(1, total)) * 100;
        return `
          <button type="button" class="branch-mini-card" data-clade="${c.clade}">
            <div class="branch-mini-top">
              <span><span class="legend-dot" style="background:${c.color};margin-right:0.3rem;"></span>${c.label.split(' ')[0]}</span>
              <span>${pct.toFixed(1)}%</span>
            </div>
            <div class="branch-mini-nums">${c.global_testers.toLocaleString()} kits &middot; ${fmtYear(c.tmrca_mean)}</div>
            <div class="branch-mini-bar"><div class="branch-mini-fill" style="width:${Math.min(100, Math.max(4, pct * 2.2)).toFixed(1)}%;background:${c.color};"></div></div>
          </button>`;
      })
      .join('');
    gridEl.querySelectorAll<HTMLButtonElement>('[data-clade]').forEach((b) => b.addEventListener('click', () => jumpGeoClade(b.dataset.clade!)));
  }

  document.querySelectorAll<HTMLButtonElement>('[data-jump-tab]').forEach((b) => b.addEventListener('click', () => activateTab(Number(b.dataset.jumpTab))));
}

function setupTabs(onTabActivate: (panelId: string) => void) {
  const tabs = Array.from(document.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));
  function activate(idx: number) {
    tabs.forEach((tab, i) => {
      const sel = i === idx;
      tab.setAttribute('aria-selected', String(sel));
      tab.tabIndex = sel ? 0 : -1;
      const p = panels.find((el) => el.id === tab.dataset.panel);
      if (p) p.hidden = !sel;
    });
    onTabActivate(tabs[idx].dataset.panel!);
  }
  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activate(idx));
    tab.addEventListener('keydown', (e) => {
      let next = idx;
      if (e.key === 'ArrowRight') next = (idx + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (idx - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      else return;
      e.preventDefault();
      tabs[next].focus();
      activate(next);
    });
  });
  return { activate };
}

type AncientModule = Awaited<ReturnType<typeof import('./charts/ancientMap').initAncientMapModule>>;

async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return (await res.json()) as T;
}

async function boot() {
  initThemeToggle();
  mountSuiteNav('world');
  // The first chart needs only the core file. Thousands of burials load in parallel; the map chunk loads only when opened.
  const restPromise = fetchJson<Pick<AtlasData, 'ancient'>>('./data/ydna-world-atlas.rest.json');
  restPromise.catch(() => {});
  const core = await fetchJson<Omit<AtlasData, 'ancient'>>('./data/ydna-world-atlas.core.json');
  const data: AtlasData = { ...core, ancient: { geocoded: [], pending_coords: [], buckets: [] } };

  const { showTip, showTipAtEl, hideTip } = createTooltip();
  hydrateSummary(data);
  hydrateKpiTips(showTip, showTipAtEl, hideTip);

  const glossaryPanel = document.getElementById('glossary-panel');
  document.getElementById('glossary-toggle-btn')?.addEventListener('click', () => {
    if (glossaryPanel) glossaryPanel.hidden = !glossaryPanel.hidden;
  });
  document.getElementById('glossary-close-btn')?.addEventListener('click', () => {
    if (glossaryPanel) glossaryPanel.hidden = true;
  });

  let restDone = false;
  const ltt = initLttModule(data, showTip, hideTip, (cutoffYear, bucketKey) => {
    activeClade = bucketKey;
    tabs.activate(2);
    void loadAncientMap().then((m) => m?.jumpToEra(cutoffYear, bucketKey));
    scrollToPanel('panel-ancient');
  });
  const jumpCompare = (clade: string) => {
    tabs.activate(tabNames.indexOf('compare'));
    mrcaCtrl?.setPair(clade, '', true);
    scrollToPanel('panel-compare');
  };
  const phylo = initPhyloExplorerModule(data, showTip, hideTip, jumpCompare);
  const geo = initGeoExplorerModule(data, showTip, hideTip, jumpCompare);

  const phyloByClade = new Map(data.phylogeny.nodes.map((n) => [n.clade, n]));
  const majorByClade = new Map(data.major_clades.map((c) => [c.clade, c]));
  const featuredForPath = (path: string[]): MajorClade => {
    for (let i = path.length - 1; i >= 0; i--) {
      const f = majorByClade.get(path[i]);
      if (f) return f;
    }
    return majorByClade.get('A-PR2921')!;
  };

  const tabNames = ['ltt', 'phylo', 'ancient', 'geo', 'compare'];
  let activeTabName = 'ltt';
  let activeClade: string | null = null;
  let activeSample: string | null = null;

  const scrollToPanel = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const lookupPaths = new Map(data.lookup.clades.map((c) => [c.clade, orientRootFirst(c.ancestors, c.clade)]));
  const pathOf = (clade: string | null) => (clade ? (lookupPaths.get(clade) ?? []) : []);

  let mrcaCtrl: ReturnType<typeof initMrcaCalculator> | null = null;
  const tabs = setupTabs((panelId) => {
    activeTabName = panelId.replace('panel-', '');
    if (activeTabName !== 'ancient') activeSample = null;
    if (activeTabName === 'compare' && mrcaCtrl) {
      const pair = mrcaCtrl.getPair();
      syncUrlState('compare', null, pair);
    } else if (activeTabName === 'ancient' && activeSample) {
      syncUrlState('ancient', activeClade, { sample: activeSample });
    } else {
      syncUrlState(activeTabName, activeClade);
    }
    setSuiteClade(activeClade, pathOf(activeClade));
    if (panelId === 'panel-ltt') ltt.rerender();
    else if (panelId === 'panel-phylo') phylo.rerender();
    else if (panelId === 'panel-geo') geo.rerender();
    else if (panelId === 'panel-ancient') void loadAncientMap();
  });

  const showClade = (tab: string, clade: string | null, sampleCode?: string) => {
    if (tab === 'phylo' && clade) phylo.zoomToClade(clade);
    else if (tab === 'geo' && clade) geo.selectClade(clade);
    else if (tab === 'ancient') {
      void loadAncientMap().then((m) => {
        if (sampleCode) m?.focusSample(sampleCode);
        else m?.filterByBucket(clade);
      });
    }
  };
  const jump = (tab: string, clade: string | null, sampleCode?: string) => {
    activeClade = clade;
    activeSample = tab === 'ancient' && sampleCode ? sampleCode : null;
    tabs.activate(tabNames.indexOf(tab));
    showClade(tab, clade, sampleCode);
    scrollToPanel(`panel-${tab}`);
  };

  mrcaCtrl = initMrcaCalculator({
    atlasId: 'world',
    rootClade: 'A-PR2921',
    testersLabel: 'Men tested (FTDNA)',
    defaultA: 'R-M343',
    defaultB: 'R-M420',
    refYear: Number(data.meta.generated_at_utc.slice(0, 4)) || 2026,
    presets: [
      { a: 'R-M343', b: 'R-M420', label: 'R1b vs R1a' },
      { a: 'S116', b: 'M529', label: 'S116 + M529 (P312 vs L21)' },
      { a: 'I-M253', b: 'I-P215', label: 'I1 vs I2' },
      { a: 'G-M201', b: 'R-M343', label: 'G vs R1b' },
      { a: 'J-M267', b: 'J-M172', label: 'J1 vs J2' },
      { a: 'N-M231', b: 'R-M420', label: 'N vs R1a' },
      { a: 'O-M175', b: 'Q-M242', label: 'O vs Q' },
    ],
    getClades: () =>
      data.lookup.clades.map((c) => {
        const pn = phyloByClade.get(c.clade);
        const mc = majorByClade.get(c.clade);
        return {
          clade: c.clade,
          label: mc && mc.label !== c.clade ? mc.label : undefined,
          testers: c.testers,
          tmrcaMean: c.tmrca_mean,
          formedMean: c.formed_mean,
          color: pn?.color || mc?.color,
          ancestors: c.ancestors,
          discoverUrl: pn?.discover_url,
        };
      }),
    getBurials: () => [...data.ancient.geocoded, ...data.ancient.pending_coords],
    getCountriesForPath: (path, clade) => {
      const f = featuredForPath(path);
      return {
        ofClade: f.clade,
        isInherited: f.clade !== clade,
        rows: f.countries.map((r) => ({
          country: r.country,
          count: r.count,
          prevalencePct: r.prevalence_pct,
          isDiaspora: r.is_diaspora,
        })),
      };
    },
    onOpenClade: (clade) => jump('phylo', clade),
    onOpenBurial: (code) => jump('ancient', null, code),
  });

  const restReady: Promise<boolean> = restPromise
    .then((rest) => {
      data.ancient = rest.ancient;
      restDone = true;
      ltt.refreshAncient();
      if (activeTabName === 'phylo') phylo.rerender();
      search.refresh();
      mrcaCtrl?.refresh();
      return true;
    })
    .catch((err) => {
      console.error(err);
      return false;
    });

  let ancientMapPromise: Promise<AncientModule | null> | null = null;
  function loadAncientMap(): Promise<AncientModule | null> {
    if (ancientMapPromise) return ancientMapPromise;
    ancientMapPromise = Promise.all([restReady, import('./charts/ancientMap'), import('./utils/ancientInsights')])
      .then(async ([ok, mod, insMod]) => {
        if (!ok) throw new Error('The ancient burials could not be loaded.');
        const m = await mod.initAncientMapModule(data, showTip, hideTip, (sampleCode) => {
          activeSample = sampleCode;
          if (activeTabName === 'ancient') syncUrlState('ancient', activeClade, { sample: sampleCode });
        });
        const allSamples = [...data.ancient.geocoded, ...data.ancient.pending_coords].map((s) => ({
          code: s.code,
          name: s.name,
          haplogroup: s.haplogroup,
          groupKey: s.major_clade,
          groupLabel: s.major_clade_label,
          color: s.color,
          year_mean: s.year_mean,
          country: s.country,
          site: s.site,
          culture: s.culture,
          mtdna: s.mtdna,
          lat: s.lat,
          lon: s.lon,
          ancestors: s.ancestors,
        }));
        insMod.mountAncientInsights({
          atlasId: 'ydna-world',
          samples: allSamples,
          availableClades: new Set(data.lookup.clades.map((c) => c.clade)),
          sliderId: 'anc-slider',
          onFocusSample: (code) => m.focusSample(code),
          onComparePair: (a, b) => {
            tabs.activate(tabNames.indexOf('compare'));
            mrcaCtrl?.setPair(a, b, true);
            scrollToPanel('panel-compare');
          },
          onCompareSingle: (a) => {
            tabs.activate(tabNames.indexOf('compare'));
            mrcaCtrl?.setPair(a, '', true);
            scrollToPanel('panel-compare');
          },
        });
        document.body.dataset.ancientReady = 'true';
        return m;
      })
      .catch((err) => {
        console.error(err);
        ancientMapPromise = null;
        const stage = document.getElementById('anc-map');
        if (stage) stage.textContent = 'The ancient burials could not be loaded. Please reload the page to try again.';
        return null;
      });
    return ancientMapPromise;
  }

  hydrateOverview(data, (k) => jump('geo', k), tabs.activate);
  const search = createLookup(data, () => restDone, {
    jumpPhyloClade: (k) => jump('phylo', k),
    jumpGeoClade: (k) => jump('geo', k),
    jumpAncientClade: (b, s) => jump('ancient', b, s),
    jumpAncientSample: (code) => jump('ancient', null, code),
    jumpGeoCountry: (topClade) => jump('geo', topClade),
    jumpCompare: (clade) => {
      tabs.activate(tabNames.indexOf('compare'));
      mrcaCtrl?.setPair(clade, '', true);
      scrollToPanel('panel-compare');
    },
  });

  mountCiteButton(
    `World Y-DNA Macro Atlas (A-PR2921). Aggregate visualization of FTDNA Discover v${data.meta.discover_tree_version} (snapshot ${data.meta.generated_at_utc.slice(0, 10)}) and published ancient Y-DNA genomes. https://davrock.github.io/ydna-world-atlas/`,
  );

  const snapDay = data.meta.generated_at_utc.slice(0, 10);
  const expCaption = `World Y-DNA Atlas · FTDNA Discover v${data.meta.discover_tree_version} (${snapDay}) · https://davrock.github.io/ydna-world-atlas/ · Zero PII`;
  const provMeta = (scope: string) => ({
    atlas: 'ydna-world-atlas',
    discoverVersion: data.meta.discover_tree_version,
    snapshotDate: snapDay,
    url: 'https://davrock.github.io/ydna-world-atlas/',
    scope,
  });
  mountResearchExportBar(document.getElementById('ltt-chart'), 'export-bar-ltt', [
    { label: 'Download SVG', run: () => exportSvgWithCitation(document.querySelector('#ltt-chart svg'), 'world-ltt-timeline', 'svg', expCaption) },
    { label: 'Download PNG', run: () => exportSvgWithCitation(document.querySelector('#ltt-chart svg'), 'world-ltt-timeline', 'png', expCaption) },
    {
      label: 'Export LTT CSV',
      run: () => {
        const seriesList = Object.values(data.ltt.series);
        const rows = data.ltt.bins.flatMap((yr, i) =>
          seriesList.map((s) => [yr, s.key, s.label, s.raw_per_century[i] ?? 0, s.ci_smoothed_per_century[i] ?? 0, s.cumulative_clades[i] ?? 0]),
        );
        downloadCsv('world-ltt-series.csv', ['year', 'series_key', 'label', 'raw_splits', 'smoothed_68ci', 'cumulative_clades'], rows, 'Exported world-ltt-series.csv');
      },
    },
  ]);
  mountResearchExportBar(document.getElementById('phylo-sunburst'), 'export-bar-phylo', [
    { label: 'Download SVG', run: () => exportSvgWithCitation(document.querySelector('#phylo-sunburst svg'), 'world-phylogeny-sunburst', 'svg', expCaption) },
    { label: 'Download PNG', run: () => exportSvgWithCitation(document.querySelector('#phylo-sunburst svg'), 'world-phylogeny-sunburst', 'png', expCaption) },
    {
      label: 'Export Clades CSV',
      run: () => {
        const rows = data.phylogeny.nodes.map((n) => [n.clade, n.parent ?? '', n.major_clade, n.depth, n.testers, n.formed_mean ?? '', n.tmrca_mean ?? '', n.bottleneck_yrs ?? '', n.variants_count, n.child_count]);
        downloadCsv('world-clades-aggregate.csv', ['clade', 'parent', 'major_clade', 'depth', 'testers', 'formed_mean', 'tmrca_mean', 'bottleneck_yrs', 'variants_count', 'child_count'], rows, 'Exported world-clades-aggregate.csv');
      },
    },
  ]);
  mountResearchExportBar(document.getElementById('anc-map'), 'export-bar-ancient', [
    { label: 'Map SVG', run: () => exportSvgWithCitation(document.querySelector('#anc-map svg'), 'world-ancient-dna-map', 'svg', expCaption) },
    { label: 'Map PNG', run: () => exportSvgWithCitation(document.querySelector('#anc-map svg'), 'world-ancient-dna-map', 'png', expCaption) },
    {
      label: 'Export Ancient DNA CSV',
      run: () => {
        const all = [...data.ancient.geocoded, ...data.ancient.pending_coords];
        const rows = all.map((a) => [a.code, a.name, a.haplogroup, a.major_clade, a.year_mean ?? '', a.country ?? '', a.site ?? '', a.culture ?? '', a.lat ?? '', a.lon ?? '', a.mtdna ?? '', a.date_method ?? '', a.c14_date ?? '', a.cov ?? '', a.doi ?? '']);
        downloadCsv('world-ancient-dna.csv', ['code', 'name', 'haplogroup', 'major_clade', 'year_mean', 'country', 'site', 'culture', 'lat', 'lon', 'mtdna', 'date_method', 'c14_date', 'cov', 'doi'], rows, 'Exported world-ancient-dna.csv');
      },
    },
  ]);
  mountResearchExportBar(document.getElementById('world-heatmap-wrap'), 'export-bar-geo', [
    {
      label: 'Export Heatmap CSV',
      run: () => {
        const rows = data.heatmap.cells.map((c) => [c.country, c.clade, c.count, c.denominator ?? '', c.prevalence_pct ?? '', c.est_living_men ?? '']);
        downloadCsv('world-heatmap.csv', ['country', 'clade', 'count', 'denominator', 'prevalence_pct', 'est_living_men'], rows, 'Exported world-heatmap.csv');
      },
    },
    {
      label: 'Export Major Clades JSON',
      run: () => downloadJson('world-major-clades.json', provMeta('Aggregate global major haplogroups & country prevalence'), data.major_clades, 'Exported world-major-clades.json'),
    },
  ]);
  wireShareButton('share-view-btn');
  wireKeyboardShortcuts();

  const applyUrl = (st: UrlState) => {
    const effectiveTab = st.tab || (st.a || st.b ? 'compare' : st.sample ? 'ancient' : null);
    const tabIdx = effectiveTab ? tabNames.indexOf(effectiveTab) : -1;
    if (tabIdx < 0 && st.clade) {
      // A link to a clade with no tab opens its card.
      search.open(st.clade, st.via);
      syncUrlState(null, st.clade);
      return;
    }
    search.close();
    if (effectiveTab === 'compare' && (st.a || st.b) && mrcaCtrl) {
      const cur = mrcaCtrl.getPair();
      mrcaCtrl.setPair(st.a || cur.a, st.b ?? '', false);
    }
    activeClade = st.clade;
    activeSample = effectiveTab === 'ancient' ? (st.sample ?? null) : null;
    tabs.activate(Math.max(0, tabIdx));
    if (tabIdx >= 0 && (st.clade || st.sample)) showClade(effectiveTab!, st.clade, st.sample ?? undefined);
  };
  const initialUrl = readUrlState();
  if (initialUrl.tab || initialUrl.clade || initialUrl.a || initialUrl.b || initialUrl.sample) applyUrl(initialUrl);
  enableHistory(applyUrl);

  let resizeTimer: number | null = null;
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    // Phones fire resize when the address bar hides; only a width change needs a redraw.
    if (window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      ltt.rerender();
      phylo.rerender();
      geo.rerender();
    }, 180);
  });

  document.body.dataset.atlasReady = 'true';
}

boot().catch((err) => {
  console.error(err);
  const main = document.querySelector('main');
  if (main) {
    const card = document.createElement('div');
    card.className = 'card';
    const heading = document.createElement('h2');
    heading.textContent = 'Unable to load World Y-DNA Atlas';
    const message = document.createElement('p');
    message.className = 'muted';
    message.textContent = String(err);
    card.append(heading, message);
    main.replaceChildren(card);
  }
});
