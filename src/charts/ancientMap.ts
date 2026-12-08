import * as d3 from 'd3';
import { feature } from 'topojson-client';
import countriesAtlas from 'world-atlas/countries-50m.json';
import type { AncientSample, AtlasData } from '../types';
import { fmtYear } from './ltt';

type MapView = 'world' | 'eurasia' | 'europe-mena';

const MAP_VIEWS: Record<MapView, { type: 'nat' | 'merc'; center: [number, number]; scale: number }> = {
  world: { type: 'nat', center: [15, 22], scale: 155 },
  eurasia: { type: 'merc', center: [46, 44], scale: 295 },
  'europe-mena': { type: 'merc', center: [22, 44], scale: 500 },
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

export function initAncientMapModule(
  data: AtlasData,
  showTip: (ev: MouseEvent, html: string) => void,
  hideTip: () => void,
) {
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

  const bucketCounts = new Map<string, number>();
  for (const a of data.ancient.geocoded) bucketCounts.set(a.major_clade, (bucketCounts.get(a.major_clade) || 0) + 1);

  let selectedBucket: string | null = null;
  let selectedCultureId: string | null = null;
  let currentView: MapView = 'europe-mena';

  const sampleCultureMap = new Map<string, string>();
  for (const a of data.ancient.geocoded) {
    const cStr = `${a.culture || ''} ${a.time_period || ''}`;
    for (const cb of CULTURE_BUCKETS) {
      if (cb.test(cStr)) {
        sampleCultureMap.set(a.code, cb.id);
        break;
      }
    }
  }

  function renderCultureGrid() {
    if (!cultureGridEl) return;
    const cards = CULTURE_BUCKETS.map((cb) => {
      const members = data.ancient.geocoded.filter((a) => sampleCultureMap.get(a.code) === cb.id);
      if (members.length < 3) return '';
      const counts = new Map<string, { n: number; col: string; lbl: string }>();
      for (const m of members) {
        const prev = counts.get(m.major_clade);
        counts.set(m.major_clade, { n: (prev?.n || 0) + 1, col: m.color, lbl: m.major_clade_label.split(' ')[0] });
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
        updateMap();
        renderGeoTable();
      });
    });
  }
  renderCultureGrid();

  function renderLegend() {
    const present = data.ancient.buckets.filter((b) => bucketCounts.has(b.key));
    legendEl.innerHTML = [
      `<button type="button" class="legend-btn ${selectedBucket === null ? 'active' : ''}" data-bucket="__ALL__">All Haplogroups (${data.ancient.geocoded.length.toLocaleString()})</button>`,
      ...present.map(
        (b) =>
          `<button type="button" class="legend-btn ${selectedBucket === b.key ? 'active' : ''}" data-bucket="${b.key}"><span class="legend-dot" style="background:${b.color}"></span>${b.label.split(' ')[0]} (${bucketCounts.get(b.key)})</button>`,
      ),
    ].join('');
    legendEl.querySelectorAll<HTMLButtonElement>('.legend-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.bucket!;
        selectedBucket = key === '__ALL__' || selectedBucket === key ? null : key;
        renderLegend();
        updateMap();
        renderGeoTable();
      });
    });
  }
  renderLegend();

  const pendBody = document.querySelector('#anc-pend-table tbody')!;
  pendBody.innerHTML = data.ancient.pending_coords
    .slice(0, 120)
    .map(
      (a) =>
        `<tr><td><code>${a.code}</code></td><td>${fmtYear(a.year_mean)}</td><td><a href="${a.discover_url}" target="_blank" rel="noopener"><code>${a.haplogroup}</code></a></td><td><span class="clade-tag"><span class="legend-dot" style="background:${a.color}"></span>${a.major_clade_label.split(' ')[0]}</span></td><td>${a.country || '—'}</td></tr>`,
    )
    .join('');

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const world = feature(countriesAtlas as any, (countriesAtlas as any).objects.countries) as any;

  const coordCounts = new Map<string, number>();
  const jittered = data.ancient.geocoded.map((a) => {
    const key = `${a.lat!.toFixed(2)},${a.lon!.toFixed(2)}`;
    const idx = coordCounts.get(key) || 0;
    coordCounts.set(key, idx + 1);
    const angle = idx * 1.25;
    const radius = idx === 0 ? 0 : 0.25 + Math.min(idx, 12) * 0.08;
    return { ...a, plotLat: a.lat! + Math.sin(angle) * radius * 0.65, plotLon: a.lon! + Math.cos(angle) * radius };
  });

  function showDetail(a: AncientSample) {
    const range = a.year_upper !== null && a.year_lower !== null ? `${fmtYear(a.year_upper)} – ${fmtYear(a.year_lower)}` : fmtYear(a.year_mean);
    detailEl.innerHTML = `
      <h3>${a.name} <code>(${a.code})</code></h3>
      <dl class="detail-kv">
        <dt>Terminal SNP</dt>
        <dd><span class="clade-tag"><span class="legend-dot" style="background:${a.color}"></span>${a.haplogroup}</span> ${a.uncertain_placement ? '<span class="badge-warn">basal/uncertain</span>' : '<span class="badge-neutral">confirmed</span>'}</dd>
        <dt>Major Group</dt>
        <dd>${a.major_clade_label}</dd>
        <dt>Date Range</dt>
        <dd><strong>${fmtYear(a.year_mean)}</strong> (${range})</dd>
        <dt>Site / Country</dt>
        <dd>${a.site || '—'}, ${a.country || '—'}</dd>
        <dt>Culture / Era</dt>
        <dd>${a.culture || '—'}${a.time_period ? ` &middot; ${a.time_period}` : ''}</dd>
        <dt>Discover</dt>
        <dd><a href="${a.discover_url}" target="_blank" rel="noopener">View on FTDNA Discover &nearr;</a></dd>
      </dl>
    `;
  }
  if (data.ancient.geocoded.length > 0) showDetail(data.ancient.geocoded[0]);

  function renderGeoTable() {
    const q = (searchEl?.value || '').trim().toLowerCase();
    const filtered = data.ancient.geocoded.filter((a) => {
      if (selectedBucket && a.major_clade !== selectedBucket) return false;
      if (selectedCultureId && sampleCultureMap.get(a.code) !== selectedCultureId) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.haplogroup.toLowerCase().includes(q) ||
        (a.country || '').toLowerCase().includes(q) ||
        (a.culture || '').toLowerCase().includes(q) ||
        (a.site || '').toLowerCase().includes(q)
      );
    });
    const geoBody = document.querySelector('#anc-geo-table tbody')!;
    geoBody.innerHTML = filtered
      .slice(0, 200)
      .map(
        (a) =>
          `<tr class="clickable" data-code="${a.code}"><td><strong>${a.name}</strong><br/><code class="muted">${a.code}</code></td><td>${fmtYear(a.year_mean)}</td><td><span class="clade-tag"><span class="legend-dot" style="background:${a.color}"></span>${a.haplogroup}</span></td><td>${a.site || '—'}, ${a.country || ''}</td><td>${a.culture || '—'}</td></tr>`,
      )
      .join('');
    const byCode = new Map(data.ancient.geocoded.map((a) => [a.code, a]));
    geoBody.querySelectorAll<HTMLTableRowElement>('tr[data-code]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const s = byCode.get(tr.dataset.code!);
        if (s) showDetail(s);
      });
    });
  }
  renderGeoTable();
  searchEl?.addEventListener('input', renderGeoTable);

  const mapEl = document.getElementById('anc-map')!;
  const W = 780;
  const H = 470;
  const svg = d3.select(mapEl).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto').style('display', 'block');
  svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#e8f1f8');
  const mapLayer = svg.append('g');
  const dotLayer = svg.append('g');

  function getProjection() {
    const v = MAP_VIEWS[currentView];
    if (v.type === 'nat') {
      return d3.geoNaturalEarth1().scale(v.scale).translate([W / 2, H / 2 + 15]);
    }
    return d3.geoMercator().center(v.center).scale(v.scale).translate([W / 2, H / 2]);
  }

  function drawBaseMap() {
    const proj = getProjection();
    const path = d3.geoPath(proj);
    mapLayer.selectAll('*').remove();
    mapLayer.selectAll('path').data(world.features).join('path').attr('d', path as never).attr('fill', '#fdfcf9').attr('stroke', '#cbd5e1').attr('stroke-width', 0.65);
  }

  function updateMap() {
    const cutoff = Number(sliderEl.value);
    const showUnc = uncToggle.checked;
    yearLabelEl.textContent = fmtYear(cutoff);

    const visible = jittered.filter((a) => {
      if (a.year_mean !== null && a.year_mean > cutoff) return false;
      if (!showUnc && a.uncertain_placement) return false;
      if (selectedBucket && a.major_clade !== selectedBucket) return false;
      if (selectedCultureId && sampleCultureMap.get(a.code) !== selectedCultureId) return false;
      return true;
    });

    countLabelEl.textContent = `${visible.length.toLocaleString()} of ${data.ancient.geocoded.length.toLocaleString()} burials shown`;
    const proj = getProjection();

    dotLayer
      .selectAll<SVGCircleElement, (typeof jittered)[number]>('circle')
      .data(visible, (d) => d.code)
      .join('circle')
      .attr('cx', (d) => (proj([d.plotLon, d.plotLat]) || [-99, -99])[0])
      .attr('cy', (d) => (proj([d.plotLon, d.plotLat]) || [-99, -99])[1])
      .attr('r', (d) => (d.year_mean !== null && d.year_mean > cutoff - 500 ? 5.6 : 4.0))
      .attr('fill', (d) => d.color)
      .attr('fill-opacity', (d) => (d.uncertain_placement ? 0.5 : 0.85))
      .attr('stroke', (d) => (d.uncertain_placement ? '#0f172a' : '#ffffff'))
      .attr('stroke-width', 0.8)
      .style('cursor', 'pointer')
      .on('click', (_, d) => showDetail(d))
      .on('mousemove', (ev, d) => {
        showTip(ev, `<strong>${d.name}</strong> (<code>${d.code}</code>)<br/><b>${fmtYear(d.year_mean)}</b> &bull; <code>${d.haplogroup}</code><br/>${d.site || '—'}, ${d.country || '—'}<br/><span class="muted">${d.culture || '—'}</span>`);
      })
      .on('mouseleave', hideTip);
  }

  document.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentView = btn.dataset.mapView as MapView;
      document.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((b) => b.classList.toggle('active', b === btn));
      drawBaseMap();
      updateMap();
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

  drawBaseMap();
  updateMap();

  return {
    filterByBucket(bucketKey: string | null, sampleCode?: string) {
      stopPlay();
      selectedBucket = bucketKey && bucketCounts.has(bucketKey) ? bucketKey : null;
      selectedCultureId = null;
      sliderEl.value = sliderEl.max;
      renderLegend();
      renderCultureGrid();
      updateMap();
      renderGeoTable();
      if (sampleCode) {
        const match = data.ancient.geocoded.find((a) => a.code === sampleCode);
        if (match) showDetail(match);
      }
    },
    jumpToEra(cutoffYear: number, bucketKey: string | null = null) {
      stopPlay();
      selectedBucket = bucketKey && bucketCounts.has(bucketKey) ? bucketKey : null;
      selectedCultureId = null;
      const clamped = Math.max(Number(sliderEl.min), Math.min(Number(sliderEl.max), cutoffYear));
      sliderEl.value = String(clamped);
      renderLegend();
      renderCultureGrid();
      updateMap();
      renderGeoTable();
    },
  };
}
