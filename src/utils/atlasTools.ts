/**
 * Shared navigation & citation utilities for the 3-Tier Y-DNA Atlas Suite:
 *  - URL deep-link sync (?tab=...&clade=...) + 1-click Copy Share Link
 *  - Keyboard shortcuts (/ to search SNPs, Esc to close drawers)
 *  - Academic / forum citation copy button crediting FTDNA Discover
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
