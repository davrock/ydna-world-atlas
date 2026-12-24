import * as d3 from 'd3';
import type { AtlasData, CountryStat, HeatmapCell, MajorClade } from '../types';
import { fmtYear } from './ltt';

export function fmtMen(n: number | null): string {
  if (n === null || n === undefined) return '—';
  if (n >= 1_000_000_000) return `~${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `~${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `~${Math.round(n / 1_000)}k`;
  if (n >= 1_000) return `~${(n / 1_000).toFixed(1)}k`;
  return `~${n.toLocaleString()}`;
}

function fmtAxisMen(v: number): string {
  if (v === 0) return '0';
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${Math.round(v / 1_000_000)}M`;
  if (v >= 1_000) return `${Math.round(v / 1_000)}k`;
  return String(v);
}

export function initGeoExplorerModule(
  data: AtlasData,
  showTip: (ev: MouseEvent, html: string) => void,
  hideTip: () => void,
  onCompare?: (clade: string) => void,
) {
  const lookupSet = new Set(data.lookup.clades.map((c) => c.clade));
  const selectEl = document.getElementById('geo-clade-select') as HTMLSelectElement;
  const btnPrev = document.getElementById('mode-prev') as HTMLButtonElement;
  const btnPop = document.getElementById('mode-pop') as HTMLButtonElement;
  const btnRaw = document.getElementById('mode-raw') as HTMLButtonElement;
  const includeDiasporaWrap = document.getElementById('geo-include-diaspora-wrap') as HTMLElement | null;
  const includeDiasporaChk = document.getElementById('geo-include-diaspora') as HTMLInputElement | null;
  const titleEl = document.getElementById('geo-chart-title')!;
  const subEl = document.getElementById('geo-chart-sub')!;
  const footEl = document.getElementById('geo-chart-footnote');
  const tableBody = document.querySelector('#global-matrix-table tbody')!;

  let mode: 'prev' | 'pop' | 'raw' = 'prev';
  let includeDiaspora = false;
  let selectedCladeKey = 'R-M343';

  const cladeMap = new Map<string, MajorClade>(data.major_clades.map((c) => [c.clade, c]));
  if (!cladeMap.has(selectedCladeKey)) selectedCladeKey = data.major_clades[0]?.clade || 'A-PR2921';

  selectEl.innerHTML = data.major_clades
    .map((c) => `<option value="${c.clade}">${c.label} (${c.global_testers.toLocaleString()} kits)</option>`)
    .join('');
  selectEl.value = selectedCladeKey;

  const cellMap = new Map<string, HeatmapCell>(data.heatmap.cells.map((c) => [`${c.country}|${c.clade}`, c]));

  function renderHeatmap() {
    const wrap = document.getElementById('world-heatmap-wrap')!;
    const cols = data.heatmap.clades;
    const colMax = new Map<string, number>();
    for (const col of cols) {
      let mx = 0.01;
      for (const country of data.heatmap.countries) {
        const v = cellMap.get(`${country}|${col.clade}`)?.prevalence_pct ?? 0;
        if (v > mx) mx = v;
      }
      colMax.set(col.clade, mx);
    }

    const headCells = cols
      .map(
        (c) =>
          `<th data-hm-clade="${c.clade}" style="cursor:pointer;" title="Click to inspect ${c.label} below"><span class="heatmap-col-dot" style="background:${c.color}"></span>${c.label}</th>`,
      )
      .join('');

    const bodyRows = data.heatmap.countries
      .map((country) => {
        const tds = cols
          .map((col) => {
            const cell = cellMap.get(`${country}|${col.clade}`);
            const v = cell?.prevalence_pct;
            const mx = colMax.get(col.clade) || 1;
            const ratio = v && v > 0 ? Math.min(1, v / mx) : 0;
            const bg = ratio > 0 ? d3.color(col.color)?.copy({ opacity: 0.06 + ratio * 0.38 }).formatRgb() ?? 'transparent' : 'transparent';
            const txt = v === null || v === undefined ? '—' : v >= 1 ? `${v.toFixed(1)}%` : v > 0 ? `${v.toFixed(2)}%` : '0%';
            return `<td data-country="${country}" data-clade="${col.clade}" style="background:${bg};color:var(--ink);font-weight:${ratio > 0.45 ? 700 : 500};">${txt}</td>`;
          })
          .join('');
        return `<tr><th>${country}</th>${tds}</tr>`;
      })
      .join('');

    wrap.innerHTML = `<table class="heatmap-table"><thead><tr><th>Country (Sovereign FTDNA Denominator)</th>${headCells}</tr></thead><tbody>${bodyRows}</tbody></table>`;

    wrap.querySelectorAll<HTMLElement>('th[data-hm-clade]').forEach((th) => {
      th.addEventListener('click', () => selectClade(th.dataset.hmClade!));
    });
    wrap.querySelectorAll<HTMLTableCellElement>('td[data-clade]').forEach((td) => {
      td.addEventListener('click', () => selectClade(td.dataset.clade!));
      td.addEventListener('mousemove', (ev) => {
        const cell = cellMap.get(`${td.dataset.country}|${td.dataset.clade}`);
        if (!cell) return;
        showTip(
          ev,
          `<strong>${cell.country} &middot; <code>${cell.clade}</code></strong><br/>` +
            `Adjusted share of all testers: <b>${cell.prevalence_pct !== null ? `${cell.prevalence_pct.toFixed(2)}%` : '—'}</b><br/>` +
            `Raw kits: <b>${cell.count.toLocaleString()}</b> / ${cell.denominator?.toLocaleString() ?? '—'} country testers<br/>` +
            `Est. living male carriers: <b>${fmtMen(cell.est_living_men)}</b>`,
        );
      });
      td.addEventListener('mouseleave', hideTip);
    });
  }

  function renderBiasChart() {
    const container = document.getElementById('world-bias-chart');
    if (!container) return;
    container.innerHTML = '';

    const keys = ['R-M343', 'R-M420', 'I-M253', 'I-P215', 'J-M172', 'J-M267', 'E-M96', 'G-M201', 'N-M231', 'O-M175', 'Q-M242', 'H-L901'];
    const items = keys
      .map((k) => cladeMap.get(k))
      .filter((c): c is MajorClade => Boolean(c))
      .map((c) => {
        const estMen = c.countries
          .filter((x) => !x.is_diaspora && x.est_living_men !== null)
          .reduce((acc, x) => acc + (x.est_living_men || 0), 0);
        return { clade: c.clade, short: c.label.split(' ')[0], color: c.color, kits: c.global_testers, estMen };
      });

    const sK = d3.sum(items, (d) => d.kits) || 1;
    const sM = d3.sum(items, (d) => d.estMen) || 1;
    const rows = items
      .map((d) => ({ ...d, kitPct: (d.kits / sK) * 100, menPct: (d.estMen / sM) * 100, delta: (d.estMen / sM) * 100 - (d.kits / sK) * 100 }))
      .sort((a, b) => b.menPct - a.menPct);

    const W = Math.max(container.clientWidth || 720, 280);
    const rowH = 38;
    const m = { top: 28, right: 175, bottom: 32, left: 56 };
    const H = rows.length * rowH + m.top + m.bottom;

    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');
    const maxP = d3.max(rows, (d) => Math.max(d.kitPct, d.menPct)) || 45;
    const x = d3.scaleLinear().domain([0, maxP * 1.12]).nice().range([m.left, W - m.right]);
    const y = d3.scaleBand<string>().domain(rows.map((d) => d.short)).range([m.top, H - m.bottom]).padding(0.2);

    const lg = svg.append('g').attr('transform', `translate(${m.left}, 12)`);
    lg.append('rect').attr('width', 12).attr('height', 9).attr('y', -8).attr('rx', 2).attr('fill', '#94a3b8');
    lg.append('text').attr('x', 16).attr('y', 0).attr('font-size', 10.5).attr('fill', '#475569').text('Top bar: Share of FTDNA Kits (%)');
    const multiX = 205;
    ['#db2777', '#7c3aed', '#2563eb', '#dc2626'].forEach((col, i) => {
      lg.append('rect').attr('x', multiX + i * 3.5).attr('width', 3.5).attr('height', 9).attr('y', -8).attr('rx', i === 0 || i === 3 ? 1 : 0).attr('fill', col);
    });
    lg.append('text').attr('x', multiX + 19).attr('y', 0).attr('font-size', 10.5).attr('font-weight', 700).attr('fill', '#0f172a').text('Bottom bar: Share of Est. Living Men (48 modeled countries, %)');

    svg.append('g').attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,3').selectAll('line').data(x.ticks(5)).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.top).attr('y2', H - m.bottom);

    const bh = Math.max(9, Math.floor((y.bandwidth() - 3) / 2));
    for (const d of rows) {
      const y0 = y(d.short)!;
      const rowG = svg
        .append('g')
        .style('cursor', 'pointer')
        .on('click', () => selectClade(d.clade))
        .on('mousemove', (ev) => {
          showTip(
            ev,
            `<strong>${d.short} (<code>${d.clade}</code>)</strong><br/>FTDNA Kits: <b>${d.kits.toLocaleString()}</b> (${d.kitPct.toFixed(1)}%)<br/>Est. Living Men (48 modeled countries): <b>${fmtMen(d.estMen)}</b> (${d.menPct.toFixed(1)}%)<br/>Testing-bias shift: <b>${d.delta >= 0 ? '+' : ''}${d.delta.toFixed(1)} pts</b>`,
          );
        })
        .on('mouseleave', hideTip);

      // Full-row transparent hit target so hovering either bar or label shows tooltip
      rowG
        .append('rect')
        .attr('x', m.left)
        .attr('y', y0 - 2)
        .attr('width', W - m.left - 8)
        .attr('height', y.bandwidth() + 4)
        .attr('fill', 'transparent');

      // Top grey bar: FTDNA kits %
      const kitW = Math.max(2, x(d.kitPct) - m.left);
      rowG.append('rect').attr('x', m.left).attr('y', y0).attr('width', kitW).attr('height', bh).attr('fill', '#94a3b8').attr('rx', 2);
      rowG
        .append('text')
        .attr('x', m.left + kitW + 5)
        .attr('y', y0 + bh - 1.5)
        .attr('font-size', 9.5)
        .attr('font-weight', 600)
        .attr('fill', '#64748b')
        .text(`${d.kitPct.toFixed(1)}% kits`);

      // Bottom colored bar: Est. living men %
      const menW = Math.max(2, x(d.menPct) - m.left);
      const yBot = y0 + bh + 3;
      rowG.append('rect').attr('x', m.left).attr('y', yBot).attr('width', menW).attr('height', bh).attr('fill', d.color).attr('rx', 2);
      const sign = d.delta >= 0 ? '+' : '';
      rowG
        .append('text')
        .attr('x', m.left + menW + 5)
        .attr('y', yBot + bh - 1.5)
        .attr('font-size', 10)
        .attr('font-weight', 700)
        .attr('fill', d.delta >= 1 ? '#15803d' : d.delta <= -1 ? '#b91c1c' : '#475569')
        .text(`${d.menPct.toFixed(1)}% · ${fmtMen(d.estMen)} (${sign}${d.delta.toFixed(1)} pts)`);
    }

    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 11).attr('font-weight', 700).attr('dx', -6);
    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(5).tickFormat((d) => `${d}%`)).selectAll('text').attr('font-size', 10);
  }

  function pickCountries(clade: MajorClade): CountryStat[] {
    if (mode === 'prev') {
      const list = clade.countries.filter((c) => c.prevalence_pct !== null && c.count >= 5);
      const use = list.length >= 6 ? list : clade.countries.filter((c) => c.prevalence_pct !== null && c.count >= 1);
      return [...use].sort((a, b) => (b.prevalence_pct ?? 0) - (a.prevalence_pct ?? 0)).slice(0, 14);
    }
    if (mode === 'pop') {
      return [...clade.countries]
        .filter((c) => c.est_living_men !== null && c.count >= 2 && (includeDiaspora || !c.is_diaspora))
        .sort((a, b) => (b.est_living_men ?? 0) - (a.est_living_men ?? 0))
        .slice(0, 14);
    }
    return [...clade.countries].filter((c) => c.count > 0).sort((a, b) => b.count - a.count).slice(0, 14);
  }

  function renderGeoChart() {
    const clade = cladeMap.get(selectedCladeKey) || data.major_clades[0];
    if (!clade) return;
    if (includeDiasporaWrap) {
      includeDiasporaWrap.hidden = mode !== 'pop';
      includeDiasporaWrap.style.display = mode === 'pop' ? '' : 'none';
    }
    const rows = pickCountries(clade);
    const container = document.getElementById('geo-bar-chart')!;
    container.innerHTML = '';

    if (mode === 'prev') {
      titleEl.textContent = `${clade.label} — Adjusted Share by Country (${clade.global_testers.toLocaleString()} Global Kits)`;
      subEl.innerHTML = 'Adjusted Share = (haplogroup testers in country) &divide; (total FTDNA Y-DNA testers in that country). Whiskers show 95% Wilson CI.';
      if (footEl) footEl.innerHTML = 'Hover any bar for 95% confidence bounds and country testing rate (kits/M). Click any heatmap column above to switch haplogroups.';
    } else if (mode === 'pop') {
      titleEl.textContent = `${clade.label} — Estimated Living Male Carriers (${includeDiaspora ? 'World + Diaspora' : 'Old World & Americas'})`;
      subEl.innerHTML = 'Est. Living Men = Adjusted Share (%) &times; national male population (~50% of UN 2024–25 total population).';
      if (footEl) footEl.innerHTML = 'Populous under-tested nations (China, India, Nigeria, Russia, France, Germany, Iran) carry the vast majority of living carriers.';
    } else {
      titleEl.textContent = `${clade.label} — Raw FTDNA Headcount (${clade.global_known_origin.toLocaleString()} with Listed Country)`;
      subEl.innerHTML = 'Unadjusted kit counts strongly reflect FTDNA testing density (US, UK, Ireland, Sweden, Germany).';
      if (footEl) footEl.innerHTML = 'Switch to Adjusted Share or Est. Living Men to remove testing-rate distortion.';
    }

    if (rows.length === 0) {
      container.innerHTML = '<p class="muted">No country-level denominator data available for this clade.</p>';
      return;
    }

    const showWhiskers = mode === 'prev' || mode === 'pop';
    const W = Math.max(container.clientWidth || 540, 280);
    const rowH = 26;
    const m = { top: showWhiskers ? 24 : 10, right: 126, bottom: 32, left: 126 };
    const H = Math.max(rows.length * rowH + m.top + m.bottom, 220);
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');

    const valOf = (d: CountryStat) => (mode === 'prev' ? d.prevalence_pct ?? 0 : mode === 'pop' ? d.est_living_men ?? 0 : d.count);
    const lowOf = (d: CountryStat) => (mode === 'prev' ? d.prevalence_ci95_low ?? valOf(d) : mode === 'pop' ? d.est_living_men_low ?? valOf(d) : valOf(d));
    const highOf = (d: CountryStat) => (mode === 'prev' ? d.prevalence_ci95_high ?? valOf(d) : mode === 'pop' ? d.est_living_men_high ?? valOf(d) : valOf(d));

    const maxV = d3.max(rows, (d) => (showWhiskers ? highOf(d) : valOf(d))) || 1;
    const x = d3.scaleLinear().domain([0, maxV * 1.08]).nice().range([m.left, W - m.right]);
    const y = d3.scaleBand<string>().domain(rows.map((d) => d.country)).range([m.top, H - m.bottom]).padding(0.24);

    svg.append('g').attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,3').selectAll('line').data(x.ticks(4)).join('line').attr('x1', (d) => x(d)).attr('x2', (d) => x(d)).attr('y1', m.top).attr('y2', H - m.bottom);

    svg
      .append('g')
      .selectAll('rect')
      .data(rows)
      .join('rect')
      .attr('x', m.left)
      .attr('y', (d) => y(d.country)!)
      .attr('width', (d) => Math.max(2, x(valOf(d)) - m.left))
      .attr('height', y.bandwidth())
      .attr('fill', clade.color)
      .attr('fill-opacity', (d) => (d.is_diaspora ? 0.55 : 0.85))
      .attr('rx', 3)
      .on('mousemove', (ev, d) => {
        showTip(
          ev,
          `<strong>${d.country}</strong> &middot; <code>${clade.clade}</code><br/>Adjusted Share: <b>${d.prevalence_pct !== null ? `${d.prevalence_pct.toFixed(2)}%` : '—'}</b><br/>Est. Living Men: <b>${fmtMen(d.est_living_men)}</b><br/>Raw Kits: <b>${d.count.toLocaleString()}</b> / ${d.ftdna_denominator?.toLocaleString() ?? '—'}`,
        );
      })
      .on('mouseleave', hideTip);

    if (showWhiskers) {
      const wg = svg.append('g').attr('stroke', '#0f172a').attr('stroke-width', 1.25).style('pointer-events', 'none');
      wg.selectAll('line.ci').data(rows).join('line').attr('x1', (d) => x(lowOf(d))).attr('x2', (d) => x(highOf(d))).attr('y1', (d) => y(d.country)! + y.bandwidth() / 2).attr('y2', (d) => y(d.country)! + y.bandwidth() / 2);
    }

    svg
      .append('g')
      .selectAll('text')
      .data(rows)
      .join('text')
      .attr('x', (d) => x(showWhiskers ? highOf(d) : valOf(d)) + 6)
      .attr('y', (d) => y(d.country)! + y.bandwidth() / 2 + 4)
      .attr('font-size', 10.2)
      .attr('font-weight', 700)
      .attr('fill', '#0f172a')
      .text((d) => (mode === 'prev' ? `${d.prevalence_pct!.toFixed(1)}% (n=${d.count.toLocaleString()})` : mode === 'pop' ? fmtMen(d.est_living_men) : `${d.count.toLocaleString()}`));

    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).tickSize(0)).selectAll('text').attr('font-size', 11).attr('dx', -6);
    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(4).tickFormat((d) => (mode === 'prev' ? `${d}%` : mode === 'pop' ? fmtAxisMen(Number(d)) : Number(d).toLocaleString()))).selectAll('text').attr('font-size', 10);
  }

  function renderMatrixTable() {
    tableBody.innerHTML = data.major_clades
      .map((c) => {
        const topC = c.countries.find((x) => x.prevalence_pct !== null && x.count >= 5 && !x.is_diaspora);
        return `
          <tr class="clickable" data-clade="${c.clade}">
            <td><span class="clade-tag"><span class="legend-dot" style="background:${c.color}"></span>${c.label}</span><div class="muted" style="font-size:0.74rem;">${c.region_tag}</div></td>
            <td>${fmtYear(c.tmrca_mean)}</td>
            <td><strong>${c.global_testers.toLocaleString()}</strong></td>
            <td>${c.share_of_world_pct.toFixed(1)}%</td>
            <td>${topC ? `${topC.country} (${topC.prevalence_pct!.toFixed(1)}%)` : '—'}</td>
            <td>${c.ancient_count}</td>
            <td><a href="${c.discover_url}" target="_blank" rel="noopener">Discover &nearr;</a>${c.deep_atlas_url ? ` &middot; <a href="${c.deep_atlas_url}" target="_blank" rel="noopener"><strong>Deep Atlas &nearr;</strong></a>` : ''}${lookupSet.has(c.clade) ? ` &middot; <a href="./clade/${encodeURIComponent(c.clade)}/">Clade page</a>` : ''}${onCompare ? ` &middot; <button type="button" class="clade-link-btn" data-compare="${c.clade}">Compare</button>` : ''}</td>
          </tr>`;
      })
      .join('');
    tableBody.querySelectorAll<HTMLTableRowElement>('tr[data-clade]').forEach((tr) => {
      tr.addEventListener('click', (ev) => {
        if ((ev.target as HTMLElement).closest('a, button')) return;
        selectClade(tr.dataset.clade!);
      });
    });
    tableBody.querySelectorAll<HTMLButtonElement>('button[data-compare]').forEach((btn) => {
      btn.addEventListener('click', () => onCompare?.(btn.dataset.compare!));
    });
  }

  function setMode(m: 'prev' | 'pop' | 'raw') {
    mode = m;
    btnPrev.classList.toggle('active', m === 'prev');
    btnPop.classList.toggle('active', m === 'pop');
    btnRaw.classList.toggle('active', m === 'raw');
    renderGeoChart();
  }
  function selectClade(key: string) {
    if (!cladeMap.has(key)) return;
    selectedCladeKey = key;
    selectEl.value = key;
    renderGeoChart();
  }

  btnPrev.addEventListener('click', () => setMode('prev'));
  btnPop.addEventListener('click', () => setMode('pop'));
  btnRaw.addEventListener('click', () => setMode('raw'));
  selectEl.addEventListener('change', () => {
    selectedCladeKey = selectEl.value;
    renderGeoChart();
  });
  includeDiasporaChk?.addEventListener('change', () => {
    includeDiaspora = includeDiasporaChk.checked;
    renderGeoChart();
  });

  renderHeatmap();
  renderBiasChart();
  renderGeoChart();
  renderMatrixTable();

  return {
    selectClade,
    rerender: () => {
      renderHeatmap();
      renderBiasChart();
      renderGeoChart();
    },
  };
}
