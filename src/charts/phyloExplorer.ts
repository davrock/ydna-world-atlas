import * as d3 from 'd3';
import type { AtlasData, PhyloNode } from '../types';
import { fmtYear } from './ltt';

type ColorMode = 'branch' | 'era' | 'bottleneck';

function eraColor(tmrca: number | null): string {
  if (tmrca === null) return '#94a3b8';
  if (tmrca <= -20000) return '#7c2d12'; // Paleolithic
  if (tmrca <= -8000) return '#9333ea';  // Mesolithic / Epipaleolithic
  if (tmrca <= -3500) return '#16a34a';  // Neolithic
  if (tmrca <= -1500) return '#d97706';  // Bronze Age
  if (tmrca <= 0) return '#2563eb';      // Iron Age
  return '#475569';                      // Common Era
}

function bottleneckColor(yrs: number | null): string {
  if (yrs === null) return '#cbd5e1';
  if (yrs >= 15000) return '#7f1d1d';
  if (yrs >= 8000) return '#dc2626';
  if (yrs >= 4000) return '#ea580c';
  if (yrs >= 1500) return '#f59e0b';
  if (yrs >= 500) return '#3b82f6';
  return '#94a3b8';
}

interface HierarchyDatum extends PhyloNode {
  own_weight: number;
}

