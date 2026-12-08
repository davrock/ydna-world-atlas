import type { AtlasData, MajorClade } from '../types';
import { fmtYear } from './ltt';
import { fmtMen } from './geoExplorer';

export function initCladeCompareModule(data: AtlasData) {
  const selA = document.getElementById('cmp-select-a') as HTMLSelectElement | null;
  const selB = document.getElementById('cmp-select-b') as HTMLSelectElement | null;
  const outEl = document.getElementById('cmp-output');
  if (!selA || !selB || !outEl) return;

  const map = new Map<string, MajorClade>(data.major_clades.map((c) => [c.clade, c]));
  const optsHtml = data.major_clades
    .map((c) => `<option value="${c.clade}">${c.label} (${c.global_testers.toLocaleString()} kits)</option>`)
    .join('');

  selA.innerHTML = optsHtml;
  selB.innerHTML = optsHtml;
  selA.value = map.has('R-M343') ? 'R-M343' : data.major_clades[0]?.clade;
  selB.value = map.has('R-M420') ? 'R-M420' : data.major_clades[1]?.clade;

  function renderCard(c: MajorClade): string {
    const topCountries = c.countries
      .filter((x) => x.prevalence_pct !== null && x.count >= 5 && !x.is_diaspora)
      .sort((a, b) => (b.prevalence_pct ?? 0) - (a.prevalence_pct ?? 0))
      .slice(0, 6);
    const estOldWorld = c.countries
      .filter((x) => !x.is_diaspora && x.est_living_men !== null)
      .reduce((acc, x) => acc + (x.est_living_men || 0), 0);

    const rows = topCountries
      .map((x) => `<tr><td>${x.country}</td><td><strong>${x.prevalence_pct!.toFixed(1)}%</strong></td><td>${fmtMen(x.est_living_men)}</td><td>${x.count.toLocaleString()}</td></tr>`)
      .join('');

    return `
      <div class="compare-col" style="border-top-color:${c.color};">
        <div class="card-head-row" style="margin:0;">
          <div>
            <h3 style="margin:0;">${c.label}</h3>
            <div class="muted" style="font-size:0.78rem;">${c.region_tag}</div>
          </div>
          <span class="badge-neutral">${c.share_of_world_pct.toFixed(1)}% of FTDNA kits</span>
        </div>
        <div class="compare-stat-grid">
          <div class="compare-stat"><span class="compare-stat-label">Global FTDNA Kits</span><span class="compare-stat-val">${c.global_testers.toLocaleString()}</span></div>
          <div class="compare-stat"><span class="compare-stat-label">TMRCA</span><span class="compare-stat-val">${fmtYear(c.tmrca_mean)}</span></div>
          <div class="compare-stat"><span class="compare-stat-label">Formed &rarr; Bottleneck</span><span class="compare-stat-val">${fmtYear(c.formed_mean)} (${c.bottleneck_yrs !== null ? `${c.bottleneck_yrs.toLocaleString()}y` : '—'})</span></div>
          <div class="compare-stat"><span class="compare-stat-label">Est. Living Men (Modeled)</span><span class="compare-stat-val">${estOldWorld > 0 ? fmtMen(estOldWorld) : '—'}</span></div>
          <div class="compare-stat"><span class="compare-stat-label">Direct Children</span><span class="compare-stat-val">${c.child_count}</span></div>
          <div class="compare-stat"><span class="compare-stat-label">Ancient DNA Burials</span><span class="compare-stat-val">${c.ancient_count}</span></div>
        </div>
        <div>
          <div class="mini-kicker" style="margin-bottom:0.35rem;">Top Homelands (Adjusted Share)</div>
          <table class="data-table"><thead><tr><th>Country</th><th>Adj. Share</th><th>Est. Men</th><th>Kits</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="muted">—</td></tr>'}</tbody></table>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:auto;">
          <a class="btn-ghost" href="${c.discover_url}" target="_blank" rel="noopener">FTDNA Discover &nearr;</a>
          ${c.deep_atlas_url ? `<a class="btn-primary" href="${c.deep_atlas_url}" target="_blank" rel="noopener">Open Deep Atlas &nearr;</a>` : ''}
        </div>
      </div>
    `;
  }

  function render() {
    const a = map.get(selA!.value);
    const b = map.get(selB!.value);
    if (!a || !b) return;
    outEl!.innerHTML = `<div class="compare-grid">${renderCard(a)}${renderCard(b)}</div>`;
  }

  document.querySelectorAll<HTMLButtonElement>('[data-cmp-pair]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const [a, b] = (btn.dataset.cmpPair || '').split('|');
      if (map.has(a) && map.has(b)) {
        selA.value = a;
        selB.value = b;
        render();
      }
    });
  });
  selA.addEventListener('change', render);
  selB.addEventListener('change', render);
  render();
}
