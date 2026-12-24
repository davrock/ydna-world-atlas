import * as d3 from 'd3';
import { feature } from 'topojson-client';
import countriesUrl from 'world-atlas/countries-50m.json?url';
import type { AtlasData, MajorClade } from './types';
import { fmtYear } from './charts/ltt';
import { fmtMen } from './charts/geoExplorer';

const STACK_KEYS = ['I-P215', 'G-M201', 'J-M172', 'J-M267', 'E-M96', 'O-M175', 'Q-M242', 'C-M216', 'N-M231', 'I-M253', 'R-M420', 'R-M343'];

function drawRibbon(data: AtlasData) {
  const el = document.getElementById('p-ribbon')!;
  const W = 770;
  const H = 370;
  const m = { top: 22, right: 14, bottom: 30, left: 42 };
  const bins = data.ltt.bins.filter((b) => b <= 800);
  const keys = STACK_KEYS.filter((k) => data.ltt.series[k]);
  const rows: Record<string, number>[] = bins.map((b, i) => {
    const row: Record<string, number> = { year: b };
    let sum = 0;
    for (const k of keys) {
      row[k] = Math.max(0, data.ltt.series[k].ci_smoothed_per_century[i]);
      sum += row[k];
    }
    for (const k of keys) row[k] = sum > 0.05 ? (row[k] / sum) * 100 : 0;
    return row;
  });
  const stacked = d3.stack<Record<string, number>>().keys(keys)(rows);
  const x = d3.scaleLinear().domain([bins[0], bins[bins.length - 1]]).range([m.left, W - m.right]);
  const y = d3.scaleLinear().domain([0, 100]).range([H - m.bottom, m.top]);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', '100%');

  const area = d3.area<d3.SeriesPoint<Record<string, number>>>().x((d) => x(d.data.year)).y0((d) => y(d[0])).y1((d) => y(d[1])).curve(d3.curveMonotoneX);
  svg.append('g').selectAll('path').data(stacked).join('path').attr('d', area).attr('fill', (d) => data.ltt.series[d.key].color).attr('fill-opacity', 0.9).attr('stroke', '#ffffff').attr('stroke-width', 0.6);

  const actCuts = [
    [-12000, 'Act I · Hunters'],
    [-6400, 'Act II · Neolithic'],
    [-3400, 'Act III · Steppe'],
    [-1600, 'Act IV · Iron'],
    [-200, 'Act V'],
  ] as const;
  for (const [yr, lbl] of actCuts) {
    const xx = x(yr);
    svg.append('line').attr('x1', xx).attr('x2', xx).attr('y1', m.top).attr('y2', H - m.bottom).attr('stroke', 'rgba(255,255,255,0.5)').attr('stroke-dasharray', '3,3');
    svg.append('text').attr('x', xx + 3).attr('y', m.top - 6).attr('font-size', 9.2).attr('font-weight', 700).attr('fill', '#334155').text(lbl);
  }

  for (const layer of stacked) {
    let bestI = -1;
    let bestH = 0;
    for (let i = 4; i < layer.length - 4; i++) {
      const th = layer[i][1] - layer[i][0];
      if (th > bestH) {
        bestH = th;
        bestI = i;
      }
    }
    if (bestI >= 0 && bestH >= 11) {
      const pt = layer[bestI];
      const cx = Math.max(m.left + 52, Math.min(W - m.right - 52, x(pt.data.year)));
      const cy = y((pt[0] + pt[1]) / 2);
      svg.append('text').attr('x', cx).attr('y', cy + 4).attr('text-anchor', 'middle').attr('font-size', bestH >= 20 ? 11.5 : 9.5).attr('font-weight', 800).attr('fill', '#ffffff').attr('paint-order', 'stroke').attr('stroke', 'rgba(15,23,42,0.5)').attr('stroke-width', 3).text(`${data.ltt.series[layer.key].short_label} (${Math.round(bestH)}%)`);
    }
  }

  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(7).tickFormat((d) => fmtYear(Number(d)))).selectAll('text').attr('font-size', 9.5);
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4).tickFormat((d) => `${d}%`)).selectAll('text').attr('font-size', 9.5);
}

