/**
 * Shared researcher utilities for the 3-Tier Y-DNA Atlas Suite:
 *  - Clean SVG chart export with white backdrop & attribution footer
 *  - RFC-4180 CSV export for Ancient DNA catalogs & clade tables
 *  - URL deep-link sync (?tab=...&clade=...) + 1-click Copy Share Link
 *  - Keyboard shortcuts (/ to search SNPs, Esc to close drawers)
 *  - Academic / forum citation copy button
 */

let toastTimer: number | null = null;

export function showToast(message: string): void {
  let el = document.getElementById('atlas-toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'atlas-toast';
    el.className = 'atlas-toast';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    document.body.appendChild(el);
  }
  el.textContent = message;
  el.classList.add('show');
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    el?.classList.remove('show');
  }, 2400);
}

export async function copyText(text: string, toastMsg: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(toastMsg);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showToast(toastMsg);
  }
}

export function downloadSvg(containerId: string, filename: string, credit = 'Y-DNA Atlas Suite · Data: FTDNA Discover (aggregate)'): void {
  const container = document.getElementById(containerId);
  const svg = container?.querySelector('svg');
  if (!svg) {
    showToast('Chart not rendered yet.');
    return;
  }
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const vb = (clone.getAttribute('viewBox') || '').trim().split(/\s+/).map(Number);
  if (vb.length === 4 && vb.every((n) => Number.isFinite(n))) {
    const [vx, vy, vw, vh] = vb;
    const extraH = 22;
    clone.setAttribute('viewBox', `${vx} ${vy} ${vw} ${vh + extraH}`);
    clone.setAttribute('width', String(Math.round(vw)));
    clone.setAttribute('height', String(Math.round(vh + extraH)));
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', String(vx));
    bg.setAttribute('y', String(vy));
    bg.setAttribute('width', String(vw));
    bg.setAttribute('height', String(vh + extraH));
    bg.setAttribute('fill', '#ffffff');
    clone.insertBefore(bg, clone.firstChild);

    const footer = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    footer.setAttribute('x', String(vx + 12));
    footer.setAttribute('y', String(vy + vh + 14));
    footer.setAttribute('font-family', 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif');
    footer.setAttribute('font-size', '10');
    footer.setAttribute('fill', '#64748b');
    footer.textContent = credit;
    clone.appendChild(footer);
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
  const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.svg') ? filename : `${filename}.svg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Saved ${a.download}`);
}

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? '' : String(v);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => r.map(csvCell).join(','))];
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Saved ${a.download} (${rows.length.toLocaleString()} rows)`);
}

export interface UrlState {
  tab: string | null;
  clade: string | null;
}

export function readUrlState(): UrlState {
  const params = new URLSearchParams(window.location.search);
  return {
    tab: params.get('tab'),
    clade: params.get('clade'),
  };
}

export function syncUrlState(tab: string, clade?: string | null): void {
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('tab', tab);
    if (clade) url.searchParams.set('clade', clade);
    else url.searchParams.delete('clade');
    window.history.replaceState(null, '', url.toString());
  } catch {
    // Ignore history API errors in restricted contexts
  }
}

export function wireShareButton(btnId: string, getState: () => { tab: string; clade?: string | null }): void {
  const btn = document.getElementById(btnId);
  if (!btn) return;
  btn.addEventListener('click', () => {
    const st = getState();
    syncUrlState(st.tab, st.clade);
    void copyText(window.location.href, 'Direct link copied to clipboard!');
  });
}

export function wireKeyboardShortcuts(): void {
  document.addEventListener('keydown', (ev) => {
    const tag = (ev.target as HTMLElement | null)?.tagName || '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
    if (ev.key === '/' && !isTyping && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      const input = document.getElementById('atlas-lookup-input') as HTMLInputElement | null;
      if (input) {
        ev.preventDefault();
        const drawer = document.getElementById('overview-drawer') as HTMLDetailsElement | null;
        if (drawer) drawer.open = true;
        input.focus();
        input.select();
      }
    } else if (ev.key === 'Escape') {
      const glossary = document.getElementById('glossary-panel');
      if (glossary && !glossary.hidden) glossary.hidden = true;
      const results = document.getElementById('atlas-lookup-results');
      if (results && !results.hidden && document.activeElement?.id === 'atlas-lookup-input') {
        results.hidden = true;
      }
    }
  });
}

export function mountSvgExportButton(
  targetChartId: string,
  filename: string,
  credit: string,
  label = '↓ SVG',
): void {
  const chart = document.getElementById(targetChartId);
  const card = chart?.closest('.card');
  if (!card) return;
  let host = card.querySelector('.chart-title-row, .card-head-row, .map-view-strip, .phylo-breadcrumb') as HTMLElement | null;
  if (!host) {
    const h = card.querySelector('h3');
    if (h && h.parentElement) {
      host = document.createElement('div');
      host.className = 'card-head-row';
      h.parentElement.insertBefore(host, h);
      host.appendChild(h);
    }
  }
  if (!host || host.querySelector(`[data-export-svg="${targetChartId}"]`)) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'export-btn';
  if (host.classList.contains('map-view-strip') || host.classList.contains('phylo-breadcrumb')) {
    btn.style.marginLeft = 'auto';
  }
  btn.dataset.exportSvg = targetChartId;
  btn.title = `Download ${filename}.svg`;
  btn.textContent = label;
  btn.addEventListener('click', () => downloadSvg(targetChartId, filename, credit));
  host.appendChild(btn);
}

export function mountCsvExportButton(
  tableId: string,
  filename: string,
  getData: () => { headers: string[]; rows: unknown[][] },
  label = '↓ CSV',
): void {
  const table = document.getElementById(tableId);
  const card = table?.closest('.card');
  if (!card) return;
  let host = card.querySelector('.card-head-row, .chart-title-row') as HTMLElement | null;
  if (!host) {
    const h = card.querySelector('h3');
    if (h && h.parentElement) {
      host = document.createElement('div');
      host.className = 'card-head-row';
      h.parentElement.insertBefore(host, h);
      host.appendChild(h);
    }
  }
  if (!host || host.querySelector(`[data-export-csv="${tableId}"]`)) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'export-btn';
  btn.dataset.exportCsv = tableId;
  btn.title = `Download ${filename}.csv`;
  btn.textContent = label;
  btn.addEventListener('click', () => {
    const { headers, rows } = getData();
    downloadCsv(filename, headers, rows);
  });
  host.appendChild(btn);
}

export function mountCiteButton(citationText: string): void {
  const footerRight = document.querySelector('.footer-right');
  if (!footerRight || footerRight.querySelector('#copy-citation-btn')) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'copy-citation-btn';
  btn.className = 'export-btn';
  btn.textContent = 'Cite Atlas';
  btn.title = 'Copy formatted citation for forum posts or research notes';
  btn.addEventListener('click', () => void copyText(citationText, 'Citation copied to clipboard!'));
  footerRight.insertBefore(btn, footerRight.firstChild);
}
