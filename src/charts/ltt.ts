import * as d3 from 'd3';
import type { AtlasData, LttSeries } from '../types';
import { PALEOCLIMATE_HORIZONS } from '../utils/editorialAtlas';

export function fmtYear(y: number | null): string {
  if (y === null || y === undefined) return '—';
  if (y < 0) return `${Math.abs(Math.round(y)).toLocaleString()} BCE`;
  if (y === 0) return '1 CE';
  return `${Math.round(y)} CE`;
}

type SmoothMode = 'ci' | 'light' | 'raw';
type MetricMode = 'share' | 'splits' | 'rate';

const STACK_KEYS = ['I-P215', 'G-M201', 'J-M172', 'J-M267', 'E-M96', 'O-M175', 'Q-M242', 'C-M216', 'N-M231', 'I-M253', 'R-M420', 'R-M343'];

interface StoryAct {
  id: string;
  num: string;
  title: string;
  rangeLabel: string;
  start: number;
  end: number;
  mapCutoff: number;
  mapBucket: string | null;
  accentColor: string;
  headline: string;
  narrative: string;
  caveat?: string;
}

const STORY_ACTS: StoryAct[] = [
  {
    id: 'act1',
    num: 'Act I',
    title: 'Post-Ice Age Hunters',
    rangeLabel: '12000–6600 BCE',
    start: -12000,
    end: -6600,
    mapCutoff: -6600,
    mapBucket: 'I-P215',
    accentColor: '#0D9488',
    headline: 'Hunter-gatherers & early Holocene founders (I2, E, J, O, Q, C)',
    narrative:
      'As Ice Age glaciers retreat, <strong>I2</strong> anchors Mesolithic Europe, <strong>E</strong> &amp; <strong>J</strong> diversify across North Africa and the Fertile Crescent, <strong>O</strong> &amp; <strong>C</strong> branch across East Asia, and <strong>Q</strong> expands through the Americas — while future giants <strong>I1</strong> and <strong>R1b-M269</strong> sit silent in millennia-long bottlenecks.',
  },
  {
    id: 'act2',
    num: 'Act II',
    title: 'Neolithic Farmers',
    rangeLabel: '6400–3600 BCE',
    start: -6400,
    end: -3600,
    mapCutoff: -3600,
    mapBucket: 'G-M201',
    accentColor: '#16A34A',
    headline: 'Agriculture ignites G2a, J2, J1, E-M35 &amp; early O lineages',
    narrative:
      'Farming spreads out of Anatolia and the Fertile Crescent: <strong>G2a</strong> (Ötzi the Iceman’s lineage), <strong>J2</strong>, <strong>J1</strong>, and <strong>E1b1b</strong> expand across the Mediterranean and Europe alongside East Asian <strong>O</strong> rice/millet farmers — before the Steppe horizon reshapes Eurasia.',
  },
  {
    id: 'act3',
    num: 'Act III',
    title: 'Bronze Age Bottleneck',
    rangeLabel: '3400–1800 BCE',
    start: -3400,
    end: -1800,
    mapCutoff: -1800,
    mapBucket: 'R-M343',
    accentColor: '#2563EB',
    headline: 'The Great Steppe Explosion: R1b, R1a, I1 &amp; N erupt simultaneously',
    narrative:
      'Humanity’s most dramatic paternal turnover: <strong>R1b</strong> sweeps Western Europe (Bell Beaker), <strong>R1a</strong> sweeps Eastern Europe, the Steppe &amp; South Asia (Corded Ware / Sintashta), <strong>I1</strong> breaks out of its 23,000-year bottleneck in Scandinavia, and <strong>N</strong> expands across Northern Eurasia.',
  },
  {
    id: 'act4',
    num: 'Act IV',
    title: 'Iron Age Realms',
    rangeLabel: '1600–400 BCE',
    start: -1600,
    end: -400,
    mapCutoff: -400,
    mapBucket: 'R-M420',
    accentColor: '#7C3AED',
    headline: 'Regional civilizations consolidate: R1b, R1a, I1, E-V13, J1/J2 &amp; N',
    narrative:
      'After the Bronze Age shockwave, major regional blocks solidify across Eurasia: <strong>R1b</strong> in Atlantic/North Sea/Alpine Europe, <strong>R1a</strong> across Balto-Slavic and Indo-Iranian zones, <strong>I1</strong> in the Nordic Bronze/Iron Age, <strong>E-V13</strong> &amp; <strong>J2</strong> in the Balkans/Mediterranean, and <strong>J1</strong> across Arabia &amp; the Levant.',
  },
  {
    id: 'act5',
    num: 'Act V',
    title: 'Classical &amp; Medieval',
    rangeLabel: '200 BCE–800 CE',
    start: -200,
    end: 800,
    mapCutoff: 800,
    mapBucket: null,
    accentColor: '#0284C7',
    headline: 'Roman, Slavic, Viking &amp; Clan Expansions across Eurasia',
    narrative:
      'Late Antiquity and the Early Middle Ages trigger massive regional founder blooms — including Slavic <strong>I2a-Din</strong> &amp; <strong>R1a-M458/Z280</strong>, Norse/Germanic <strong>I1</strong> &amp; <strong>R1b-U106</strong>, Insular <strong>R1b-L21</strong>, and Arabian <strong>J1-P58</strong>.',
    caveat:
      'Sampling transparency: FTDNA’s testing base is heavily European &amp; North American (~75%+), so global macro counts under-represent populous East Asian (O), South Asian (H/L/R1a-Z93/R2), and African (E-M2) lines compared to their true living populations (see Tab 4’s Living-Men adjustment).',
  },
];

