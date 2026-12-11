// Visible fake pointer for CDP-driven clicks. CDP input events do not move the real
// macOS cursor, so without this the recording shows clicks happening "by themselves".
// Built with DOM APIs only (no innerHTML) so it works on Trusted Types / strict CSP pages.

const INSTALL = `(() => {
  if (window.__agentCursor) return;
  const NS = 'http://www.w3.org/2000/svg';
  let el = null;
  function build() {
    if (el && el.isConnected) return false;
    const root = document.body || document.documentElement;
    if (!root) return false;
    el = document.createElement('div');
    el.id = '__agent_cursor';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, { position: 'fixed', left: '-100px', top: '-100px', width: '26px', height: '26px',
      zIndex: '2147483647', pointerEvents: 'none', margin: '0', padding: '0', border: '0',
      filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.45))', willChange: 'left, top' });
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('width', '26'); svg.setAttribute('height', '26'); svg.setAttribute('viewBox', '0 0 26 26');
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', 'M2 2 L2 21 L7.2 16.4 L10.8 24.2 L14.2 22.7 L10.7 15.1 L17.6 15.1 Z');
    path.setAttribute('fill', '#111'); path.setAttribute('stroke', '#fff'); path.setAttribute('stroke-width', '1.6');
    path.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(path); el.appendChild(svg); root.appendChild(el);
    return true;
  }
  window.__agentCursor = {
    hide() { if (el) el.style.opacity = '0'; },
    move(x, y, ms, fromX, fromY) {
      const fresh = build();
      if (!el) return;
      el.style.opacity = '1';
      if (fresh && fromX != null) {
        el.style.transition = 'none';
        el.style.left = (fromX - 2) + 'px'; el.style.top = (fromY - 2) + 'px';
        void el.offsetWidth;
      }
      el.style.transition = 'left ' + ms + 'ms cubic-bezier(.3,.7,.3,1), top ' + ms + 'ms cubic-bezier(.3,.7,.3,1)';
      el.style.left = (x - 2) + 'px'; el.style.top = (y - 2) + 'px';
    },
    ripple(x, y) {
      const root = document.body || document.documentElement;
      if (!root) return;
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'fixed', left: (x - 18) + 'px', top: (y - 18) + 'px', width: '36px', height: '36px',
        borderRadius: '50%', border: '3px solid rgba(255,80,40,.9)', background: 'rgba(255,80,40,.25)',
        zIndex: '2147483646', pointerEvents: 'none', transform: 'scale(.3)', opacity: '1',
        transition: 'transform 450ms ease-out, opacity 450ms ease-out' });
      root.appendChild(r);
      void r.offsetWidth;
      r.style.transform = 'scale(1.4)'; r.style.opacity = '0';
      setTimeout(() => r.remove(), 600);
    },
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => build());
  else build();
})();`;

const lastPos = new WeakMap(); // page -> {x, y}
const installed = new WeakSet();

export async function enableCursor(page) {
  if (installed.has(page)) return;
  installed.add(page);
  await page.evaluateOnNewDocument(INSTALL);
  await page.evaluate(INSTALL).catch(() => {});
  // After a navigation, put the pointer back where it was so it does not vanish.
  page.on('domcontentloaded', () => {
    const p = lastPos.get(page);
    if (p) page.evaluate((x, y) => window.__agentCursor?.move(x, y, 0), p.x, p.y).catch(() => {});
  });
}

/** Animate the fake pointer to (x, y) in viewport CSS pixels and wait for it to arrive. */
export async function moveCursor(page, x, y, ms) {
  await page.evaluate(INSTALL).catch(() => {});
  const from = lastPos.get(page) ?? { x: x - 120, y: y + 80 };
  await page.evaluate((x, y, ms, fx, fy) => window.__agentCursor?.move(x, y, ms, fx, fy), x, y, ms, from.x, from.y);
  lastPos.set(page, { x, y });
  if (ms > 0) await new Promise(r => setTimeout(r, ms + 30));
}

export async function rippleCursor(page, x, y) {
  await page.evaluate((x, y) => window.__agentCursor?.ripple(x, y), x, y).catch(() => {});
}

/** Hide the fake pointer on a surface we are not acting on (each page/popup/panel has its own). */
export async function hideCursor(page) {
  if (!page || page.isClosed()) return;
  await page.evaluate(() => window.__agentCursor?.hide()).catch(() => {});
}
