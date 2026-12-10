/**
 * Touch-friendly dialogue window. Shows an NPC name and 1–2 lines, with
 * Next and Close. Esc, the Close button, or a tap on the backdrop
 * dismisses it. Pointer lock is released and movement is blocked while
 * it is open, same as the bag and the phone.
 */

import { getDialogue } from '../data/dialogue.js';
import { requestPointerLock, exitPointerLock } from '../core/pointerLock.js';

const STYLE_ID = 'maple-dialogue-css';

const CSS = `
.dialogue-overlay {
  position: fixed;
  inset: 0;
  z-index: 52;
  display: none;
  align-items: flex-end;
  justify-content: center;
  background: linear-gradient(to top, rgba(8, 12, 16, 0.56) 0%, rgba(8, 12, 16, 0.14) 26%, transparent 52%);
  padding: 16px 18px max(22px, env(safe-area-inset-bottom));
  box-sizing: border-box;
  touch-action: manipulation;
  -webkit-tap-highlight-color: transparent;
}
.dialogue-overlay.is-open { display: flex; }
.dialogue-panel {
  position: relative;
  box-sizing: border-box;
  width: min(620px, 100%);
  background: rgba(16, 20, 25, 0.86);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(206, 224, 212, 0.22);
  border-top: 2px solid rgba(120, 198, 148, 0.65);
  border-radius: 16px;
  padding: 18px 20px 14px;
  color: #f4f6f4;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.42);
  font: 16px/1.5 system-ui, -apple-system, sans-serif;
  animation: dialogue-rise 0.18s ease-out;
}
@keyframes dialogue-rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}
.dialogue-name {
  display: inline-block;
  margin: -30px 0 10px -4px;
  padding: 5px 14px;
  border-radius: 999px;
  background: linear-gradient(135deg, #245c3c, #1b4330);
  border: 1px solid rgba(145, 222, 174, 0.45);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
  color: #eef8f1;
  font: 700 14px/1.2 system-ui, -apple-system, sans-serif;
  letter-spacing: 0.02em;
}
.dialogue-lines {
  margin: 0 0 14px;
  min-height: 2.8em;
  color: #edf1ee;
}
.dialogue-lines p {
  margin: 0 0 8px;
}
.dialogue-lines p:last-child { margin-bottom: 0; }
.dialogue-row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.dialogue-row button {
  box-sizing: border-box;
  min-width: 86px;
  min-height: 40px;
  padding: 8px 16px;
  margin: 0;
  font: 600 14px/1 system-ui, -apple-system, sans-serif;
  color: #e6ece8;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.18);
  border-radius: 10px;
  cursor: pointer;
  touch-action: manipulation;
  transition: background 0.15s ease, transform 0.1s ease;
}
.dialogue-row button:hover, .dialogue-row button:focus {
  background: rgba(255, 255, 255, 0.16);
  outline: none;
}
.dialogue-row button:active {
  transform: scale(0.98);
}
.dialogue-row button:disabled {
  opacity: 0.4;
  cursor: default;
}
.dialogue-next {
  background: linear-gradient(135deg, #268247, #1d6637) !important;
  border-color: rgba(122, 224, 158, 0.55) !important;
  color: #fff !important;
}
`;

function ensureStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function createDialogue({
  container = document.body,
  canvas = null,
  isMobile = false,
  isStarted = null,
  isBlocked = null,
  canOpen = null,
  onBeforeOpen = null,
  getTime = null,
  getWeather = null,
  getExtraPages = null
} = {}) {
  ensureStyles();

  let opened = false;
  let npcId = null;
  let pages = [];
  let name = '';
  let index = 0;

  const overlay = document.createElement('div');
  overlay.className = 'dialogue-overlay';
  overlay.id = 'dialogue';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Dialogue');

  const panel = document.createElement('div');
  panel.className = 'dialogue-panel';

  const nameEl = document.createElement('h3');
  nameEl.className = 'dialogue-name';
  const linesEl = document.createElement('div');
  linesEl.className = 'dialogue-lines';
  const row = document.createElement('div');
  row.className = 'dialogue-row';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'dialogue-close';
  closeBtn.textContent = 'Close';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'dialogue-next';
  nextBtn.textContent = 'Next';
  const actionBtn = document.createElement('button');
  actionBtn.type = 'button';
  actionBtn.className = 'dialogue-next';
  row.append(closeBtn, nextBtn, actionBtn);
  panel.append(nameEl, linesEl, row);
  overlay.appendChild(panel);
  if (container) container.appendChild(overlay);

  function started() {
    return typeof isStarted === 'function' ? !!isStarted() : true;
  }
  function blocked() {
    return typeof isBlocked === 'function' && !!isBlocked();
  }
  function allowedToOpen() {
    if (typeof canOpen === 'function') return !!canOpen();
    return started();
  }
  function mobile() {
    return !!isMobile || (typeof document !== 'undefined' && document.body.classList.contains('mobile'));
  }

  function paint() {
    nameEl.textContent = name;
    linesEl.replaceChildren();
    const page = pages[index];
    const lines = (page && page.lines) || [];
    for (let i = 0; i < lines.length; i++) {
      const p = document.createElement('p');
      p.textContent = lines[i];
      linesEl.appendChild(p);
    }
    const last = index >= pages.length - 1;
    nextBtn.disabled = last;
    nextBtn.setAttribute('aria-disabled', last ? 'true' : 'false');
    nextBtn.hidden = last;
    actionBtn.hidden = !page?.action;
    actionBtn.textContent = page?.action?.label ?? '';
  }

  function open(id, ctx = {}) {
    if (!id) return false;
    if (opened && npcId === id) return true;
    if (!allowedToOpen()) return false;
    if (typeof onBeforeOpen === 'function') onBeforeOpen();
    const time = ctx.time || (typeof getTime === 'function' ? getTime() : null);
    const weather = ctx.weather || (typeof getWeather === 'function' ? getWeather() : null);
    const tree = getDialogue(id, { time, period: time && time.period, weather });
    name = tree.name;
    const extra = getExtraPages?.(id) ?? [];
    // Story characters may speak only through extra pages; no placeholder page then.
    pages = tree.pages && tree.pages.length ? tree.pages.slice() : (extra.length ? [] : [{ lines: ['…'] }]);
    pages.push(...extra);
    index = 0;
    npcId = id;
    opened = true;
    paint();
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    overlay.setAttribute('aria-label', name);
    exitPointerLock();
    window.dispatchEvent(new CustomEvent('dialogue-open', { detail: { id } }));
    return true;
  }

  function close() {
    if (!opened) return;
    opened = false;
    npcId = null;
    pages = [];
    index = 0;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    window.dispatchEvent(new Event('dialogue-close'));
    if (!mobile() && started() && !blocked()) {
      requestPointerLock(canvas);
    }
  }

  function next() {
    if (!opened) return;
    if (index < pages.length - 1) {
      index += 1;
      paint();
    }
  }

  function isOpen() { return opened; }
  function currentNpc() { return npcId; }
  function currentPage() { return index; }

  closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    close();
  });
  nextBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    next();
  });
  actionBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const page = pages[index];
    if (page?.action?.run()) {
      pages[index] = { lines: page.response };
      paint();
      (nextBtn.hidden ? closeBtn : nextBtn).focus();
    }
  });
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  panel.addEventListener('click', (e) => e.stopPropagation());

  function onKey(e) {
    if (!opened) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      if (row.contains(e.target) && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      if (e.repeat) return;
      // On a page with a choice (e.g. a favour), Enter/Space picks it instead of closing.
      if (pages[index]?.action && !actionBtn.hidden) actionBtn.click();
      else if (index < pages.length - 1) next();
      else close();
    }
  }
  document.addEventListener('keydown', onKey);

  window.addEventListener('inventory-open', () => { if (opened) close(); });
  window.addEventListener('phone-open', () => { if (opened) close(); });

  function dispose() {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
  }

  return {
    open,
    close,
    next,
    isOpen,
    currentNpc,
    currentPage,
    element: overlay,
    dispose
  };
}