function getCurveValues(s: LttSeries, smooth: SmoothMode, metric: MetricMode, n: number): (number | null)[] {
  if (metric === 'rate') {
    if (smooth === 'light') return s.light_rate_per_100.slice(0, n);
    if (smooth === 'raw') return s.raw_rate_per_100.slice(0, n);
    return s.ci_rate_per_100.slice(0, n);
  }
  if (smooth === 'light') return s.light_smoothed_per_century.slice(0, n);
  if (smooth === 'raw') return s.raw_per_century.slice(0, n);
  return s.ci_smoothed_per_century.slice(0, n);
}

export function initLttModule(
  data: AtlasData,
  showTip: (ev: MouseEvent, html: string) => void,
  hideTip: () => void,
  onJumpAncientEra?: (cutoffYear: number, bucketKey: string | null) => void,
) {
  const pillsEl = document.getElementById('ltt-pills')!;
  const showRawEl = document.getElementById('ltt-show-raw') as HTMLInputElement;
  const showAncEl = document.getElementById('ltt-show-ancient') as HTMLInputElement;
  const showClimateEl = document.getElementById('ltt-show-climate') as HTMLInputElement | null;
  const capEraEl = document.getElementById('ltt-cap-800') as HTMLInputElement;
  const btnCi = document.getElementById('ltt-smooth-ci') as HTMLButtonElement | null;
  const btnLight = document.getElementById('ltt-smooth-light') as HTMLButtonElement | null;
  const btnRaw = document.getElementById('ltt-smooth-raw') as HTMLButtonElement | null;
  const btnMetricShare = document.getElementById('ltt-metric-share') as HTMLButtonElement | null;
  const btnMetricSplits = document.getElementById('ltt-metric-splits') as HTMLButtonElement | null;
  const btnMetricRate = document.getElementById('ltt-metric-rate') as HTMLButtonElement | null;
  const titleEl = document.getElementById('ltt-chart-title');
  const badgeEl = document.getElementById('ltt-mode-badge');
  const nCladesEl = document.getElementById('ltt-n-clades');
  if (nCladesEl) nCladesEl.textContent = String(data.ltt.clades_plotted);

  const actStripEl = document.getElementById('story-act-strip');
  const spotlightEl = document.getElementById('story-spotlight');
  const playStoryBtn = document.getElementById('story-play-btn') as HTMLButtonElement | null;
  const prevStoryBtn = document.getElementById('story-prev-btn') as HTMLButtonElement | null;
  const nextStoryBtn = document.getElementById('story-next-btn') as HTMLButtonElement | null;
  const clearStoryBtn = document.getElementById('story-clear-btn') as HTMLButtonElement | null;

  let smoothMode: SmoothMode = 'ci';
  let metricMode: MetricMode = 'share';
  let activeActIdx: number | null = null;
  let storyTimer: number | null = null;

  const seriesList = Object.values(data.ltt.series).filter((s) => s.clade_count > 0);
  const availableStackKeys = STACK_KEYS.filter((k) => data.ltt.series[k] && data.ltt.series[k].clade_count > 0);
  const activeKeys = new Set<string>(['ALL', ...availableStackKeys]);
  const allS = data.ltt.series['ALL'];

  const actStats = STORY_ACTS.map((act) => {
    const idxs = data.ltt.bins.map((b, i) => (b >= act.start && b <= act.end ? i : -1)).filter((i) => i >= 0);
    const totalRaw = idxs.reduce((acc, i) => acc + allS.raw_per_century[i], 0);
    const ranks = STACK_KEYS.map((key) => {
      const s = data.ltt.series[key];
      if (!s) return { key, label: key, color: '#64748b', raw: 0, sm: 0, pctOfEra: 0 };
      const raw = idxs.reduce((acc, i) => acc + s.raw_per_century[i], 0);
      const sm = idxs.reduce((acc, i) => acc + s.ci_smoothed_per_century[i], 0);
      return { key, label: s.short_label, color: s.color, raw, sm, pctOfEra: totalRaw > 0 ? (raw / totalRaw) * 100 : 0 };
    }).sort((a, b) => b.raw - a.raw || b.sm - a.sm);
    return { act, totalRaw, ranks,
      // Read live: burials arrive after the first render.
      get eraAncientCount() {
        return data.ancient.geocoded.filter((a) => a.year_mean !== null && a.year_mean >= act.start && a.year_mean <= act.end).length;
      },
    };
  });

  function stopStoryPlay() {
    if (storyTimer !== null) {
      window.clearInterval(storyTimer);
      storyTimer = null;
      if (playStoryBtn) playStoryBtn.innerHTML = '&#9654; Play 5-Act Story';
    }
  }

  function renderStoryBoard() {
    if (!actStripEl || !spotlightEl) return;
    actStripEl.innerHTML = actStats
      .map(({ act, totalRaw, ranks }, idx) => {
        const isActive = activeActIdx === idx;
        const top = ranks[0];
        const sumBar = ranks.reduce((a, r) => a + (r.raw > 0 ? r.raw : r.sm), 0) || 1;
        const segs = ranks
          .filter((r) => (r.raw > 0 ? r.raw : r.sm) > 0.4)
          .map((r) => `<span class="act-mini-seg" style="width:${(((r.raw > 0 ? r.raw : r.sm) / sumBar) * 100).toFixed(1)}%;background:${r.color};"></span>`)
          .join('');
        return `
          <button type="button" class="act-card ${isActive ? 'active' : ''}" data-act-idx="${idx}" aria-pressed="${isActive}" style="--act-color:${act.accentColor};">
            <div class="act-kicker"><span>${act.num}</span><span class="act-years">${act.rangeLabel}</span></div>
            <div class="act-title">${act.title}</div>
            <div class="act-leader">Led by <strong>${top.label}</strong> (${top.raw}/${totalRaw} splits)</div>
            <div class="act-mini-stack" aria-hidden="true">${segs}</div>
          </button>`;
      })
      .join('');

    actStripEl.querySelectorAll<HTMLButtonElement>('[data-act-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopStoryPlay();
        const idx = Number(btn.dataset.actIdx);
        activeActIdx = activeActIdx === idx ? null : idx;
        renderStoryBoard();
        render();
      });
    });

    if (clearStoryBtn) clearStoryBtn.hidden = activeActIdx === null;

    if (activeActIdx === null) {
      spotlightEl.hidden = true;
      return;
    }
    spotlightEl.hidden = false;

    const { act, totalRaw, ranks, eraAncientCount } = actStats[activeActIdx];
    const maxRaw = Math.max(1, ranks[0]?.raw || 1);
    const rankHtml = ranks
      .filter((r) => r.raw > 0)
      .slice(0, 6)
      .map(
        (r) => `
        <div class="act-rank-row">
          <span style="font-family:var(--font-mono);font-weight:700;color:${r.color};">${r.label}</span>
          <div class="act-rank-bar-bg"><div class="act-rank-bar-fill" style="width:${((r.raw / maxRaw) * 100).toFixed(1)}%;background:${r.color};"></div></div>
          <span><strong>${r.raw}</strong> <span class="muted">(${r.pctOfEra.toFixed(0)}%)</span></span>
        </div>`,
      )
      .join('');

    spotlightEl.style.setProperty('--act-color', act.accentColor);
    spotlightEl.innerHTML = `
      <div>
        <div class="act-kicker" style="margin-bottom:0.2rem;color:${act.accentColor};">${act.num} &middot; ${act.rangeLabel} &middot; ${totalRaw} macro splits &middot; ${eraAncientCount.toLocaleString()} geocoded burials</div>
        <h4 class="act-spotlight-title">${act.headline}</h4>
        <p class="act-spotlight-copy">${act.narrative}</p>
        ${act.caveat ? `<p class="act-spotlight-caveat">${act.caveat}</p>` : ''}
      </div>
      <div class="act-spotlight-side">
        <div class="mini-kicker">Top Branching Haplogroups in ${act.num}</div>
        <div class="act-rank-list">${rankHtml}</div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;margin-top:0.2rem;">
          <button type="button" class="btn-secondary" id="spotlight-jump-map" style="padding:0.35rem 0.65rem;font-size:0.78rem;">Watch ${act.rangeLabel} on World Ancient Map &rarr;</button>
        </div>
      </div>
    `;
    document.getElementById('spotlight-jump-map')?.addEventListener('click', () => {
      onJumpAncientEra?.(act.mapCutoff, act.mapBucket);
    });
  }

  prevStoryBtn?.addEventListener('click', () => {
    stopStoryPlay();
    activeActIdx = activeActIdx === null ? STORY_ACTS.length - 1 : (activeActIdx - 1 + STORY_ACTS.length) % STORY_ACTS.length;
    renderStoryBoard();
    render();
  });
  nextStoryBtn?.addEventListener('click', () => {
    stopStoryPlay();
    activeActIdx = activeActIdx === null ? 0 : (activeActIdx + 1) % STORY_ACTS.length;
    renderStoryBoard();
    render();
  });
  clearStoryBtn?.addEventListener('click', () => {
    stopStoryPlay();
    activeActIdx = null;
    renderStoryBoard();
    render();
  });
  playStoryBtn?.addEventListener('click', () => {
    if (storyTimer !== null) {
      stopStoryPlay();
      return;
    }
    activeActIdx = 0;
    renderStoryBoard();
    render();
    playStoryBtn.innerHTML = '&#9208; Pause Story';
    storyTimer = window.setInterval(() => {
      if (activeActIdx === null || activeActIdx >= STORY_ACTS.length - 1) {
        stopStoryPlay();
        return;
      }
      activeActIdx += 1;
      renderStoryBoard();
      render();
    }, 3200);
  });

  const pillButtons = new Map<string, HTMLButtonElement>();
  function syncPillStates() {
    const allStackSelected = availableStackKeys.every((k) => activeKeys.has(k));
    for (const [key, btn] of pillButtons.entries()) {
      const isActive = key === 'ALL' && metricMode === 'share' ? allStackSelected : activeKeys.has(key);
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    }
  }

  pillsEl.innerHTML = '';
  for (const s of seriesList) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pill-btn';
    btn.style.setProperty('--chip-color', s.color);
    btn.innerHTML = `<span class="swatch" style="background:${s.color}"></span>${s.short_label} (${s.clade_count})`;
    btn.addEventListener('click', () => {
      if (s.key === 'ALL' && metricMode === 'share') {
        for (const k of availableStackKeys) activeKeys.add(k);
        activeKeys.add('ALL');
      } else if (metricMode === 'share') {
        const currentStackCount = availableStackKeys.filter((k) => activeKeys.has(k)).length;
        if (activeKeys.has(s.key)) {
          if (currentStackCount > 1) activeKeys.delete(s.key);
        } else {
          activeKeys.add(s.key);
        }
      } else {
        if (activeKeys.has(s.key) && activeKeys.size > 1) {
          activeKeys.delete(s.key);
        } else {
          activeKeys.add(s.key);
        }
      }
      syncPillStates();
      render();
    });
    pillButtons.set(s.key, btn);
    pillsEl.appendChild(btn);
  }
  syncPillStates();

  const insightsEl = document.getElementById('ltt-insights')!;
  const mcMap = new Map(data.major_clades.map((c) => [c.clade, c]));
  const i1 = mcMap.get('I-M253');
  const m269 = mcMap.get('R-M269');
  const topPeak = data.ltt.detected_peaks[0];
  insightsEl.innerHTML = `
    <li><strong>The Great Sleeper Bottlenecks:</strong> Before exploding in the Bronze Age, Nordic <code>I1 (I-M253)</code> survived an astonishing <strong>${i1?.bottleneck_yrs?.toLocaleString() ?? '~22,500'}-year unbroken bottleneck</strong> (${fmtYear(i1?.formed_mean ?? -25065)} &rarr; ${fmtYear(i1?.tmrca_mean ?? -2600)}), and Western <code>R1b-M269</code> survived <strong>${m269?.bottleneck_yrs?.toLocaleString() ?? '8,191'} years</strong>.</li>
    <li><strong>Bronze Age Global Super-Peak (${fmtYear(topPeak?.year ?? -2400)}):</strong> Macro diversification peaks at <strong>${topPeak?.smoothed_splits.toFixed(1) ?? '—'}</strong> CI-smoothed splits per 200-yr bin (<strong>${topPeak?.raw_splits ?? '—'}</strong> raw TMRCAs) as <code>R1b</code>, <code>R1a</code>, <code>I1</code>, and <code>N</code> sweep across Eurasia.</li>
    <li><strong>Neolithic vs. Steppe Turnover:</strong> Compare the Mesolithic/Neolithic prominence of <code>I2</code>, <code>G2a</code>, <code>J2</code>, and <code>E</code> (10000–4000 BCE) against the sudden Bronze Age surge of <code>R1b</code> &amp; <code>R1a</code> after 3000 BCE.</li>
    <li><strong>Drill Deeper into R1b &amp; Subclades:</strong> This Tier-1 Atlas maps humankind’s global backbone (<code>A-PR2921</code>). Jump to <a href="https://davrock.github.io/r1b-macro-atlas/" target="_blank" rel="noopener">Tier 2 · Macro R1b</a> or <a href="https://davrock.github.io/r-s1194-atlas/" target="_blank" rel="noopener">Tier 3 · Deep R-S1194</a> for regional &amp; leaf-level resolution.</li>
  `;

  function updateHeaders() {
    if (titleEl) {
      titleEl.textContent =
        metricMode === 'share'
          ? 'Passing the Global Baton — Each Major Haplogroup’s % Share of Macro Branching (12,000 BCE → 800 CE)'
          : metricMode === 'rate'
            ? 'Global Branching Velocity λ(t) — % of Active Macro Lineages Splitting per 200-yr Bin'
            : `New Global Macro Y-DNA Branches Formed per 200 Years (FTDNA Discover v${data.meta.discover_tree_version})`;
    }
    if (badgeEl) {
      if (metricMode === 'share') {
        badgeEl.textContent =
          smoothMode === 'ci'
            ? '100% stacked share · Full 68% CI · Hover to scrub era leaderboard'
            : smoothMode === 'light'
              ? '100% stacked share · 220-yr pulses (CI-stabilized in sparse eras)'
              : 'Exact 200-yr % share · Hatched slots = 0 splits dated to bin';
      } else {
        badgeEl.textContent =
          smoothMode === 'ci'
            ? 'Smoothed by FTDNA full 68% CI'
            : smoothMode === 'light'
              ? 'Light 220-yr Gaussian pulses'
              : 'Exact un-smoothed 200-yr bin counts';
      }
    }
    const rawChip = showRawEl.closest('.toggle-chip, .toggle-row') as HTMLElement | null;
    if (rawChip) rawChip.hidden = metricMode !== 'splits';
    pillsEl.style.opacity = '1';
    syncPillStates();
  }

  function setSmoothMode(mode: SmoothMode) {
    smoothMode = mode;
    btnCi?.classList.toggle('active', mode === 'ci');
    btnLight?.classList.toggle('active', mode === 'light');
    btnRaw?.classList.toggle('active', mode === 'raw');
    updateHeaders();
    render();
  }
  function setMetricMode(mode: MetricMode) {
    metricMode = mode;
    btnMetricShare?.classList.toggle('active', mode === 'share');
    btnMetricSplits?.classList.toggle('active', mode === 'splits');
    btnMetricRate?.classList.toggle('active', mode === 'rate');
    updateHeaders();
    render();
  }

  btnCi?.addEventListener('click', () => setSmoothMode('ci'));
  btnLight?.addEventListener('click', () => setSmoothMode('light'));
  btnRaw?.addEventListener('click', () => setSmoothMode('raw'));
  btnMetricShare?.addEventListener('click', () => setMetricMode('share'));
  btnMetricSplits?.addEventListener('click', () => setMetricMode('splits'));
  btnMetricRate?.addEventListener('click', () => setMetricMode('rate'));

  function render() {
    const maxYear = capEraEl.checked ? 800 : 1400;
    const bins = data.ltt.bins.filter((b) => b <= maxYear);
    const n = bins.length;
    if (metricMode === 'share') renderShareChart(bins, n, showAncEl.checked);
    else renderLineChart(bins, n, showRawEl.checked, showAncEl.checked);
    renderCumChart(bins, n);
  }

  function drawSpotlight(
    svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
    x: d3.ScaleLinear<number, number>,
    m: { top: number; right: number; bottom: number; left: number },
    W: number,
    H: number,
    bins: number[],
  ) {
    if (showClimateEl?.checked) {
      const cg = svg.append('g');
      let lastLabelX = -1e9;
      for (const h of PALEOCLIMATE_HORIZONS) {
        if (h.end < bins[0] || h.start > bins[bins.length - 1]) continue;
        const x0 = x(Math.max(h.start, bins[0]));
        const x1 = x(Math.min(h.end, bins[bins.length - 1]));
        if (x1 <= x0 - 1) continue;
        const bw = Math.max(3, x1 - x0);
        cg.append('rect')
          .attr('x', x0)
          .attr('y', m.top)
          .attr('width', bw)
          .attr('height', H - m.top - m.bottom)
          .attr('fill', h.color)
          .attr('fill-opacity', 0.45)
          .style('cursor', 'help')
          .on('mousemove', (ev) =>
            showTip(ev, `<strong>${h.label}</strong> (${fmtYear(h.start)}–${fmtYear(h.end)})<br/>${h.note}`),
          )
          .on('mouseleave', hideTip);
        cg.append('line')
          .attr('x1', x0)
          .attr('x2', x0)
          .attr('y1', m.top)
          .attr('y2', H - m.bottom)
          .attr('stroke', h.stroke)
          .attr('stroke-width', 1.1)
          .attr('stroke-opacity', 0.55)
          .attr('stroke-dasharray', '3,3')
          .style('pointer-events', 'none');
        const lx = x0 + bw / 2;
        if (lx - lastLabelX >= 78 && lx >= m.left + 32 && lx <= W - m.right - 32) {
          lastLabelX = lx;
          cg.append('text')
            .attr('x', lx)
            .attr('y', m.top + 11)
            .attr('text-anchor', 'middle')
            .attr('font-size', 8.8)
            .attr('font-weight', 700)
            .attr('fill', h.stroke)
            .style('paint-order', 'stroke')
            .attr('stroke', 'rgba(255,255,255,0.88)')
            .attr('stroke-width', 2.6)
            .style('pointer-events', 'none')
            .text(h.shortLabel);
        }
      }
    }
    if (activeActIdx === null) return;
    const act = STORY_ACTS[activeActIdx];
    const x0 = x(Math.max(act.start, bins[0]));
    const x1 = x(Math.min(act.end, bins[bins.length - 1]));
    if (x1 <= x0) return;
    const g = svg.append('g').style('pointer-events', 'none');
    if (x0 > m.left) g.append('rect').attr('x', m.left).attr('y', m.top).attr('width', x0 - m.left).attr('height', H - m.top - m.bottom).attr('fill', '#ffffff').attr('fill-opacity', 0.44);
    if (x1 < W - m.right) g.append('rect').attr('x', x1).attr('y', m.top).attr('width', W - m.right - x1).attr('height', H - m.top - m.bottom).attr('fill', '#ffffff').attr('fill-opacity', 0.44);
    g.append('rect').attr('x', x0).attr('y', m.top).attr('width', x1 - x0).attr('height', H - m.top - m.bottom).attr('fill', 'none').attr('stroke', act.accentColor).attr('stroke-width', 2).attr('stroke-dasharray', '5,3');
    g.append('rect').attr('x', x0).attr('y', m.top).attr('width', x1 - x0).attr('height', 4).attr('fill', act.accentColor);
  }

  function drawAncientRail(
    svg: d3.Selection<SVGSVGElement, unknown, null, undefined>,
    x: d3.ScaleLinear<number, number>,
    m: { top: number; right: number; bottom: number; left: number },
    bins: number[],
    filterByPills: boolean,
  ) {
    const visibleAnc = data.ancient.geocoded.filter(
      (a) =>
        a.year_mean !== null &&
        a.year_mean >= bins[0] &&
        a.year_mean <= bins[bins.length - 1] &&
        (!filterByPills || activeKeys.has(a.major_clade)),
    );
    // Sample evenly if very dense (>700) to keep SVG snappy
    const step = Math.max(1, Math.floor(visibleAnc.length / 650));
    const sampled = visibleAnc.filter((_, i) => i % step === 0);
    svg
      .append('g')
      .selectAll('circle')
      .data(sampled)
      .join('circle')
      .attr('cx', (d) => x(d.year_mean!))
      .attr('cy', (_, i) => m.top - 16 + (i % 3) * 5)
      .attr('r', 3.0)
      .attr('fill', (d) => d.color)
      .attr('fill-opacity', 0.8)
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 0.5)
      .style('cursor', 'pointer')
      .on('mousemove', (ev, d) => {
        showTip(ev, `<strong>${d.name}</strong> (<code>${d.code}</code>)<br/>${fmtYear(d.year_mean)} &bull; <code>${d.haplogroup}</code><br/>${d.site || '—'}, ${d.country || '—'} (${d.culture || '—'})`);
      })
      .on('mouseleave', hideTip);
    svg
      .append('text')
      .attr('x', m.left)
      .attr('y', m.top - 26)
      .attr('font-size', 10)
      .attr('font-weight', 600)
      .attr('fill', '#64748b')
      .text(`Global Ancient DNA rail (${visibleAnc.length.toLocaleString()} dated burials in view)`);
  }

  function renderShareChart(bins: number[], n: number, showAnc: boolean) {
    const container = document.getElementById('ltt-chart')!;
    container.innerHTML = '';
    const W = Math.max(container.clientWidth || 920, 280);
    const H = 395;
    const m = { top: 44, right: 24, bottom: 44, left: 56 };
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');

    const keys = availableStackKeys.filter((k) => activeKeys.has(k));
    const effectiveKeys = keys.length > 0 ? keys : availableStackKeys;
    const binSupport: number[] = [];
    const binRawSum: number[] = [];

    const rows: Record<string, number>[] = bins.map((b, i) => {
      const row: Record<string, number> = { year: b };
      const rawVals: Record<string, number> = {};
      const lightVals: Record<string, number> = {};
      const ciVals: Record<string, number> = {};
      let sumRaw = 0;
      let sumLight = 0;
      let sumCi = 0;

      for (const k of effectiveKeys) {
        const s = data.ltt.series[k];
        rawVals[k] = Math.max(0, s.raw_per_century[i]);
        lightVals[k] = Math.max(0, s.light_smoothed_per_century[i]);
        ciVals[k] = Math.max(0, s.ci_smoothed_per_century[i]);
        sumRaw += rawVals[k];
        sumLight += lightVals[k];
        sumCi += ciVals[k];
      }

      binRawSum.push(sumRaw);
      if (smoothMode === 'raw') {
        binSupport.push(sumRaw);
        for (const k of effectiveKeys) row[k] = sumRaw > 0 ? (rawVals[k] / sumRaw) * 100 : 0;
      } else if (smoothMode === 'light') {
        binSupport.push(sumLight);
        const blend = Math.min(1, sumLight / 2.5);
        for (const k of effectiveKeys) {
          const lShare = sumLight > 0 ? (lightVals[k] / sumLight) * 100 : 0;
          const cShare = sumCi > 0 ? (ciVals[k] / sumCi) * 100 : 0;
          row[k] =
            sumLight > 0 && sumCi > 0
              ? blend * lShare + (1 - blend) * cShare
              : sumLight > 0
                ? lShare
                : cShare;
        }
      } else {
        binSupport.push(sumCi);
        for (const k of effectiveKeys) row[k] = sumCi > 0.001 ? (ciVals[k] / sumCi) * 100 : 0;
      }
      return row;
    });

    const stacked = d3.stack<Record<string, number>>().keys(effectiveKeys)(rows);
    const x = d3.scaleLinear().domain([bins[0], bins[n - 1]]).range([m.left, W - m.right]);
    const y = d3.scaleLinear().domain([0, 100]).range([H - m.bottom, m.top]);

    const defs = svg.append('defs');
    const emptyPat = defs
      .append('pattern')
      .attr('id', 'world-ltt-empty-slot-hatch')
      .attr('width', 8)
      .attr('height', 8)
      .attr('patternUnits', 'userSpaceOnUse')
      .attr('patternTransform', 'rotate(45)');
    emptyPat.append('rect').attr('width', 8).attr('height', 8).attr('fill', '#f8fafc');
    emptyPat.append('line').attr('x1', 0).attr('y1', 0).attr('x2', 0).attr('y2', 8).attr('stroke', '#e2e8f0').attr('stroke-width', 2);

    svg
      .append('rect')
      .attr('x', m.left)
      .attr('y', m.top)
      .attr('width', W - m.left - m.right)
      .attr('height', H - m.top - m.bottom)
      .attr('fill', '#f8fafc');

    if (smoothMode === 'raw') {
      const stepPx = (W - m.left - m.right) / Math.max(1, n - 1);
      const barBounds = bins.map((b, i) => {
        const x0 = i === 0 ? m.left : x(b) - stepPx / 2 + 0.5;
        const x1 = i === n - 1 ? W - m.right : x(b) + stepPx / 2 - 0.5;
        return { x0, w: Math.max(2, x1 - x0) };
      });
      const emptyG = svg.append('g');
      for (let i = 0; i < n; i++) {
        if (binRawSum[i] === 0) {
          emptyG
            .append('rect')
            .attr('x', barBounds[i].x0)
            .attr('y', m.top)
            .attr('width', barBounds[i].w)
            .attr('height', H - m.top - m.bottom)
            .attr('fill', 'url(#world-ltt-empty-slot-hatch)')
            .attr('stroke', '#e2e8f0')
            .attr('stroke-width', 0.5);
        }
      }
      const barsG = svg.append('g');
      for (const layer of stacked) {
        const col = data.ltt.series[layer.key].color;
        for (let i = 0; i < n; i++) {
          const v0 = layer[i][0];
          const v1 = layer[i][1];
          if (v1 - v0 <= 0.01) continue;
          barsG
            .append('rect')
            .attr('x', barBounds[i].x0)
            .attr('y', y(v1))
            .attr('width', barBounds[i].w)
            .attr('height', Math.max(0.5, y(v0) - y(v1)))
            .attr('fill', col)
            .attr('fill-opacity', 0.8)
            .attr('stroke', '#ffffff')
            .attr('stroke-width', 0.55);
        }
      }
    } else {
      const areaGen = d3
        .area<d3.SeriesPoint<Record<string, number>>>()
        .x((d) => x(d.data.year))
        .y0((d) => y(d[0]))
        .y1((d) => y(d[1]))
        .curve(d3.curveMonotoneX);

      svg
        .append('g')
        .selectAll('path')
        .data(stacked)
        .join('path')
        .attr('d', areaGen)
        .attr('fill', (d) => data.ltt.series[d.key].color)
        .attr('fill-opacity', 0.78)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', 0.65);
    }

    for (const act of STORY_ACTS) {
      const bx = x(act.start);
      if (bx > m.left + 10 && bx < W - m.right - 10) {
        svg.append('line').attr('x1', bx).attr('x2', bx).attr('y1', m.top).attr('y2', H - m.bottom).attr('stroke', 'rgba(255,255,255,0.45)').attr('stroke-dasharray', '3,3').style('pointer-events', 'none');
      }
    }

    const labelG = svg.append('g').style('pointer-events', 'none');
    const padEdge = Math.min(4, Math.floor(bins.length / 10));
    const minSupport = smoothMode === 'raw' ? 3 : smoothMode === 'light' ? 2.5 : 0.3;

    type LabelCand = { i: number; thick: number; score: number };
    const layerCands = stacked
      .map((layer) => {
        const cands: LabelCand[] = [];
        for (let i = padEdge; i < layer.length - padEdge; i++) {
          if (binSupport[i] < minSupport) continue;
          const thick = layer[i][1] - layer[i][0];
          if (thick < 11) continue;
          const prevT = i > 0 ? layer[i - 1][1] - layer[i - 1][0] : 0;
          const nextT = i < layer.length - 1 ? layer[i + 1][1] - layer[i + 1][0] : 0;
          const score = thick + 0.35 * Math.min(prevT, nextT);
          cands.push({ i, thick, score });
        }
        cands.sort((a, b) => b.score - a.score);
        return { layer, cands, bestScore: cands[0]?.score ?? 0 };
      })
      .filter((item) => item.cands.length > 0)
      .sort((a, b) => b.bestScore - a.bestScore);

    const placedBoxes: Array<{ x0: number; x1: number; y0: number; y1: number }> = [];
    for (const { layer, cands } of layerCands) {
      const lbl = data.ltt.series[layer.key].short_label;
      for (const c of cands) {
        const pt = layer[c.i];
        const fontSize = c.thick >= 20 ? 11.5 : 9.5;
        const textStr = `${lbl} (${Math.round(c.thick)}%)`;
        const halfW = (textStr.length * fontSize * 0.58) / 2 + 7;
        const halfH = fontSize * 0.72 + 4;
        const cx = Math.max(m.left + halfW + 4, Math.min(W - m.right - halfW - 4, x(pt.data.year)));
        const cy = y((pt[0] + pt[1]) / 2);
        if (cy - halfH < m.top + 2 || cy + halfH > H - m.bottom - 2) continue;
        const box = { x0: cx - halfW, x1: cx + halfW, y0: cy - halfH, y1: cy + halfH };
        const collides = placedBoxes.some(
          (b) => !(box.x1 < b.x0 || box.x0 > b.x1 || box.y1 < b.y0 || box.y0 > b.y1),
        );
        if (collides) continue;
        placedBoxes.push(box);
        labelG
          .append('text')
          .attr('x', cx)
          .attr('y', cy + 4)
          .attr('text-anchor', 'middle')
          .attr('font-size', fontSize)
          .attr('font-weight', 800)
          .attr('fill', '#ffffff')
          .attr('paint-order', 'stroke')
          .attr('stroke', 'rgba(15,23,42,0.5)')
          .attr('stroke-width', 3)
          .text(textStr);
        break;
      }
    }

    drawSpotlight(svg, x, m, W, H, bins);
    const allStackOn = availableStackKeys.every((k) => activeKeys.has(k));
    if (showAnc) drawAncientRail(svg, x, m, bins, !allStackOn);

    const crosshair = svg.append('line').attr('y1', m.top).attr('y2', H - m.bottom).attr('stroke', '#0f172a').attr('stroke-width', 1.5).attr('stroke-dasharray', '3,2').style('opacity', 0).style('pointer-events', 'none');

    svg
      .append('rect')
      .attr('x', m.left)
      .attr('y', m.top)
      .attr('width', W - m.left - m.right)
      .attr('height', H - m.top - m.bottom)
      .attr('fill', 'transparent')
      .style('cursor', 'crosshair')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        const yr = x.invert(mx);
        const idx = Math.max(0, Math.min(n - 1, Math.round((yr - bins[0]) / 200)));
        const snapYr = bins[idx];
        crosshair.attr('x1', x(snapYr)).attr('x2', x(snapYr)).style('opacity', 1);
        const row = rows[idx];
        const sorted = effectiveKeys
          .map((k) => ({ k, lbl: data.ltt.series[k].short_label, col: data.ltt.series[k].color, pct: row[k], raw: data.ltt.series[k].raw_per_century[idx] }))
          .filter((item) => item.pct >= 2 || item.raw > 0)
          .sort((a, b) => b.pct - a.pct)
          .slice(0, 7);
        const lines = sorted.length
          ? sorted
              .map((r) => `<div style="display:flex;justify-content:space-between;gap:10px;"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${r.col};margin-right:5px;"></span><b>${r.lbl}</b></span><span><b>${r.pct.toFixed(0)}%</b> <span style="opacity:0.75;">(${r.raw} raw)</span></span></div>`)
              .join('')
          : `<div style="opacity:0.78;font-style:italic;">No macro splits dated to this 200-yr bin</div>`;
        showTip(ev, `<div style="margin-bottom:4px;"><strong>${fmtYear(snapYr)} Era</strong> &middot; ${allS.raw_per_century[idx]} raw splits</div>${lines}`);
      })
      .on('mouseleave', () => {
        crosshair.style('opacity', 0);
        hideTip();
      });

    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(W < 520 ? 4 : W < 900 ? 6 : 9).tickFormat((d) => fmtYear(Number(d)))).selectAll('text').attr('font-size', 11).attr('fill', '#475569');
    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d}%`)).selectAll('text').attr('font-size', 11).attr('fill', '#475569');
    svg.append('text').attr('transform', 'rotate(-90)').attr('x', -(m.top + H - m.bottom) / 2).attr('y', 16).attr('text-anchor', 'middle').attr('font-size', 11).attr('font-weight', 600).attr('fill', '#475569').text('% Share of Global Macro Branching');
  }

  function renderLineChart(bins: number[], n: number, showRaw: boolean, showAnc: boolean) {
    const container = document.getElementById('ltt-chart')!;
    container.innerHTML = '';
    const W = Math.max(container.clientWidth || 920, 280);
    const H = 395;
    const m = { top: 44, right: 24, bottom: 44, left: 58 };
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');
    const x = d3.scaleLinear().domain([bins[0], bins[n - 1]]).range([m.left, W - m.right]);
    const activeSeries = seriesList.filter((s) => activeKeys.has(s.key));
    let maxY = 0;
    for (const s of activeSeries) {
      for (const v of getCurveValues(s, smoothMode, metricMode, n)) if (v !== null && v > maxY) maxY = v;
      if (showRaw && metricMode === 'splits' && s.key === 'ALL') maxY = Math.max(maxY, d3.max(s.raw_per_century.slice(0, n)) || 0);
    }
    const y = d3.scaleLinear().domain([0, Math.max(maxY * 1.14, 4)]).nice().range([H - m.bottom, m.top]);

    svg.append('g').attr('stroke', '#e2e8f0').attr('stroke-dasharray', '2,3').selectAll('line').data(y.ticks(5)).join('line').attr('x1', m.left).attr('x2', W - m.right).attr('y1', (d) => y(d)).attr('y2', (d) => y(d));

    if (showRaw && metricMode === 'splits' && activeKeys.has('ALL')) {
      const barW = Math.max(4, (x(bins[1]) - x(bins[0])) * 0.68);
      svg.append('g').selectAll('rect').data(bins.map((b, i) => ({ year: b, raw: allS.raw_per_century[i], sm: allS.ci_smoothed_per_century[i] }))).join('rect').attr('x', (d) => x(d.year) - barW / 2).attr('y', (d) => y(d.raw)).attr('width', barW).attr('height', (d) => Math.max(0, y(0) - y(d.raw))).attr('fill', '#cbd5e1').attr('fill-opacity', 0.65).attr('rx', 1.5);
    }

    const lineGen = d3.line<{ x: number; y: number | null }>().defined((d) => d.y !== null).x((d) => x(d.x)).y((d) => y(d.y!)).curve(smoothMode === 'raw' ? d3.curveLinear : d3.curveMonotoneX);
    for (const s of activeSeries) {
      const vals = getCurveValues(s, smoothMode, metricMode, n);
      const pts = bins.map((b, i) => ({ x: b, y: vals[i] }));
      svg.append('path').datum(pts).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.key === 'ALL' ? 2.8 : 2.1).attr('d', lineGen);
    }

    drawSpotlight(svg, x, m, W, H, bins);
    if (showAnc) drawAncientRail(svg, x, m, bins, !activeKeys.has('ALL'));
    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(W < 520 ? 4 : W < 900 ? 6 : 9).tickFormat((d) => fmtYear(Number(d)))).selectAll('text').attr('font-size', 11).attr('fill', '#475569');
    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => (metricMode === 'rate' ? `${d}%` : String(d)))).selectAll('text').attr('font-size', 11).attr('fill', '#475569');
  }

  function renderCumChart(bins: number[], n: number) {
    const container = document.getElementById('ltt-cum-chart')!;
    container.innerHTML = '';
    const W = Math.max(container.clientWidth || 500, 280);
    const H = 260;
    const m = { top: 18, right: 20, bottom: 34, left: 48 };
    const svg = d3.select(container).append('svg').attr('viewBox', `0 0 ${W} ${H}`).style('width', '100%').style('height', 'auto');
    const activeSeries = seriesList.filter((s) => activeKeys.has(s.key));
    const x = d3.scaleLinear().domain([bins[0], bins[n - 1]]).range([m.left, W - m.right]);
    const maxC = d3.max(activeSeries, (s) => d3.max(s.cumulative_clades.slice(0, n)) || 0) || 10;
    const y = d3.scaleLinear().domain([0, maxC * 1.1]).nice().range([H - m.bottom, m.top]);
    const lineGen = d3.line<{ x: number; y: number }>().x((d) => x(d.x)).y((d) => y(d.y)).curve(d3.curveStepAfter);
    for (const s of activeSeries) {
      svg.append('path').datum(bins.map((b, i) => ({ x: b, y: s.cumulative_clades[i] }))).attr('fill', 'none').attr('stroke', s.color).attr('stroke-width', s.key === 'ALL' ? 2.4 : 1.8).attr('d', lineGen);
    }
    svg.append('g').attr('transform', `translate(0,${H - m.bottom})`).call(d3.axisBottom(x).ticks(W < 420 ? 4 : 6).tickFormat((d) => fmtYear(Number(d)))).selectAll('text').attr('font-size', 10);
    svg.append('g').attr('transform', `translate(${m.left},0)`).call(d3.axisLeft(y).ticks(4)).selectAll('text').attr('font-size', 10);
  }

  showRawEl.addEventListener('change', render);
  showAncEl.addEventListener('change', render);
  showClimateEl?.addEventListener('change', render);
  capEraEl.addEventListener('change', render);

  renderStoryBoard();
  updateHeaders();
  render();

  return {
    rerender: render,
    refreshAncient() {
      renderStoryBoard();
      render();
    },
  };
}