function drawMap(data: AtlasData, countriesAtlas: unknown) {
  document.getElementById('p-map-legend')!.innerHTML = data.ancient.buckets
    .slice(0, 12)
    .map((b) => `<span><span class="ldot" style="background:${b.color}"></span>${b.label.split(' ')[0]}</span>`)
    .join('');

  const el = document.getElementById('p-map')!;
  const W = 710;
  const H = 355;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const world = feature(countriesAtlas as any, (countriesAtlas as any).objects.countries) as any;
  const proj = d3.geoNaturalEarth1().scale(142).translate([W / 2, H / 2 + 12]);
  const path = d3.geoPath(proj);
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', '100%');
  svg.append('rect').attr('width', W).attr('height', H).attr('fill', '#e8f1f8').attr('rx', 6);
  svg.append('g').selectAll('path').data(world.features).join('path').attr('d', path as never).attr('fill', '#fdfcf9').attr('stroke', '#cbd5e1').attr('stroke-width', 0.55);

  svg
    .append('g')
    .selectAll('circle')
    .data(data.ancient.geocoded)
    .join('circle')
    .attr('cx', (d) => (proj([d.lon!, d.lat!]) || [-99, -99])[0])
    .attr('cy', (d) => (proj([d.lon!, d.lat!]) || [-99, -99])[1])
    .attr('r', 2.5)
    .attr('fill', (d) => d.color)
    .attr('fill-opacity', 0.78)
    .attr('stroke', '#ffffff')
    .attr('stroke-width', 0.35);
}

function drawHeatmap(data: AtlasData) {
  const el = document.getElementById('p-heatmap')!;
  const pick = [
    'Ireland', 'Spain', 'Germany', 'Sweden', 'Finland', 'Poland',
    'Ukraine', 'Russia', 'Croatia', 'Greece', 'Turkey', 'Armenia',
    'Saudi Arabia', 'Egypt', 'India', 'China',
  ];
  const cols = data.heatmap.clades;
  const cellMap = new Map(data.heatmap.cells.map((c) => [`${c.country}|${c.clade}`, c]));
  const colMax = new Map<string, number>();
  for (const col of cols) {
    let mx = 0.01;
    for (const c of pick) mx = Math.max(mx, cellMap.get(`${c}|${col.clade}`)?.prevalence_pct ?? 0);
    colMax.set(col.clade, mx);
  }
  const head = cols.map((c) => `<th><span class="ldot" style="background:${c.color}"></span>${c.label}</th>`).join('');
  const rows = pick
    .map((country) => {
      const tds = cols
        .map((col) => {
          const v = cellMap.get(`${country}|${col.clade}`)?.prevalence_pct;
          const r = v && v > 0 ? Math.min(1, v / (colMax.get(col.clade) || 1)) : 0;
          const bg = r > 0 ? d3.color(col.color)?.copy({ opacity: 0.09 + r * 0.72 }).formatRgb() ?? 'transparent' : 'transparent';
          const fg = r > 0.56 ? '#ffffff' : '#0f172a';
          const txt = v == null ? '—' : v >= 1 ? `${v.toFixed(1)}%` : v > 0 ? `${v.toFixed(1)}%` : '0%';
          return `<td style="background:${bg};color:${fg};font-weight:${r > 0.45 ? 700 : 500};">${txt}</td>`;
        })
        .join('');
      return `<tr><td>${country}</td>${tds}</tr>`;
    })
    .join('');
  el.innerHTML = `<table class="hm-table"><thead><tr><th>Country</th>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

function drawBias(data: AtlasData) {
  const el = document.getElementById('p-bias')!;
  const map = new Map<string, MajorClade>(data.major_clades.map((c) => [c.clade, c]));
  const keys = ['R-M343', 'R-M420', 'I-M253', 'I-P215', 'J-M172', 'J-M267', 'E-M96', 'G-M201', 'N-M231', 'O-M175', 'Q-M242', 'H-L901'];
  const items = keys
    .map((k) => map.get(k))
    .filter((c): c is MajorClade => Boolean(c))
    .map((c) => ({
      short: c.label.split(' ')[0],
      color: c.color,
      kits: c.global_testers,
      estMen: c.countries.filter((x) => !x.is_diaspora && x.est_living_men !== null).reduce((a, x) => a + (x.est_living_men || 0), 0),
    }));
  const sK = d3.sum(items, (d) => d.kits) || 1;
  const sM = d3.sum(items, (d) => d.estMen) || 1;
  const rows = items.map((d) => ({ ...d, kitPct: (d.kits / sK) * 100, menPct: (d.estMen / sM) * 100, delta: (d.estMen / sM) * 100 - (d.kits / sK) * 100 })).sort((a, b) => b.menPct - a.menPct);

  const W = 710;
  const H = 355;
  const m = { top: 22, right: 160, bottom: 26, left: 48 };
  const svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', '100%');
  const maxP = d3.max(rows, (d) => Math.max(d.kitPct, d.menPct)) || 45;
  const x = d3.scaleLinear().domain([0, maxP * 1.12]).nice().range([m.left, W - m.right]);
  const y = d3.scaleBand<string>().domain(rows.map((d) => d.short)).range([m.top, H - m.bottom]).padding(0.18);

  const lg = svg.append('g').attr('transform', `translate(${m.left}, 11)`);
  lg.append('rect').attr('width', 10).attr('height', 7).attr('y', -6).attr('rx', 2).attr('fill', '#94a3b8');
  lg.append('text').attr('x', 14).attr('y', 0).attr('font-size', 9.5).attr('fill', '#475569').text('Top: FTDNA Kits (%)');
  ['#db2777', '#7c3aed', '#2563eb', '#dc2626'].forEach((col, i) => {
    lg.append('rect').attr('x', 136 + i * 3).attr('width', 3).attr('height', 7).attr('y', -6).attr('fill', col);
  });
  lg.append('text').attr('x', 152).attr('y', 0).attr('font-size', 9.5).attr('font-weight', 700).attr('fill', '#0f172a').text('Bottom: Est. Living Men (48 modeled countries, %)');

  const bh = Math.max(7, Math.floor((y.bandwidth() - 2) / 2));
  for (const d of rows) {
    const y0 = y(d.short)!;
    const kw = Math.max(2, x(d.kitPct) - m.left);
    const mw = Math.max(2, x(d.menPct) - m.left);
    svg.append('rect').attr('x', m.left).attr('y', y0).attr('width', kw).attr('height', bh).attr('fill', '#94a3b8').attr('rx', 2);
    svg.append('text').attr('x', m.left + kw + 4).attr('y', y0 + bh - 0.5).attr('font-size', 8.3).attr('font-weight', 600).attr('fill', '#64748b').text(`${d.kitPct.toFixed(1)}% kits`);
    const yBot = y0 + bh + 2;
    svg.append('rect').attr('x', m.left).attr('y', yBot).attr('width', mw).attr('height', bh).attr('fill', d.color).attr('rx', 2);
    svg.append('text').attr('x', m.left + mw + 4).attr('y', yBot + bh - 0.5).attr('font-size', 8.8).attr('font-weight', 700).attr('fill', d.delta >= 1 ? '#15803d' : d.delta <= -1 ? '#b91c1c' : '#475569').text(`${d.menPct.toFixed(1)}% · ${fmtMen(d.estMen)} (${d.delta >= 0 ? '+' : ''}${d.delta.toFixed(1)} pts)`);
  }
  svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 10).attr('font-weight', 700);
  svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d}%`)).selectAll('text').attr('font-size', 9.5);
}

