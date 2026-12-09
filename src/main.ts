import type { AncientSample, AtlasData, LookupClade, MajorClade } from './types';
import { fmtYear, initLttModule } from './charts/ltt';
import { initPhyloExplorerModule } from './charts/phyloExplorer';
import { initAncientMapModule } from './charts/ancientMap';
import { initGeoExplorerModule } from './charts/geoExplorer';
import { initCladeCompareModule } from './charts/cladeCompare';
import {
  mountCiteButton,
  mountCsvExportButton,
  mountSvgExportButton,
  readUrlState,
  syncUrlState,
  wireKeyboardShortcuts,
  wireShareButton,
} from './utils/atlasTools';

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

function toRootFirst(ancestors: string[]): string[] {
  if (ancestors.length > 1 && ancestors[ancestors.length - 1] === 'A-PR2921') return [...ancestors].reverse();
  return [...ancestors];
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

function findNearestAncient(ancestors: string[], data: AtlasData): { sharedSnp: string; samples: AncientSample[] } {
  const allAnc = [...data.ancient.geocoded, ...data.ancient.pending_coords];
  const ancSet = new Set(ancestors);
  let bestDepth = -1;
  let bestSnp = 'A-PR2921';
  const scored: { sample: AncientSample; depth: number }[] = [];
  for (const s of allAnc) {
    const chain = toRootFirst(s.ancestors);
    let dIdx = -1;
    let dSnp = 'A-PR2921';
    for (let i = 0; i < chain.length; i++) {
      if (ancSet.has(chain[i])) {
        dIdx = i;
        dSnp = chain[i];
      }
    }
    if (dIdx >= 0) {
      scored.push({ sample: s, depth: dIdx });
      if (dIdx > bestDepth) {
        bestDepth = dIdx;
        bestSnp = dSnp;
      }
    }
  }
  return {
    sharedSnp: bestSnp,
    samples: scored.filter((x) => x.depth === bestDepth).map((x) => x.sample).sort((a, b) => (a.year_mean ?? 9999) - (b.year_mean ?? 9999)).slice(0, 4),
  };
}

function hydrateLookup(
  data: AtlasData,
  actions: { jumpPhyloClade: (k: string) => void; jumpGeoClade: (k: string) => void; jumpAncientClade: (b: string | null, s?: string) => void },
) {
  const input = document.getElementById('atlas-lookup-input') as HTMLInputElement | null;
  const resultsEl = document.getElementById('atlas-lookup-results');
  if (!input || !resultsEl) return;
  const cladeMap = new Map<string, MajorClade>(data.major_clades.map((c) => [c.clade, c]));
  let currentMatches: LookupClade[] = [];
  let activeIdx = 0;

  function findDeepestFeatured(ancestors: string[]): MajorClade {
    const chain = toRootFirst(ancestors);
    for (let i = chain.length - 1; i >= 0; i--) {
      const f = cladeMap.get(chain[i]);
      if (f) return f;
    }
    return cladeMap.get('A-PR2921')!;
  }

  function renderSelected() {
    if (currentMatches.length === 0) {
      resultsEl!.innerHTML = '<p class="muted" style="margin:0;">No matching World Y-DNA SNP found. Try <code>R-M343</code>, <code>R-M420</code>, <code>I-M253</code>, <code>I-P215</code>, <code>J-M172</code>, <code>E-V13</code>, <code>G-M201</code>, <code>N-M231</code>, or <code>O-M175</code>.</p>';
      return;
    }
    const picks = currentMatches.length > 1 ? `<div class="lookup-picks">${currentMatches.map((c, i) => `<button type="button" class="lookup-pick-btn ${i === activeIdx ? 'active' : ''}" data-pick="${i}">${c.clade} (${c.testers.toLocaleString()})</button>`).join('')}</div>` : '';
    const c = currentMatches[activeIdx];
    const path = toRootFirst(c.ancestors);
    const featured = findDeepestFeatured(path);
    const nearest = findNearestAncient(path, data);
    const ancList = nearest.samples.map((s) => `<strong>${s.name}</strong> (${fmtYear(s.year_mean)}, ${s.country || 'pending'})`).join(' · ');

    resultsEl!.innerHTML =
      picks +
      `<div class="lookup-card">
        <div class="card-head-row" style="margin:0;">
          <div><strong>SNP Clade <code>${c.clade}</code></strong> <span class="muted">Formed ${fmtYear(c.formed_mean)} &rarr; TMRCA ${fmtYear(c.tmrca_mean)}</span></div>
          <span class="badge-neutral">${c.testers.toLocaleString()} global kits (${((c.testers / data.meta.global_world_testers) * 100).toFixed(2)}%)</span>
        </div>
        <div class="lookup-path"><strong>Backbone Path:</strong> ${path.join(' › ')}</div>
        <div class="small-note" style="margin:0;"><strong>Closest Ancient DNA Cousins</strong> (sharing <code>${nearest.sharedSnp}</code>): ${ancList || '—'}</div>
        <div class="lookup-actions">
          <button type="button" class="btn-primary" data-act="phylo" data-val="${c.clade}">Zoom on Global Wheel &rarr;</button>
          <button type="button" class="btn-secondary" data-act="geo" data-val="${featured.clade}">See ${featured.label} Countries &rarr;</button>
          <button type="button" class="btn-secondary" data-act="ancient" data-val="${c.major_clade}" data-sample="${nearest.samples[0]?.code || ''}">See Ancient DNA on Map &rarr;</button>
          ${featured.deep_atlas_url ? `<a class="btn-secondary" href="${featured.deep_atlas_url}" target="_blank" rel="noopener">Open Tier 2/3 Atlas &nearr;</a>` : ''}
          <a class="btn-ghost" href="https://discover.familytreedna.com/y-dna/${c.clade}/story" target="_blank" rel="noopener">FTDNA Discover &nearr;</a>
        </div>
      </div>`;

    resultsEl!.querySelectorAll<HTMLButtonElement>('.lookup-pick-btn').forEach((b) => {
      b.addEventListener('click', () => {
        activeIdx = Number(b.dataset.pick);
        renderSelected();
      });
    });
    resultsEl!.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.act === 'phylo') actions.jumpPhyloClade(b.dataset.val || '');
        else if (b.dataset.act === 'geo') actions.jumpGeoClade(b.dataset.val || '');
        else if (b.dataset.act === 'ancient') actions.jumpAncientClade(b.dataset.val || null, b.dataset.sample || undefined);
      });
    });
  }

  function runSearch(rawQ: string) {
    const q = rawQ.trim();
    if (!q) {
      resultsEl!.hidden = true;
      return;
    }
    const ql = q.toLowerCase();
    const matches: LookupClade[] = [];
    for (const c of data.lookup.clades) if (c.clade.toLowerCase() === ql) matches.push(c);
    for (const c of data.lookup.clades) {
      if (matches.length >= 12) break;
      if (matches.includes(c)) continue;
      if (c.clade.toLowerCase().includes(ql)) matches.push(c);
    }
    currentMatches = matches;
    activeIdx = 0;
    resultsEl!.hidden = false;
    renderSelected();
  }

  input.addEventListener('input', () => runSearch(input.value));
  document.querySelectorAll<HTMLButtonElement>('.example-chip[data-try]').forEach((b) => {
    b.addEventListener('click', () => {
      input.value = b.dataset.try || '';
      runSearch(input.value);
    });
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

async function boot() {
  const res = await fetch('./data/ydna-world-atlas.json');
  if (!res.ok) throw new Error(`Failed to load ydna-world-atlas.json: ${res.status}`);
  const data = (await res.json()) as AtlasData;

  const { showTip, showTipAtEl, hideTip } = createTooltip();
  hydrateSummary(data);
  hydrateKpiTips(showTip, showTipAtEl, hideTip);

  const gBtn = document.getElementById('glossary-toggle-btn');
  const gClose = document.getElementById('glossary-close-btn');
  const gPanel = document.getElementById('glossary-panel');
  gBtn?.addEventListener('click', () => {
    if (gPanel) gPanel.hidden = !gPanel.hidden;
  });
  gClose?.addEventListener('click', () => {
    if (gPanel) gPanel.hidden = true;
  });

  let jumpAncientEraRef: (cutoff: number, b: string | null) => void = () => {};
  const ltt = initLttModule(data, showTip, hideTip, (cutoff, b) => jumpAncientEraRef(cutoff, b));
  const phylo = initPhyloExplorerModule(data, showTip, hideTip);
  const ancient = initAncientMapModule(data, showTip, hideTip);
  const geo = initGeoExplorerModule(data, showTip, hideTip);
  initCladeCompareModule(data);

  let activeTabName = 'ltt';
  let activeClade: string | null = null;
  const panelToTab: Record<string, string> = {
    'panel-ltt': 'ltt',
    'panel-phylo': 'phylo',
    'panel-ancient': 'ancient',
    'panel-geo': 'geo',
    'panel-compare': 'compare',
  };
  const tabToIdx: Record<string, number> = { ltt: 0, phylo: 1, ancient: 2, geo: 3, compare: 4 };

  const tabs = setupTabs((panelId) => {
    activeTabName = panelToTab[panelId] || 'ltt';
    syncUrlState(activeTabName, activeClade);
    if (panelId === 'panel-ltt') ltt.rerender();
    else if (panelId === 'panel-phylo') phylo.rerender();
    else if (panelId === 'panel-geo') geo.rerender();
  });

  jumpAncientEraRef = (cutoff, b) => {
    activeClade = b;
    tabs.activate(2);
    ancient.jumpToEra(cutoff, b);
    document.getElementById('panel-ancient')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  hydrateOverview(
    data,
    (k) => {
      activeClade = k;
      tabs.activate(3);
      geo.selectClade(k);
      syncUrlState('geo', k);
      document.getElementById('panel-geo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    tabs.activate,
  );

  hydrateLookup(data, {
    jumpPhyloClade: (k) => {
      activeClade = k;
      tabs.activate(1);
      phylo.zoomToClade(k);
      syncUrlState('phylo', k);
      document.getElementById('panel-phylo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    jumpGeoClade: (k) => {
      activeClade = k;
      tabs.activate(3);
      geo.selectClade(k);
      syncUrlState('geo', k);
      document.getElementById('panel-geo')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    jumpAncientClade: (b, s) => {
      activeClade = b;
      tabs.activate(2);
      ancient.filterByBucket(b, s);
      syncUrlState('ancient', b);
      document.getElementById('panel-ancient')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
  });

  // Researcher exports (SVG charts + CSV catalogs + Citation + URL Share + Keyboard shortcuts)
  const credit = `World Y-DNA Macro Atlas (A-PR2921) · FTDNA Discover v${data.meta.discover_tree_version} · https://davrock.github.io/ydna-world-atlas/`;
  mountSvgExportButton('ltt-chart', 'world-ydna-branching-timeline', credit);
  mountSvgExportButton('phylo-sunburst', 'world-ydna-phylogeny-wheel', credit);
  mountSvgExportButton('anc-map', 'world-ydna-ancient-dna-map', credit);
  mountSvgExportButton('world-bias-chart', 'world-ydna-testing-bias', credit);
  mountCsvExportButton('anc-geo-table', 'world-ydna-ancient-burials', () => ({
    headers: ['Code', 'Name', 'Mean Year', 'Haplogroup', 'Major Clade', 'Site', 'Country', 'Culture', 'Lat', 'Lon', 'Discover URL'],
    rows: data.ancient.geocoded.map((a) => [a.code, a.name, a.year_mean, a.haplogroup, a.major_clade, a.site, a.country, a.culture, a.lat, a.lon, a.discover_url]),
  }));
  mountCsvExportButton('global-matrix-table', 'world-ydna-major-haplogroups', () => ({
    headers: ['Clade', 'Label', 'Region', 'Formed Mean', 'TMRCA Mean', 'Bottleneck Yrs', 'Global Kits', 'Share of World %', 'Ancient Burials'],
    rows: data.major_clades.map((c) => [c.clade, c.label, c.region_tag, c.formed_mean, c.tmrca_mean, c.bottleneck_yrs, c.global_testers, c.share_of_world_pct, c.ancient_count]),
  }));
  mountCiteButton(
    `World Y-DNA Macro Atlas (A-PR2921). Aggregate visualization of FTDNA Discover v${data.meta.discover_tree_version} (snapshot ${data.meta.generated_at_utc.slice(0, 10)}) and published ancient Y-DNA genomes. https://davrock.github.io/ydna-world-atlas/`,
  );
  wireShareButton('share-view-btn', () => ({ tab: activeTabName, clade: activeClade }));
  wireKeyboardShortcuts();

  // Restore deep-linked tab & clade from URL query (?tab=phylo&clade=I-M253)
  const initialUrl = readUrlState();
  if (initialUrl.tab && initialUrl.tab in tabToIdx) {
    activeClade = initialUrl.clade;
    tabs.activate(tabToIdx[initialUrl.tab]);
    if (initialUrl.clade) {
      if (initialUrl.tab === 'phylo') phylo.zoomToClade(initialUrl.clade);
      else if (initialUrl.tab === 'geo') geo.selectClade(initialUrl.clade);
      else if (initialUrl.tab === 'ancient') ancient.filterByBucket(initialUrl.clade);
    }
  }

  let rt: number | null = null;
  window.addEventListener('resize', () => {
    if (rt) window.clearTimeout(rt);
    rt = window.setTimeout(() => {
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
  if (main) main.innerHTML = `<div class="card"><h2>Unable to load World Y-DNA Atlas</h2><p class="muted">${String(err)}</p></div>`;
});
