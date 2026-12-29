let tooltipEl: HTMLElement | null = null;

function getEl(): HTMLElement | null {
  if (!tooltipEl) {
    tooltipEl = document.getElementById('tooltip');
  }
  return tooltipEl;
}

export function showTooltip(clientX: number, clientY: number, html: string): void {
  const el = getEl();
  if (!el) return;
  el.innerHTML = html;
  el.classList.add('visible');
  el.setAttribute('aria-hidden', 'false');

  const rect = el.getBoundingClientRect();
  const pad = 12;
  let left = clientX + 14;
  let top = clientY - rect.height - 12;

  if (left + rect.width + pad > window.innerWidth) {
    left = Math.max(pad, clientX - rect.width - 14);
  }
  if (top < pad) {
    top = Math.min(window.innerHeight - rect.height - pad, clientY + 18);
  }

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
}

export function hideTooltip(): void {
  const el = getEl();
  if (!el) return;
  el.classList.remove('visible');
  el.setAttribute('aria-hidden', 'true');
}
