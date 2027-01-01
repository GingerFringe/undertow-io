// Small helpers for the page.
export const $ = id => document.getElementById(id);

/** el('li', 'mine', 'text', child, ...) */
export function el(tag, cls, ...kids) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids.filter(k => k !== null && k !== undefined).map(k => (typeof k === 'number' ? String(k) : k)));
  return e;
}

export function button(cls, label, onclick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.onclick = onclick;
  return b;
}

// The game sets these many times a second, so they only touch the page when something changed.
export const show = (id, on) => {
  const e = $(id);
  if (e.hidden === !!on) e.hidden = !on;
};
export const text = (e, t) => {
  const s = String(t);
  if (e.textContent !== s) e.textContent = s;
};
export const css = (e, k, v) => {
  const c = (e.lastCss ??= {});
  if (c[k] === v) return;
  c[k] = v;
  e.style[k] = v;
};
export const cls = (e, v) => {
  if (e.className !== v) e.className = v;
};

/** 12,345. The browser's own way takes long to get ready, and the page needs this to start. */
export const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const FRESH = 450; // ms
document.addEventListener(
  'click',
  e => {
    const d = e.target.closest?.('dialog');
    if (!d?.opened || performance.now() - d.opened > FRESH) return;
    d.opened = performance.now(); // still hammering away: wait until it stops
    e.preventDefault();
    e.stopPropagation();
  },
  true,
);

/** Open a dialog and call back when it closes, however that happens. */
export function openDialog(id, onclose) {
  const d = $(id);
  if (!d.open) {
    d.showModal();
    // The game opened this one, maybe in the middle of a click or a key press that was meant for the ship.
    if (d.dataset.fixed !== undefined) d.opened = performance.now();
  }
  d.onclose = () => onclose?.();
  d.onclick = e => {
    if (e.target === d && d.dataset.fixed === undefined) d.close(); // a click next to it
  };
  return d;
}

export async function copy(t) {
  try {
    await navigator.clipboard.writeText(t);
    return true;
  } catch {
    return false;
  }
}
