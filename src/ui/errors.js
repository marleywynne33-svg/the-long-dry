/**
 * On-screen error panel. Any uncaught error or rejected promise shows a readable panel with the
 * details and a "Copy error" button, so the player can paste it straight into a message.
 */
import { el } from './dom.js';

let panel = null;
let lastText = '';

/**
 * Plain-text report for an error, with version and browser details.
 * @param {unknown} err
 * @param {string} [version]
 * @returns {string}
 */
export function errorReport(err, version = '') {
  const e = /** @type {any} */ (err);
  const msg = e && e.message ? e.message : String(err);
  const stack = e && e.stack ? String(e.stack) : '';
  return [
    'The Long Dry ' + version,
    'Error: ' + msg,
    stack && stack !== msg ? stack : '',
    'Page: ' + location.href,
    'Browser: ' + navigator.userAgent,
    'Time: ' + new Date().toISOString(),
  ].filter(Boolean).join('\n');
}

/**
 * Show the error panel (only the first error is kept on screen; later ones are appended).
 * @param {unknown} err
 * @param {string} [version]
 * @returns {void}
 */
export function showError(err, version) {
  const text = errorReport(err, version);
  console.error(err);
  lastText = lastText ? lastText + '\n\n---\n\n' + text : text;
  const e = /** @type {any} */ (err);
  if (!panel) {
    const pre = el('pre', { class: 'error-details' });
    const status = el('span', { class: 'error-status', role: 'status' });
    const copy = el('button', {
      class: 'btn', onclick: async () => {
        try {
          await navigator.clipboard.writeText(lastText);
          status.textContent = 'Copied. Paste it into your message to Claude.';
        } catch {
          const range = document.createRange();
          range.selectNodeContents(pre);
          const sel = window.getSelection();
          if (sel) { sel.removeAllRanges(); sel.addRange(range); }
          status.textContent = 'Press Ctrl+C to copy the selected text.';
        }
      },
    }, 'Copy error');
    const close = el('button', { class: 'btn btn-quiet', onclick: () => { panel.remove(); panel = null; lastText = ''; } }, 'Close');
    panel = el('div', { class: 'error-panel', role: 'alertdialog', 'aria-label': 'Error' },
      el('h2', {}, 'Something went wrong'),
      el('p', { class: 'error-msg' }),
      el('p', {}, 'The game hit a problem it could not recover from. Copy the details below and send them along.'),
      pre,
      el('div', { class: 'error-actions' }, copy, close, status));
    document.body.appendChild(panel);
  }
  panel.querySelector('.error-msg').textContent = e && e.message ? e.message : String(err);
  panel.querySelector('pre').textContent = lastText;
}

/**
 * Catch everything that escapes: window errors and unhandled promise rejections.
 * @param {() => string} getVersion
 * @param {(err: unknown) => void} [also] extra hook (stop the loop, record for tests)
 * @returns {void}
 */
export function installErrorPanel(getVersion, also) {
  window.addEventListener('error', (ev) => {
    const err = ev.error || new Error(ev.message + ' (' + ev.filename + ':' + ev.lineno + ')');
    if (also) also(err);
    showError(err, getVersion());
  });
  window.addEventListener('unhandledrejection', (ev) => {
    if (also) also(ev.reason);
    showError(ev.reason, getVersion());
  });
}