async function boot() {
  const [dataRes, topoRes] = await Promise.all([fetch('./data/ydna-world-atlas.json'), fetch(countriesUrl)]);
  if (!dataRes.ok) throw new Error(`Failed to load atlas data: HTTP ${dataRes.status}`);
  if (!topoRes.ok) throw new Error(`Failed to load world map geometry: HTTP ${topoRes.status}`);
  const [data, countriesAtlas] = (await Promise.all([dataRes.json(), topoRes.json()])) as [AtlasData, unknown];
  const em2 = data.major_clades.find((c) => c.clade === 'E-M2');
  document.getElementById('p-ver')!.textContent = `v${data.meta.discover_tree_version}`;
  document.getElementById('p-tot-sub')!.textContent = data.meta.global_world_testers.toLocaleString();
  document.getElementById('p-kpi-tot')!.textContent = data.meta.global_world_testers.toLocaleString();
  document.getElementById('p-kpi-clades')!.textContent = String(data.meta.discover_clades_loaded);
  document.getElementById('p-kpi-i1')!.textContent = em2?.bottleneck_yrs ? `${em2.bottleneck_yrs.toLocaleString()} yrs` : '22,557 yrs';
  document.getElementById('p-kpi-anc')!.textContent = data.meta.ancient_geocoded.toLocaleString();
  document.getElementById('p-ftr-date')!.textContent = `Discover v${data.meta.discover_tree_version} · ${data.meta.generated_at_utc.slice(0, 10)}`;

  drawRibbon(data);
  drawMap(data, countriesAtlas);
  drawHeatmap(data);
  drawBias(data);
  document.body.dataset.posterReady = 'true';
}
boot();