export function initPhyloExplorerModule(
  data: AtlasData,
  showTip: (ev: MouseEvent, html: string) => void,
  hideTip: () => void,
  onCompare?: (clade: string) => void,
) {
  const nodes = data.phylogeny.nodes;
  const nodeMap = new Map<string, PhyloNode>(nodes.map((n) => [n.clade, n]));
  const lookupSet = new Set(data.lookup.clades.map((c) => c.clade));

  const directChildrenSum = new Map<string, number>();
  const loadedChildrenCount = new Map<string, number>();
  for (const n of nodes) {
    if (n.parent && nodeMap.has(n.parent)) {
      directChildrenSum.set(n.parent, (directChildrenSum.get(n.parent) || 0) + n.testers);
      loadedChildrenCount.set(n.parent, (loadedChildrenCount.get(n.parent) || 0) + 1);
    }
  }

  const hData: HierarchyDatum[] = nodes.map((n) => {
    const childSum = directChildrenSum.get(n.clade) || 0;
    const loadedCh = loadedChildrenCount.get(n.clade) || 0;
    const own = loadedCh === 0 ? Math.max(1, n.testers) : Math.max(0, n.testers - childSum);
    return { ...n, own_weight: own };
  });

  const root = d3
    .stratify<HierarchyDatum>()
    .id((d) => d.clade)
    .parentId((d) => d.parent)(hData)
    .sum((d) => d.own_weight)
    .sort((a, b) => (b.value || 0) - (a.value || 0));

  const partitionRoot = d3.partition<HierarchyDatum>().size([2 * Math.PI, root.height + 1])(root);
  const allPartNodes = partitionRoot.descendants();
  const partByClade = new Map(allPartNodes.map((p) => [p.data.clade, p]));

  // Start at CT-M168 or F-M89 so all major Eurasian & African haplogroups burst immediately into view!
  let focusNode = partByClade.get('CT-M168') || partByClade.get('F-M89') || partitionRoot;
  let colorMode: ColorMode = 'branch';

  const btnBranch = document.getElementById('phylo-color-branch') as HTMLButtonElement | null;
  const btnEra = document.getElementById('phylo-color-era') as HTMLButtonElement | null;
  const btnBot = document.getElementById('phylo-color-bottleneck') as HTMLButtonElement | null;
  const breadcrumbEl = document.getElementById('phylo-breadcrumb')!;
  const legendEl = document.getElementById('phylo-legend')!;
  const detailEl = document.getElementById('phylo-detail')!;
  const quickZoomEl = document.getElementById('phylo-quick-zoom');

  if (quickZoomEl) {
    const targets = ['A-PR2921', 'CT-M168', 'F-M89', 'R-M207', 'R-M343', 'R-M420', 'I-M170', 'I-M253', 'I-P215', 'J-M304', 'E-M96', 'G-M201', 'N-M231', 'O-M175', 'Q-M242'];
    quickZoomEl.innerHTML =
      `<span class="muted" style="font-size:0.75rem;">Quick zoom:</span> ` +
      targets
        .filter((t) => partByClade.has(t))
        .map((t) => `<button type="button" class="example-chip" data-zoom="${t}">${t}</button>`)
        .join('');
    quickZoomEl.querySelectorAll<HTMLButtonElement>('[data-zoom]').forEach((b) => {
      b.addEventListener('click', () => zoomToClade(b.dataset.zoom!));
    });
  }

  function getFill(n: PhyloNode): string {
    if (colorMode === 'era') return eraColor(n.tmrca_mean);
    if (colorMode === 'bottleneck') return bottleneckColor(n.bottleneck_yrs);
    return n.color;
  }

  function renderLegend() {
    if (colorMode === 'era') {
      legendEl.innerHTML = [
        ['#7c2d12', 'Paleolithic (≤20k BCE)'],
        ['#9333ea', 'Mesolithic (20k–8k BCE)'],
        ['#16a34a', 'Neolithic (8k–3.5k BCE)'],
        ['#d97706', 'Bronze Age (3.5k–1.5k BCE)'],
        ['#2563eb', 'Iron Age (1.5k–1 BCE)'],
        ['#475569', 'Common Era (1 CE+)'],
      ]
        .map(([c, l]) => `<span class="legend-item"><span class="legend-dot" style="background:${c}"></span>${l}</span>`)
        .join('');
    } else if (colorMode === 'bottleneck') {
      legendEl.innerHTML = [
        ['#7f1d1d', '≥15,000 yr sleeper'],
        ['#dc2626', '8,000–14,999 yr'],
        ['#ea580c', '4,000–7,999 yr'],
        ['#f59e0b', '1,500–3,999 yr'],
        ['#3b82f6', '500–1,499 yr'],
        ['#94a3b8', '<500 yr'],
      ]
        .map(([c, l]) => `<span class="legend-item"><span class="legend-dot" style="background:${c}"></span>${l}</span>`)
        .join('');
    } else {
      legendEl.innerHTML = data.ancient.buckets
        .slice(0, 12)
        .map((b) => `<span class="legend-item"><span class="legend-dot" style="background:${b.color}"></span>${b.label.split(' ')[0]}</span>`)
        .join('');
    }
  }

  function renderDetail(n: PhyloNode) {
    const share = ((n.testers / Math.max(1, data.meta.global_world_testers)) * 100).toFixed(2);
    const botLabel =
      n.bottleneck_yrs !== null
        ? `${n.bottleneck_yrs.toLocaleString()} years (${fmtYear(n.formed_mean)} &rarr; ${fmtYear(n.tmrca_mean)})`
        : '—';
    const tier2Btn =
      n.clade === 'R-M343' || n.major_clade === 'R-M343'
        ? '<a class="btn-primary" href="https://davrock.github.io/r1b-macro-atlas/" target="_blank" rel="noopener">Open Tier 2 · Macro R1b Atlas &nearr;</a>'
        : '';

    detailEl.innerHTML = `
      <div class="card-head-row" style="margin-bottom:0.4rem;">
        <h3><code>${n.clade}</code></h3>
        <span class="badge-neutral">${n.testers.toLocaleString()} global kits (${share}%)</span>
      </div>
      <div class="detail-kv">
        <span>Parent Branch</span><span>${n.parent ? `<code>${n.parent}</code>` : 'Root (Y-Adam A-PR2921)'}</span>
        <span>Formed &rarr; TMRCA</span><span><strong>${fmtYear(n.formed_mean)}</strong> &rarr; <strong>${fmtYear(n.tmrca_mean)}</strong></span>
        <span>Bottleneck Span</span><span><strong>${botLabel}</strong></span>
        <span>Defining SNPs</span><span><strong>${n.variants_count}</strong> mutations</span>
        <span>Direct Children</span><span><strong>${n.child_count}</strong>${n.expanded && n.child_count >= 5 ? ' <span class="badge-accent">Major Starburst</span>' : ''}</span>
        <span>Tree Depth</span><span>Level ${n.depth} below A-PR2921</span>
      </div>
      <div style="margin-top:0.65rem;display:flex;gap:0.5rem;flex-wrap:wrap;">
        ${n.parent ? `<button type="button" id="phylo-zoom-parent" class="btn-secondary">&uarr; Zoom Out to ${n.parent}</button>` : ''}
        ${n.clade !== 'A-PR2921' ? '<button type="button" id="phylo-zoom-root" class="btn-ghost">Reset to Y-Adam</button>' : ''}
        ${lookupSet.has(n.clade) ? `<a class="btn-secondary" href="./clade/${encodeURIComponent(n.clade)}/">Clade page</a>` : ''}
        ${onCompare ? '<button type="button" id="phylo-compare-btn" class="btn-ghost">Compare MRCA</button>' : ''}
        ${tier2Btn}
        <a class="btn-ghost" href="${n.discover_url}" target="_blank" rel="noopener">FTDNA Discover &nearr;</a>
      </div>
    `;
    document.getElementById('phylo-zoom-parent')?.addEventListener('click', () => {
      if (n.parent) zoomToClade(n.parent);
    });
    document.getElementById('phylo-zoom-root')?.addEventListener('click', () => zoomToClade('A-PR2921'));
    document.getElementById('phylo-compare-btn')?.addEventListener('click', () => onCompare?.(n.clade));
  }

  function renderBreadcrumb() {
    const chain = focusNode.ancestors().reverse();
    breadcrumbEl.innerHTML = chain
      .map((p, i) =>
        i === chain.length - 1
          ? `<strong><code>${p.data.clade}</code></strong> <span class="muted">(${p.data.testers.toLocaleString()} kits)</span>`
          : `<button type="button" class="crumb-btn" data-clade="${p.data.clade}">${p.data.clade}</button> <span class="muted">&rsaquo;</span> `,
      )
      .join('');
    breadcrumbEl.querySelectorAll<HTMLButtonElement>('.crumb-btn').forEach((b) => {
      b.addEventListener('click', () => {
        if (b.dataset.clade) zoomToClade(b.dataset.clade);
      });
    });
  }

  function renderSunburst() {
    const container = document.getElementById('phylo-sunburst')!;
    container.innerHTML = '';
    const size = Math.min(Math.max(container.clientWidth || 500, 280), 540);
    const radius = size / 2;
    const maxVisibleRings = 7;
    const innerR = radius * 0.19;
    const ringW = (radius - innerR - 8) / maxVisibleRings;

    const svg = d3
      .select(container)
      .append('svg')
      .attr('viewBox', `${-radius} ${-radius} ${size} ${size}`)
      .style('width', '100%')
      .style('max-width', `${size}px`)
      .style('height', 'auto')
      .style('display', 'block')
      .style('margin', '0 auto');

    const x0F = focusNode.x0;
    const x1F = focusNode.x1;
    const y0F = focusNode.y0;
    const spanX = Math.max(1e-6, x1F - x0F);

    const visible = focusNode.descendants().filter((d) => {
      if (d === focusNode) return false;
      const relDepth = d.depth - focusNode.depth;
      return relDepth >= 1 && relDepth <= maxVisibleRings && d.x1 > d.x0;
    });

    const arc = d3
      .arc<d3.HierarchyRectangularNode<HierarchyDatum>>()
      .startAngle((d) => Math.max(0, Math.min(2 * Math.PI, ((d.x0 - x0F) / spanX) * 2 * Math.PI)))
      .endAngle((d) => Math.max(0, Math.min(2 * Math.PI, ((d.x1 - x0F) / spanX) * 2 * Math.PI)))
      .padAngle((d) => Math.min((((d.x1 - d.x0) / spanX) * 2 * Math.PI) / 2, 0.004))
      .padRadius(innerR)
      .innerRadius((d) => innerR + (d.y0 - y0F - 1) * ringW)
      .outerRadius((d) => Math.max(innerR, innerR + (d.y1 - y0F - 1) * ringW - 1.5));

    svg
      .append('g')
      .selectAll('path')
      .data(visible)
      .join('path')
      .attr('d', arc)
      .attr('fill', (d) => {
        const base = getFill(d.data);
        if (colorMode === 'branch' && (base === '#475569' || base === '#64748b')) {
          const rel = Math.min(5, Math.max(0, d.depth - focusNode.depth - 1));
          const steps = ['#9aa5b1', '#8795a4', '#758496', '#64748b', '#52606d', '#3e4c59'];
          return steps[rel];
        }
        return base;
      })
      .attr('fill-opacity', (d) => Math.max(0.62, 0.94 - (d.depth - focusNode.depth - 1) * 0.05))
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 0.8)
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        if ((loadedChildrenCount.get(d.data.clade) || 0) > 0) zoomToClade(d.data.clade);
        else renderDetail(d.data);
      })
      .on('mousemove', (ev, d) => {
        const n = d.data;
        showTip(
          ev,
          `<strong><code>${n.clade}</code></strong> (${n.testers.toLocaleString()} kits)<br/>Formed: <b>${fmtYear(n.formed_mean)}</b> &rarr; TMRCA: <b>${fmtYear(n.tmrca_mean)}</b><br/>Bottleneck: <b>${n.bottleneck_yrs !== null ? `${n.bottleneck_yrs.toLocaleString()} yrs` : '—'}</b> &bull; ${n.child_count} children`,
        );
      })
      .on('mouseleave', hideTip);

    // Orient wedge labels tangentially along the arc (so adjacent concentric rings never collide)
    // and only render when the arc length comfortably fits the label text.
    const labelG = svg.append('g').style('pointer-events', 'none');
    for (const d of visible) {
      const a0 = ((d.x0 - x0F) / spanX) * 2 * Math.PI;
      const a1 = ((d.x1 - x0F) / spanX) * 2 * Math.PI;
      const ang = a1 - a0;
      const r = innerR + (d.y0 - y0F - 0.5) * ringW;
      const arcLen = ang * r;
      const txt = d.data.clade;
      const estW = txt.length * 5.1;
      if (arcLen < estW + 8 || ringW < 14) continue;

      const midRad = (a0 + a1) / 2;
      const midDeg = (midRad * 180) / Math.PI - 90;
      // Rotate tangentially; keep text right-side-up on the bottom half of the wheel
      const tx = Math.cos(midRad - Math.PI / 2) * r;
      const ty = Math.sin(midRad - Math.PI / 2) * r;
      let rot = midDeg + 90;
      if (rot > 90 && rot < 270) rot += 180;
      labelG
        .append('text')
        .attr('transform', `translate(${tx.toFixed(1)},${ty.toFixed(1)}) rotate(${rot.toFixed(1)})`)
        .attr('dy', '0.32em')
        .attr('text-anchor', 'middle')
        .attr('font-size', 8.4)
        .attr('font-weight', 700)
        .attr('fill', '#ffffff')
        .attr('paint-order', 'stroke')
        .attr('stroke', 'rgba(15,23,42,0.35)')
        .attr('stroke-width', 2)
        .text(txt);
    }

    const hub = svg
      .append('g')
      .style('cursor', focusNode.parent ? 'pointer' : 'default')
      .on('click', () => {
        if (focusNode.parent) zoomToClade(focusNode.parent.data.clade);
      });
    hub.append('circle').attr('r', innerR - 3).attr('fill', '#ffffff').attr('stroke', '#cbd5e1').attr('stroke-width', 1.5);
    hub.append('text').attr('y', -6).attr('text-anchor', 'middle').attr('font-size', 11).attr('font-weight', 800).attr('fill', '#0f172a').text(focusNode.data.clade);
    hub.append('text').attr('y', 10).attr('text-anchor', 'middle').attr('font-size', 9.2).attr('fill', '#475569').text(`${focusNode.data.testers.toLocaleString()} kits`);
    if (focusNode.parent) hub.append('text').attr('y', 23).attr('text-anchor', 'middle').attr('font-size', 8.5).attr('fill', '#1d4ed8').text('↑ zoom out');
  }

  function renderScatter() {
    const container = document.getElementById('phylo-scatter')!;
    container.innerHTML = '';
    const W = Math.max(container.clientWidth || 460, 280);
    const H = 310;
    const m = { top: 20, right: 24, bottom: 42, left: 56 };
    const pts = nodes.filter((n) => n.bottleneck_yrs !== null && n.testers >= 50 && n.parent !== null);

    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');
    const maxB = d3.max(pts, (d) => d.bottleneck_yrs || 0) || 25000;
    const x = d3.scaleLinear().domain([0, Math.max(25000, maxB * 1.05)]).nice().range([m.left, W - m.right]);
    const y = d3.scaleLog().domain([50, Math.max(750000, d3.max(pts, (d) => d.testers) || 700000)]).range([H - m.bottom, m.top]);

    svg.append('g').attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,3').selectAll('line').data([100, 1000, 10000, 100000]).join('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));

    svg
      .append('g')
      .selectAll('circle')
      .data(pts)
      .join('circle')
      .attr('cx', (d) => x(d.bottleneck_yrs!))
      .attr('cy', (d) => y(d.testers))
      .attr('r', (d) => Math.max(3.2, Math.min(9, 1.8 + Math.log10(d.testers + 1) * 1.05)))
      .attr('fill', (d) => getFill(d))
      .attr('fill-opacity', 0.8)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 0.7)
      .style('cursor', 'pointer')
      .on('click', (_, d) => {
        if ((loadedChildrenCount.get(d.clade) || 0) > 0) zoomToClade(d.clade);
        else renderDetail(d);
      })
      .on('mousemove', (ev, d) => {
        showTip(ev, `<strong><code>${d.clade}</code></strong><br/>Bottleneck: <b>${d.bottleneck_yrs!.toLocaleString()} yrs</b> (${fmtYear(d.formed_mean)} &rarr; ${fmtYear(d.tmrca_mean)})<br/>Global testers: <b>${d.testers.toLocaleString()}</b>`);
      })
      .on('mouseleave', hideTip);

    // Label standout famous bottlenecks cleanly with bounding-box collision avoidance
    const famous = new Set(['I-M253', 'R-M269', 'R-M198', 'J-P58', 'E-V13', 'N-M46', 'Q-M3', 'A-L1098', 'BT-M42', 'G-M201', 'E-M2', 'T-M184']);
    const labelCandidates = pts
      .filter((p) => famous.has(p.clade) || (p.bottleneck_yrs! >= 16000 && p.testers >= 5000))
      .sort((a, b) => {
        const af = famous.has(a.clade) ? 1 : 0;
        const bf = famous.has(b.clade) ? 1 : 0;
        if (af !== bf) return bf - af;
        return b.bottleneck_yrs! * Math.log10(b.testers + 10) - a.bottleneck_yrs! * Math.log10(a.testers + 10);
      });

    const lblG = svg.append('g').style('pointer-events', 'none');
    const placed: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
    for (const d of labelCandidates) {
      const px = x(d.bottleneck_yrs!);
      const py = y(d.testers);
      const txt = d.clade;
      const tw = txt.length * 5.8 + 6;
      const th = 12;
      const offsets: Array<{ dx: number; dy: number; anchor: 'start' | 'end' | 'middle' }> =
        d.bottleneck_yrs! > maxB * 0.72
          ? [
              { dx: -9, dy: 3, anchor: 'end' },
              { dx: 0, dy: -10, anchor: 'middle' },
              { dx: 0, dy: 15, anchor: 'middle' },
            ]
          : [
              { dx: 8, dy: 3, anchor: 'start' },
              { dx: -8, dy: 3, anchor: 'end' },
              { dx: 0, dy: -10, anchor: 'middle' },
              { dx: 0, dy: 15, anchor: 'middle' },
              { dx: 8, dy: -9, anchor: 'start' },
              { dx: 8, dy: 14, anchor: 'start' },
            ];
      for (const o of offsets) {
        const tx = px + o.dx;
        const ty = py + o.dy;
        const x0 = o.anchor === 'start' ? tx : o.anchor === 'end' ? tx - tw : tx - tw / 2;
        const x1 = x0 + tw;
        const y0 = ty - th + 2;
        const y1 = ty + 3;
        if (x0 < m.left + 2 || x1 > W - m.right + 14 || y0 < m.top - 6 || y1 > H - m.bottom - 2) continue;
        const hits = placed.some((b) => !(x1 + 2 < b.x0 || x0 - 2 > b.x1 || y1 + 2 < b.y0 || y0 - 2 > b.y1));
        if (hits) continue;
        placed.push({ x0, x1, y0, y1 });
        lblG
          .append('text')
          .attr('x', tx)
          .attr('y', ty)
          .attr('text-anchor', o.anchor)
          .attr('font-size', 9.4)
          .attr('font-weight', 700)
          .attr('fill', '#0f172a')
          .attr('paint-order', 'stroke')
          .attr('stroke', '#ffffff')
          .attr('stroke-width', 2.6)
          .text(txt);
        break;
      }
    }

    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(5)).selectAll('text').attr('font-size', 10);
    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).tickValues([100, 1000, 10000, 100000]).tickFormat((d) => Number(d).toLocaleString())).selectAll('text').attr('font-size', 10);
    svg.append('text').attr('x', (m.left + W - m.right) / 2).attr('y', H - 6).attr('text-anchor', 'middle').attr('font-size', 10.5).attr('font-weight', 600).attr('fill', '#475569').text('Unbroken Bottleneck Span (Formed → TMRCA, years)');
    svg.append('text').attr('transform', 'rotate(-90)').attr('x', -(m.top + H - m.bottom) / 2).attr('y', 14).attr('text-anchor', 'middle').attr('font-size', 10.5).attr('font-weight', 600).attr('fill', '#475569').text('Global Testers (log)');
  }

  function renderTables() {
    const sbBody = document.querySelector('#phylo-starburst-table tbody')!;
    sbBody.innerHTML = data.phylogeny.starbursts
      .map((s) => `<tr class="clickable" data-clade="${s.clade}"><td><span class="clade-tag"><span class="legend-dot" style="background:${s.color}"></span>${s.clade}</span></td><td><strong>${s.child_count}</strong> branches</td><td>${fmtYear(s.tmrca_mean)}</td><td>${s.testers.toLocaleString()}</td></tr>`)
      .join('');

    const bnBody = document.querySelector('#phylo-bottleneck-table tbody')!;
    bnBody.innerHTML = data.phylogeny.bottlenecks
      .map((b) => `<tr class="clickable" data-clade="${b.clade}"><td><span class="clade-tag"><span class="legend-dot" style="background:${b.color}"></span>${b.clade}</span></td><td><strong>${b.bottleneck_yrs!.toLocaleString()} yrs</strong></td><td>${fmtYear(b.formed_mean)} &rarr; ${fmtYear(b.tmrca_mean)}</td><td>${b.testers.toLocaleString()}</td></tr>`)
      .join('');

    [sbBody, bnBody].forEach((tb) => {
      tb.querySelectorAll<HTMLTableRowElement>('tr[data-clade]').forEach((tr) => {
        tr.addEventListener('click', () => zoomToClade(tr.dataset.clade!));
      });
    });
  }

  function zoomToClade(cladeKey: string) {
    const target = partByClade.get(cladeKey);
    if (!target) return;
    if ((loadedChildrenCount.get(cladeKey) || 0) > 0) {
      focusNode = target;
      renderBreadcrumb();
      renderSunburst();
    } else if (target.parent) {
      focusNode = target.parent;
      renderBreadcrumb();
      renderSunburst();
    }
    renderDetail(target.data);
  }

  function setColorMode(mode: ColorMode) {
    colorMode = mode;
    btnBranch?.classList.toggle('active', mode === 'branch');
    btnEra?.classList.toggle('active', mode === 'era');
    btnBot?.classList.toggle('active', mode === 'bottleneck');
    renderLegend();
    renderSunburst();
    renderScatter();
  }

  btnBranch?.addEventListener('click', () => setColorMode('branch'));
  btnEra?.addEventListener('click', () => setColorMode('era'));
  btnBot?.addEventListener('click', () => setColorMode('bottleneck'));

  renderLegend();
  renderBreadcrumb();
  renderDetail(focusNode.data);
  renderSunburst();
  renderScatter();
  renderTables();

  return {
    zoomToClade,
    rerender: () => {
      renderSunburst();
      renderScatter();
    },
  };
}
