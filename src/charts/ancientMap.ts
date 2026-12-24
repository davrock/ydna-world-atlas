import * as d3 from 'd3';
import { feature } from 'topojson-client';
import countriesUrl from 'world-atlas/countries-50m.json?url';

let cachedCountriesAtlas: Promise<unknown> | null = null;
function loadCountriesAtlas(): Promise<unknown> {
  if (!cachedCountriesAtlas) {
    cachedCountriesAtlas = fetch(countriesUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load map geometry: HTTP ${res.status}`);
        return res.json();
      })
      .catch((err) => {
        cachedCountriesAtlas = null;
        throw err;
      });
  }
  return cachedCountriesAtlas;
}
import type { AncientSample, AtlasData } from '../types';
import { fmtYear } from './ltt';
import { copyText } from '../utils/atlasTools';
import { getAncientCitation, ISO_NUM_TO_COUNTRY, normalizeCountryKey } from '../utils/editorialAtlas';
import { esc } from '../utils/suite';

type MapView = 'world' | 'europe-mena' | 'eurasia' | 'americas' | 'east-asia' | 'africa-oceania';

const REGION_BOUNDS: Record<Exclude<MapView, 'world'>, [[number, number], [number, number]]> = {
  'europe-mena': [[-15, 23], [58, 69]],
  eurasia: [[-12, 8], [148, 72]],
  americas: [[-166, -54], [-34, 71]],
  'east-asia': [[62, -12], [152, 62]],
  'africa-oceania': [[-20, -45], [178, 36]],
};

const CULTURE_BUCKETS = [
  { id: 'hg', label: 'Paleolithic / Mesolithic Hunters', era: '45k–6k BCE', test: (c: string) => /hunter|mesolithic|gravett|magdalen|epigravett|natuf|azil|kunda|narva|iron gates/i.test(c) },
  { id: 'neo', label: 'Anatolian & European Neolithic', era: '8500–3500 BCE', test: (c: string) => /neolithic|lbk|linearband|cardial|funnelbeaker|trb|starcevo|vinca|cucuteni|chalcolithic/i.test(c) },
  { id: 'steppe', label: 'Yamnaya / Steppe / Afanasievo', era: '4500–2000 BCE', test: (c: string) => /yamnaya|khvalynsk|afanasievo|catacomb|poltavka|srubnaya|sintashta|andronovo/i.test(c) },
  { id: 'cw', label: 'Corded Ware / Battle Axe', era: '2900–2000 BCE', test: (c: string) => /corded ware|battle axe|single grave|fatyanovo/i.test(c) },
  { id: 'beaker', label: 'Bell Beaker', era: '2800–1900 BCE', test: (c: string) => /bell beaker/i.test(c) },
  { id: 'bronze_eu', label: 'Bronze Age Europe & Levant', era: '2400–1000 BCE', test: (c: string) => /bronze age|únětice|unetice|canaanite|minoan|mycenaean/i.test(c) },
  { id: 'iron', label: 'Iron Age & Celtic / Scythian', era: '1000 BCE–100 CE', test: (c: string) => /iron age|hallstatt|la t[eè]ne|arras|scythian|sarmatian|etruscan|thracian/i.test(c) },
  { id: 'roman', label: 'Roman / Classical / Imperial', era: '200 BCE–500 CE', test: (c: string) => /roman|hellenistic|punic|imperial|late antiquity/i.test(c) },
  { id: 'mig', label: 'Migration / Langobard / Avar / Hun', era: '400–850 CE', test: (c: string) => /langobard|longobard|avar|hun|goth|anglo-saxon|merovingian|alamanni|slav/i.test(c) },
  { id: 'viking', label: 'Viking Age', era: '750–1066 CE', test: (c: string) => /viking/i.test(c) },
  { id: 'east_amer', label: 'East Asia, Siberia & Americas', era: '20k BCE–1500 CE', test: (c: string) => /jomon|yayoi|han|xiongnu|mongol|inca|maya|clovis|paleo-eskimo|thule|shang|zhou/i.test(c) },
];

interface RefinedBucket {
  key: string;
  short: string;
  label: string;
  color: string;
}

interface EnrichedSample extends AncientSample {
  bucketKey: string;
  bucketShort: string;
  bucketLabel: string;
  bucketColor: string;
  plotLat: number;
  plotLon: number;
  px: number;
  py: number;
}

function classifyBucket(a: AncientSample): RefinedBucket {
  if (a.major_clade !== 'A-PR2921') {
    return {
      key: a.major_clade,
      short: a.major_clade_label.split(' ')[0],
      label: a.major_clade_label,
      color: a.color,
    };
  }
  const hg = a.haplogroup || '';
  if (/^A-/i.test(hg)) {
    return { key: 'A-ROOT', short: 'A', label: 'A (African Root)', color: '#475569' };
  }
  if (/^(M|S)-/i.test(hg)) {
    return { key: 'MS-OCEAN', short: 'M/S', label: 'M / S (Oceania & Australia)', color: '#14B8A6' };
  }
  return {
    key: 'BASAL-ROOT',
    short: 'Basal',
    label: 'Basal (I* / J* / R* / F / K / P)',
    color: '#94A3B8',
  };
}

export async function initAncientMapModule(
  data: AtlasData,
  showTip: (ev: MouseEvent, html: string) => void,
  hideTip: () => void,
  onSelectSample?: (code: string | null) => void,
) {
  const countriesAtlas = await loadCountriesAtlas();
  const sliderEl = document.getElementById('anc-slider') as HTMLInputElement;
  const yearLabelEl = document.getElementById('anc-year-label')!;
  const countLabelEl = document.getElementById('anc-count-label')!;
  const playBtn = document.getElementById('anc-play-btn') as HTMLButtonElement;
  const uncToggle = document.getElementById('anc-show-uncertain') as HTMLInputElement;
  const searchEl = document.getElementById('anc-search-input') as HTMLInputElement | null;
  const legendEl = document.getElementById('anc-legend')!;
  const cultureGridEl = document.getElementById('anc-culture-grid');
  const detailEl = document.getElementById('anc-detail')!;

  document.getElementById('anc-geo-count')!.textContent = data.ancient.geocoded.length.toLocaleString();
  document.getElementById('anc-pend-count')!.textContent = data.ancient.pending_coords.length.toLocaleString();

  // Build ordered refined buckets (splitting true African A, Oceanian M/S, and Basal backbone out of A-PR2921)
  const refinedBuckets: RefinedBucket[] = [];
  for (const b of data.ancient.buckets) {
    if (b.key === 'A-PR2921') {
      refinedBuckets.push(
        { key: 'A-ROOT', short: 'A', label: 'A (African Root)', color: '#475569' },
        { key: 'MS-OCEAN', short: 'M/S', label: 'M / S (Oceania & Australia)', color: '#14B8A6' },
        { key: 'BASAL-ROOT', short: 'Basal', label: 'Basal (I* / J* / R* / F / K / P)', color: '#94A3B8' },
      );
    } else {
      refinedBuckets.push({
        key: b.key,
        short: b.label.split(' ')[0],
        label: b.label,
        color: b.color,
      });
    }
  }

  // Projection fitted to inhabited continents (excluding Antarctica) so Full World maximizes usable map area
  // Phones get a smaller canvas so dots and labels stay readable instead of shrinking with the map.
  const phone = window.innerWidth <= 720;
  const W = phone ? 440 : 820;
  const H = phone ? 380 : 460;
  const fitGeo = {
    type: 'Feature' as const,
    geometry: {
      type: 'MultiPoint' as const,
      coordinates: [
        [-176, 0],
        [180, 0],
        [0, -54],
        [0, 76],
      ],
    },
    properties: {},
  };
  const proj = d3.geoNaturalEarth1().fitExtent(
    [
      [10, 10],
      [W - 10, H - 10],
    ],
    fitGeo,
  );
  const pathGen = d3.geoPath(proj);

  // Compact golden-angle phyllotaxis jitter (max ~0.28 deg instead of 1.2 deg) to avoid pushing coastal burials into the sea
  const coordCounts = new Map<string, number>();
  const enriched: EnrichedSample[] = data.ancient.geocoded
    .map((a) => {
      const b = classifyBucket(a);
      const key = `${a.lat!.toFixed(2)},${a.lon!.toFixed(2)}`;
      const idx = coordCounts.get(key) || 0;
      coordCounts.set(key, idx + 1);
      const angle = idx * 2.399963229728653; // golden angle
      const radius = idx === 0 ? 0 : Math.min(0.28, 0.05 * Math.sqrt(idx));
      const plotLat = Math.max(-55, Math.min(78, a.lat! + Math.sin(angle) * radius * 0.68));
      const plotLon = Math.max(-179.5, Math.min(179.5, a.lon! + Math.cos(angle) * radius));
      const pt = proj([plotLon, plotLat]) || [-999, -999];
      return {
        ...a,
        bucketKey: b.key,
        bucketShort: b.short,
        bucketLabel: b.label,
        bucketColor: b.color,
        plotLat,
        plotLon,
        px: pt[0],
        py: pt[1],
      };
    })
    // Chronological draw order (oldest underneath, newest on top) prevents one clade from blanketing Europe
    .sort((a, b) => (a.year_mean ?? -99999) - (b.year_mean ?? -99999));

  const bucketCounts = new Map<string, number>();
  for (const a of enriched) bucketCounts.set(a.bucketKey, (bucketCounts.get(a.bucketKey) || 0) + 1);

  let selectedBucket: string | null = null;
  let selectedCultureId: string | null = null;
  let dateFilter = 'all';
  let covFilter = 'all';
  let mtdnaFilter = 'all';
  let currentView: MapView | null = 'world';
  let currentK = 1;
  let highlightedCode: string | null = null;

  const dateSelectEl = document.getElementById('anc-filter-date') as HTMLSelectElement | null;
  const covSelectEl = document.getElementById('anc-filter-cov') as HTMLSelectElement | null;
  const mtdnaSelectEl = document.getElementById('anc-filter-mtdna') as HTMLSelectElement | null;
  const resetFilterBtn = document.getElementById('anc-filter-reset') as HTMLButtonElement | null;

  const allSamples = [...data.ancient.geocoded, ...data.ancient.pending_coords];
  const hasDateMethod = allSamples.some((s) => Boolean(s.date_method));
  const hasCov = allSamples.some((s) => s.cov !== undefined && s.cov !== null);
  const dateWrap = document.querySelector<HTMLElement>('[data-anc-filter="date"]');
  const covWrap = document.querySelector<HTMLElement>('[data-anc-filter="cov"]');
  if (dateWrap && !hasDateMethod) dateWrap.hidden = true;
  if (covWrap && !hasCov) covWrap.hidden = true;

  function matchesMtdna(mt: string | undefined, filter: string): boolean {
    if (filter === 'all') return true;
    const v = (mt || '').trim().toUpperCase();
    if (!v) return false;
    if (filter === 'VHV') return v.startsWith('HV') || v.startsWith('V');
    if (filter === 'IWX') return v.startsWith('I') || v.startsWith('W') || v.startsWith('X');
    return v.startsWith(filter);
  }

  function matchesResearchFilters(a: AncientSample): boolean {
    if (dateFilter !== 'all' && a.date_method !== dateFilter) return false;
    if (covFilter !== 'all' && (a.cov === undefined || a.cov === null || a.cov < Number(covFilter))) return false;
    if (!matchesMtdna(a.mtdna, mtdnaFilter)) return false;
    return true;
  }

  function syncFilterResetBtn() {
    if (!resetFilterBtn) return;
    resetFilterBtn.hidden = dateFilter === 'all' && covFilter === 'all' && mtdnaFilter === 'all';
  }

  const sampleCultureMap = new Map<string, string>();
  for (const a of enriched) {
    const cStr = `${a.culture || ''} ${a.time_period || ''}`;
    for (const cb of CULTURE_BUCKETS) {
      if (cb.test(cStr)) {
        sampleCultureMap.set(a.code, cb.id);
        break;
      }
    }
  }

  function setActiveViewButtons(view: MapView | null) {
    currentView = view;
    document.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((btn) => {
      btn.classList.toggle('active', view !== null && btn.dataset.mapView === view);
    });
  }

  function renderCultureGrid() {
    if (!cultureGridEl) return;
    const cards = CULTURE_BUCKETS.map((cb) => {
      const members = enriched.filter((a) => sampleCultureMap.get(a.code) === cb.id);
      if (members.length < 3) return '';
      const counts = new Map<string, { n: number; col: string; lbl: string }>();
      for (const m of members) {
        const prev = counts.get(m.bucketKey);
        counts.set(m.bucketKey, { n: (prev?.n || 0) + 1, col: m.bucketColor, lbl: m.bucketShort });
      }
      const ranked = [...counts.entries()].sort((a, b) => b[1].n - a[1].n);
      const top = ranked[0];
      const topPct = Math.round((top[1].n / members.length) * 100);
      const segs = ranked
        .map(([, v]) => `<span class="act-mini-seg" style="width:${((v.n / members.length) * 100).toFixed(1)}%;background:${v.col};" title="${v.lbl}: ${v.n}"></span>`)
        .join('');
      return `
        <button type="button" class="culture-chip ${selectedCultureId === cb.id ? 'active' : ''}" data-cult="${cb.id}">
          <div class="culture-chip-top"><span>${cb.label}</span><span class="muted">${members.length}</span></div>
          <div class="culture-chip-sub">${cb.era} &middot; Top: <strong>${top[1].lbl}</strong> (${topPct}%)</div>
          <div class="act-mini-stack" aria-hidden="true">${segs}</div>
        </button>`;
    }).join('');
    const clearBtn = selectedCultureId
      ? `<button type="button" class="culture-chip" data-cult="__CLEAR__" style="justify-content:center;align-items:center;border-style:dashed;"><strong style="color:var(--accent);">&times; Clear Culture Filter</strong></button>`
      : '';
    cultureGridEl.innerHTML = cards + clearBtn;
    cultureGridEl.querySelectorAll<HTMLButtonElement>('[data-cult]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.cult!;
        selectedCultureId = id === '__CLEAR__' || selectedCultureId === id ? null : id;
        if (selectedCultureId) sliderEl.value = sliderEl.max;
        renderCultureGrid();
        const shown = updateMap();
        renderGeoTable();
        if (selectedCultureId || selectedBucket) autoFrameSamples(shown);
        else zoomToRegion('world');
      });
    });
  }
  renderCultureGrid();

  function renderLegend() {
    const present = refinedBuckets.filter((b) => bucketCounts.has(b.key));
    legendEl.innerHTML = [
      `<button type="button" class="legend-btn ${selectedBucket === null ? 'active' : ''}" data-bucket="__ALL__">All Haplogroups (${enriched.length.toLocaleString()})</button>`,
      ...present.map(
        (b) =>
          `<button type="button" class="legend-btn ${selectedBucket === b.key ? 'active' : ''}" data-bucket="${b.key}" title="${b.label}"><span class="legend-dot" style="background:${b.color}"></span>${b.short} (${bucketCounts.get(b.key)})</button>`,
      ),
    ].join('');
    legendEl.querySelectorAll<HTMLButtonElement>('.legend-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.bucket!;
        selectedBucket = key === '__ALL__' || selectedBucket === key ? null : key;
        renderLegend();
        const shown = updateMap();
        renderGeoTable();
        if (selectedBucket || selectedCultureId) autoFrameSamples(shown);
        else zoomToRegion('world');
      });
    });
  }
  renderLegend();

  const pendBody = document.querySelector('#anc-pend-table tbody')!;
  function renderPendTable() {
    const filteredPend = data.ancient.pending_coords.filter((a) => {
      if (selectedBucket && classifyBucket(a).key !== selectedBucket) return false;
      return matchesResearchFilters(a);
    });
    pendBody.innerHTML = filteredPend
      .slice(0, 120)
      .map((a) => {
        const b = classifyBucket(a);
        const selCls = highlightedCode === a.code ? ' selected' : '';
        return `<tr class="clickable${selCls}" data-code="${esc(a.code)}"><td><code>${esc(a.code)}</code></td><td>${esc(fmtYear(a.year_mean))}</td><td><a href="${esc(a.discover_url)}" target="_blank" rel="noopener"><code>${esc(a.haplogroup)}</code></a></td><td><span class="clade-tag"><span class="legend-dot" style="background:${esc(b.color)}"></span>${esc(b.short)}</span></td><td>${esc(a.country || '—')}</td></tr>`;
      })
      .join('');
    pendBody.querySelectorAll<HTMLTableRowElement>('tr[data-code]').forEach((tr) => {
      tr.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement).tagName === 'A') return;
        focusSample(tr.dataset.code || '', true);
      });
    });
  }
  renderPendTable();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const worldAll = feature(countriesAtlas as any, (countriesAtlas as any).objects.countries) as any;
  // Exclude Antarctica (ISO 010) to eliminate empty bottom strip
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const landFeatures = (worldAll.features as any[]).filter((f) => String(f.id) !== '010');

  function showDetail(a: AncientSample, isPending = false) {
    highlightedCode = a.code;
    const b = classifyBucket(a);
    const range = a.year_upper !== null && a.year_lower !== null ? `${fmtYear(a.year_upper)} – ${fmtYear(a.year_lower)}` : fmtYear(a.year_mean);
    const cit = getAncientCitation(a);
    const mtHtml = a.mtdna
      ? `<dt>Maternal mtDNA</dt><dd><span class="badge-neutral" style="background:#f3e8ff;color:#6b21a8;border-color:#d8b4fe;font-family:var(--font-mono);font-weight:700;">${esc(a.mtdna)}</span> <span class="muted" style="font-size:0.75rem;">(AADR v66.p1)</span></dd>`
      : '';
    const dateBadge =
      a.date_method === 'Direct 14C'
        ? `<span class="badge-neutral" style="background:#dcfce7;color:#166534;border-color:#86efac;">Direct ¹⁴C</span>`
        : a.date_method === 'Context'
          ? `<span class="badge-neutral">Context date</span>`
          : '';
    const covHtml = a.cov !== undefined ? ` <span class="badge-neutral">${a.cov}&times; cov</span>` : '';
    const c14Row = a.c14_date
      ? `<dt>Radiocarbon Lab</dt><dd><code style="font-size:0.76rem;">${esc(a.c14_date)}</code></dd>`
      : '';
    const pendBadge = isPending ? ` <span class="badge-warn">Pending dig coordinates</span>` : '';
    detailEl.innerHTML = `
      <div class="card-head-row" style="margin-bottom:0.35rem;">
        <h3 style="margin:0;">${esc(a.name)} <code>(${esc(a.code)})</code></h3>
        <button type="button" id="anc-copy-link-btn" class="btn-secondary anc-copy-link">Copy burial link</button>
      </div>
      <dl class="detail-kv">
        <dt>Terminal SNP</dt>
        <dd><span class="clade-tag"><span class="legend-dot" style="background:${esc(b.color)}"></span>${esc(a.haplogroup)}</span> ${a.uncertain_placement ? '<span class="badge-warn">basal/uncertain</span>' : '<span class="badge-neutral">confirmed</span>'}${covHtml}${pendBadge}</dd>
        <dt>Major Group</dt>
        <dd>${esc(b.label)}</dd>
        ${mtHtml}
        <dt>Date Range</dt>
        <dd><strong>${esc(fmtYear(a.year_mean))}</strong> (${esc(range)}) ${dateBadge}</dd>
        ${c14Row}
        <dt>Site / Country</dt>
        <dd>${esc(a.site || '—')}, ${esc(a.country || '—')}</dd>
        <dt>Culture / Era</dt>
        <dd>${esc(a.culture || '—')}${a.time_period ? ` &middot; ${esc(a.time_period)}` : ''}</dd>
        <dt>Academic Source</dt>
        <dd><a href="${esc(cit.doiUrl)}" target="_blank" rel="noopener">${esc(cit.citation)}</a> <span class="badge-neutral">${esc(cit.dataset)}</span></dd>
        <dt>Discover</dt>
        <dd><a href="${esc(a.discover_url)}" target="_blank" rel="noopener">View on FTDNA Discover &nearr;</a></dd>
      </dl>
    `;
    document.getElementById('anc-copy-link-btn')?.addEventListener('click', () => {
      const url = `${window.location.origin}${window.location.pathname}?tab=ancient&sample=${encodeURIComponent(a.code)}`;
      void copyText(url, `Burial link for ${a.code} copied`);
    });
    applyZoomStyling();
  }

  const byCode = new Map(enriched.map((a) => [a.code, a]));
  const byCodeLower = new Map(enriched.map((a) => [a.code.toLowerCase(), a]));
  const pendingByCodeLower = new Map(data.ancient.pending_coords.map((a) => [a.code.toLowerCase(), a]));

  function renderGeoTable() {
    const q = (searchEl?.value || '').trim().toLowerCase();
    const filtered = enriched.filter((a) => {
      if (selectedBucket && a.bucketKey !== selectedBucket) return false;
      if (selectedCultureId && sampleCultureMap.get(a.code) !== selectedCultureId) return false;
      if (!matchesResearchFilters(a)) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.haplogroup.toLowerCase().includes(q) ||
        a.bucketLabel.toLowerCase().includes(q) ||
        (a.country || '').toLowerCase().includes(q) ||
        (a.culture || '').toLowerCase().includes(q) ||
        (a.site || '').toLowerCase().includes(q) ||
        (a.pub || '').toLowerCase().includes(q) ||
        (a.mtdna || '').toLowerCase().includes(q)
      );
    });
    const geoBody = document.querySelector('#anc-geo-table tbody')!;
    geoBody.innerHTML = filtered
      .slice(0, 200)
      .map(
        (a) =>
          `<tr class="clickable${highlightedCode === a.code ? ' selected' : ''}" data-code="${esc(a.code)}"><td><strong>${esc(a.name)}</strong><br/><code class="muted">${esc(a.code)}</code></td><td>${esc(fmtYear(a.year_mean))}</td><td><span class="clade-tag"><span class="legend-dot" style="background:${esc(a.bucketColor)}"></span>${esc(a.haplogroup)}</span></td><td>${esc(a.site || '—')}, ${esc(a.country || '')}</td><td>${esc(a.culture || '—')}</td></tr>`,
      )
      .join('');
    geoBody.querySelectorAll<HTMLTableRowElement>('tr[data-code]').forEach((tr) => {
      tr.addEventListener('click', () => {
        focusSample(tr.dataset.code || '', true);
      });
    });
  }
  renderGeoTable();
  searchEl?.addEventListener('input', renderGeoTable);

  const mapEl = document.getElementById('anc-map')!;
  mapEl.innerHTML = '';

  const svg = d3
    .select(mapEl)
    .append('svg')
    .attr('viewBox', `0 0 ${W} ${H}`)
    .style('width', '100%')
    .style('height', 'auto')
    .style('display', 'block')
    .style('cursor', 'grab');

  svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#e8f1f8');

  const zoomRoot = svg.append('g').attr('class', 'anc-zoom-root');
  const gratPath = zoomRoot
    .append('path')
    .datum(d3.geoGraticule10())
    .attr('d', pathGen as never)
    .attr('fill', 'none')
    .attr('stroke', '#d6e4f0')
    .attr('stroke-width', 0.45);

  const landPaths = zoomRoot
    .append('g')
    .selectAll('path')
    .data(landFeatures)
    .join('path')
    .attr('d', pathGen as never)
    .attr('fill', '#fdfcf9')
    .attr('stroke', '#cbd5e1')
    .attr('stroke-width', 0.65);

  const dotLayer = zoomRoot.append('g');

  // Floating zoom buttons + live hint badge inside map stage
  const zoomCtrl = document.createElement('div');
  zoomCtrl.className = 'map-zoom-controls';
  zoomCtrl.innerHTML = `
    <button type="button" class="map-zoom-btn" data-zoom="in" aria-label="Zoom in" title="Zoom in">+</button>
    <button type="button" class="map-zoom-btn" data-zoom="out" aria-label="Zoom out" title="Zoom out">&minus;</button>
    <button type="button" class="map-zoom-btn" data-zoom="reset" aria-label="Reset to Full World" title="Reset to Full World">&#8634;</button>
  `;
  mapEl.appendChild(zoomCtrl);

  const hintEl = document.createElement('div');
  hintEl.className = 'map-zoom-hint';
  hintEl.textContent = `${phone ? 'Two fingers to zoom and move' : 'Scroll to zoom · Drag to pan'} · Full World (1.0×)`;
  mapEl.appendChild(hintEl);

  function updateHint() {
    const viewLabel =
      currentView === 'world'
        ? 'Full World'
        : currentView === 'europe-mena'
          ? 'Europe & MENA'
          : currentView === 'eurasia'
            ? 'Eurasia'
            : currentView === 'americas'
              ? 'Americas'
              : currentView === 'east-asia'
                ? 'East & S. Asia'
                : currentView === 'africa-oceania'
                  ? 'Africa & Oceania'
                  : 'Custom zoom';
    hintEl.textContent = `${phone ? 'Two fingers to zoom and move' : 'Scroll to zoom · Drag to pan'} · ${viewLabel} (${currentK.toFixed(1)}×)`;
  }

  function dotRadius(d: EnrichedSample, cutoff: number): number {
    const isHl = highlightedCode === d.code;
    const isRecent = d.year_mean !== null && d.year_mean > cutoff - 500;
    const base = isHl ? 5.2 : isRecent ? 3.5 : 2.6;
    return base / Math.pow(currentK, 0.58);
  }

  function applyZoomStyling() {
    const cutoff = Number(sliderEl.value);
    gratPath.attr('stroke-width', 0.45 / currentK);
    landPaths.attr('stroke-width', 0.65 / currentK);
    dotLayer
      .selectAll<SVGCircleElement, EnrichedSample>('circle')
      .attr('r', (d) => dotRadius(d, cutoff))
      .attr('stroke', (d) => (highlightedCode === d.code ? '#0f172a' : d.uncertain_placement ? '#334155' : '#ffffff'))
      .attr('stroke-width', (d) => (highlightedCode === d.code ? 1.8 : 0.55) / Math.pow(currentK, 0.65));
  }

  const zoom = d3
    .zoom<SVGSVGElement, unknown>()
    // One finger scrolls the page; two fingers (or the buttons) move the map.
    .filter((ev) => (ev.type.startsWith('touch') ? ev.touches.length > 1 : (!ev.ctrlKey || ev.type === 'wheel') && !ev.button))
    .scaleExtent([1, 14])
    .translateExtent([
      [-40, -30],
      [W + 40, H + 30],
    ])
    .on('start', () => svg.style('cursor', 'grabbing'))
    .on('end', () => svg.style('cursor', 'grab'))
    .on('zoom', (ev) => {
      zoomRoot.attr('transform', ev.transform.toString());
      currentK = ev.transform.k;
      if (ev.sourceEvent) {
        setActiveViewButtons(currentK <= 1.03 ? 'world' : null);
      }
      applyZoomStyling();
      updateHint();
    });

  svg.call(zoom);

  function transformForPixelBox(x0: number, y0: number, x1: number, y1: number, pad = 28, maxK = 6): d3.ZoomTransform {
    const dx = Math.max(24, x1 - x0);
    const dy = Math.max(24, y1 - y0);
    const k = Math.max(1, Math.min(maxK, (W - pad * 2) / dx, (H - pad * 2) / dy));
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const tx = W / 2 - cx * k;
    const ty = H / 2 - cy * k;
    return d3.zoomIdentity.translate(tx, ty).scale(k);
  }

  function zoomToRegion(view: MapView, animate = true) {
    setActiveViewButtons(view);
    let target: d3.ZoomTransform;
    if (view === 'world') {
      target = d3.zoomIdentity;
    } else {
      const [[lonMin, latMin], [lonMax, latMax]] = REGION_BOUNDS[view];
      const corners = [
        proj([lonMin, latMax]),
        proj([lonMax, latMax]),
        proj([lonMin, latMin]),
        proj([lonMax, latMin]),
      ].filter((p): p is [number, number] => p !== null);
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      target = transformForPixelBox(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), 18, 8);
    }
    if (animate) {
      svg.transition().duration(450).call(zoom.transform, target);
    } else {
      svg.call(zoom.transform, target);
    }
  }

  function autoFrameSamples(samples: EnrichedSample[]) {
    if (samples.length === 0) return;
    const xs = samples.map((s) => s.px).sort((a, b) => a - b);
    const ys = samples.map((s) => s.py).sort((a, b) => a - b);
    // Use 4th–96th percentile when >15 samples so 1 distant outlier doesn't defeat framing
    const trim = samples.length > 15 ? Math.floor(samples.length * 0.04) : 0;
    const x0 = xs[trim];
    const x1 = xs[xs.length - 1 - trim];
    const y0 = ys[trim];
    const y1 = ys[ys.length - 1 - trim];
    // If samples span nearly the whole globe, snap cleanly to Full World
    if (x1 - x0 > W * 0.72 && y1 - y0 > H * 0.55) {
      zoomToRegion('world');
      return;
    }
    setActiveViewButtons(null);
    const target = transformForPixelBox(x0, y0, x1, y1, 38, 5.0);
    svg.transition().duration(450).call(zoom.transform, target);
  }

  zoomCtrl.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const act = btn.dataset.zoom;
      if (act === 'in') {
        setActiveViewButtons(null);
        svg.transition().duration(250).call(zoom.scaleBy, 1.65);
      } else if (act === 'out') {
        svg.transition().duration(250).call(zoom.scaleBy, 1 / 1.65);
      } else {
        zoomToRegion('world');
      }
    });
  });

  const modernToggle = document.getElementById('anc-show-modern') as HTMLInputElement | null;

  function applyModernHotspotOverlay() {
    const enabled = !!modernToggle?.checked;
    if (!enabled) {
      landPaths.attr('fill', '#f8fafc').on('mousemove', null).on('mouseleave', null);
      return;
    }
    const targetCladeKey = selectedBucket || 'R-M343';
    const mc = data.major_clades.find((c) => c.clade === targetCladeKey || c.label === targetCladeKey) || data.major_clades.find((c) => c.clade === 'R-M343');
    const prevByNorm = new Map<string, { country: string; pct: number; count: number }>();
    let maxPct = 0.01;
    for (const c of mc?.countries || []) {
      if (c.prevalence_pct !== null && c.count >= 5) {
        const k = normalizeCountryKey(c.country);
        prevByNorm.set(k, { country: c.country, pct: c.prevalence_pct, count: c.count });
        if (c.prevalence_pct > maxPct) maxPct = c.prevalence_pct;
      }
    }
    const colorScale = d3.scaleSequential(d3.interpolateYlGnBu).domain([0, maxPct]);
    landPaths
      .attr('fill', (feat: any) => {
        const iso = String(feat.id ?? '').padStart(3, '0');
        const cname = ISO_NUM_TO_COUNTRY[iso];
        if (!cname) return '#f8fafc';
        const hit = prevByNorm.get(normalizeCountryKey(cname));
        return hit ? colorScale(hit.pct) : '#f8fafc';
      })
      .on('mousemove', (ev: MouseEvent, feat: any) => {
        const iso = String(feat.id ?? '').padStart(3, '0');
        const cname = ISO_NUM_TO_COUNTRY[iso];
        if (!cname) return;
        const hit = prevByNorm.get(normalizeCountryKey(cname));
        if (hit) {
          showTip(
            ev,
            `<strong>${hit.country}</strong> (Modern ${mc?.label || mc?.clade || 'R1b'} hotspot)<br/>Adjusted share: <b>${hit.pct.toFixed(2)}%</b> of testers (${hit.count.toLocaleString()} kits)`,
          );
        }
      })
      .on('mouseleave', hideTip);
  }

  function updateMap(): EnrichedSample[] {
    const cutoff = Number(sliderEl.value);
    const showUnc = uncToggle.checked;
    yearLabelEl.textContent = fmtYear(cutoff);
    applyModernHotspotOverlay();

    const visible = enriched.filter((a) => {
      if (a.year_mean !== null && a.year_mean > cutoff) return false;
      if (!showUnc && a.uncertain_placement) return false;
      if (selectedBucket && a.bucketKey !== selectedBucket) return false;
      if (selectedCultureId && sampleCultureMap.get(a.code) !== selectedCultureId) return false;
      if (!matchesResearchFilters(a)) return false;
      return true;
    });

    countLabelEl.textContent = `${visible.length.toLocaleString()} of ${enriched.length.toLocaleString()} burials shown`;

    dotLayer
      .selectAll<SVGCircleElement, EnrichedSample>('circle')
      .data(visible, (d) => d.code)
      .join('circle')
      .attr('cx', (d) => d.px)
      .attr('cy', (d) => d.py)
      .attr('r', (d) => dotRadius(d, cutoff))
      .attr('fill', (d) => d.bucketColor)
      .attr('fill-opacity', (d) => (d.uncertain_placement ? 0.52 : 0.86))
      .attr('stroke', (d) => (highlightedCode === d.code ? '#0f172a' : d.uncertain_placement ? '#334155' : '#ffffff'))
      .attr('stroke-width', (d) => (highlightedCode === d.code ? 1.8 : 0.55) / Math.pow(currentK, 0.65))
      .style('cursor', 'pointer')
      .on('click', (_, d) => focusSample(d.code, true))
      .on('mousemove', (ev, d) => {
        showTip(
          ev,
          `<strong>${esc(d.name)}</strong> (<code>${esc(d.code)}</code>)<br/><b>${esc(fmtYear(d.year_mean))}</b> &bull; <code>${esc(d.haplogroup)}</code> (${esc(d.bucketShort)})<br/>${esc(d.site || '—')}, ${esc(d.country || '—')}<br/><span class="muted">${esc(d.culture || '—')}</span>`,
        );
      })
      .on('mouseleave', hideTip);

    return visible;
  }

  function applyResearchFilterChange() {
    syncFilterResetBtn();
    updateMap();
    renderGeoTable();
    renderPendTable();
  }
  dateSelectEl?.addEventListener('change', () => {
    dateFilter = dateSelectEl.value;
    applyResearchFilterChange();
  });
  covSelectEl?.addEventListener('change', () => {
    covFilter = covSelectEl.value;
    applyResearchFilterChange();
  });
  mtdnaSelectEl?.addEventListener('change', () => {
    mtdnaFilter = mtdnaSelectEl.value;
    applyResearchFilterChange();
  });
  resetFilterBtn?.addEventListener('click', () => {
    dateFilter = 'all';
    covFilter = 'all';
    mtdnaFilter = 'all';
    if (dateSelectEl) dateSelectEl.value = 'all';
    if (covSelectEl) covSelectEl.value = 'all';
    if (mtdnaSelectEl) mtdnaSelectEl.value = 'all';
    applyResearchFilterChange();
  });

  function focusSample(code: string, pushUrl = false) {
    const clean = code.trim().toLowerCase();
    const match = byCode.get(code) || byCodeLower.get(clean);
    if (match) {
      let needRedraw = false;
      if (selectedBucket && selectedBucket !== match.bucketKey) {
        selectedBucket = null;
        renderLegend();
        needRedraw = true;
      }
      if (selectedCultureId && sampleCultureMap.get(match.code) !== selectedCultureId) {
        selectedCultureId = null;
        renderCultureGrid();
        needRedraw = true;
      }
      if (!matchesResearchFilters(match)) {
        dateFilter = 'all';
        covFilter = 'all';
        mtdnaFilter = 'all';
        if (dateSelectEl) dateSelectEl.value = 'all';
        if (covSelectEl) covSelectEl.value = 'all';
        if (mtdnaSelectEl) mtdnaSelectEl.value = 'all';
        syncFilterResetBtn();
        needRedraw = true;
      }
      if (!uncToggle.checked && match.uncertain_placement) {
        uncToggle.checked = true;
        needRedraw = true;
      }
      if (match.year_mean !== null && match.year_mean > Number(sliderEl.value)) {
        sliderEl.value = sliderEl.max;
        needRedraw = true;
      }
      if (needRedraw) {
        updateMap();
        renderGeoTable();
        renderPendTable();
      }
      showDetail(match, false);
      const targetK = Math.max(currentK, 3.5);
      setActiveViewButtons(null);
      svg.transition().duration(450).call(zoom.transform, d3.zoomIdentity.translate(W / 2 - match.px * targetK, H / 2 - match.py * targetK).scale(targetK));
      if (pushUrl) onSelectSample?.(match.code);
      return;
    }
    const pend = pendingByCodeLower.get(clean);
    if (pend) {
      showDetail(pend, true);
      renderPendTable();
      if (pushUrl) onSelectSample?.(pend.code);
    }
  }

  document.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      zoomToRegion(btn.dataset.mapView as MapView);
    });
  });

  let timer: number | null = null;
  function stopPlay() {
    if (timer !== null) {
      window.clearInterval(timer);
      timer = null;
      playBtn.textContent = '▶ Play Migration Timeline';
    }
  }
  playBtn.addEventListener('click', () => {
    if (timer !== null) {
      stopPlay();
      return;
    }
    if (Number(sliderEl.value) >= Number(sliderEl.max)) sliderEl.value = sliderEl.min;
    playBtn.textContent = '⏸ Pause Timeline';
    timer = window.setInterval(() => {
      const cur = Number(sliderEl.value);
      const step = cur < -8000 ? 1500 : cur < -3500 ? 500 : 250;
      const next = Math.min(Number(sliderEl.max), cur + step);
      sliderEl.value = String(next);
      updateMap();
      if (next >= Number(sliderEl.max)) stopPlay();
    }, 260);
  });

  sliderEl.addEventListener('input', () => {
    stopPlay();
    updateMap();
  });
  uncToggle.addEventListener('change', updateMap);
  modernToggle?.addEventListener('change', updateMap);

  // Open on the oldest dated burial. The data also holds some 18th-20th century samples, which make a poor introduction.
  const oldest = enriched.reduce<EnrichedSample | null>((best, a) => (a.year_mean !== null && (best === null || a.year_mean < best.year_mean!) ? a : best), null);
  if (oldest) showDetail(oldest);
  updateMap();
  zoomToRegion('world', false);

  return {
    focusSample(code: string) {
      stopPlay();
      focusSample(code, false);
    },
    filterByBucket(bucketKey: string | null, sampleCode?: string) {
      stopPlay();
      if (sampleCode) {
        focusSample(sampleCode, false);
        return;
      }
      selectedBucket = bucketKey === 'A-PR2921' ? 'A-ROOT' : bucketKey && bucketCounts.has(bucketKey) ? bucketKey : null;
      selectedCultureId = null;
      sliderEl.value = sliderEl.max;
      renderLegend();
      renderCultureGrid();
      const shown = updateMap();
      renderGeoTable();
      renderPendTable();
      if (selectedBucket) {
        autoFrameSamples(shown);
      } else {
        zoomToRegion('world');
      }
    },
    jumpToEra(cutoffYear: number, bucketKey: string | null = null) {
      stopPlay();
      selectedBucket = bucketKey === 'A-PR2921' ? 'A-ROOT' : bucketKey && bucketCounts.has(bucketKey) ? bucketKey : null;
      selectedCultureId = null;
      const clamped = Math.max(Number(sliderEl.min), Math.min(Number(sliderEl.max), cutoffYear));
      sliderEl.value = String(clamped);
      renderLegend();
      renderCultureGrid();
      const shown = updateMap();
      renderGeoTable();
      if (selectedBucket) autoFrameSamples(shown);
      else zoomToRegion('world');
    },
  };
}
