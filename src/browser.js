// Script-tag build: exposes window.GhostSelect and enhances [data-ghost-select] elements on load.
import GhostSelect from './index.js';

if (typeof window !== 'undefined') {
  window.GhostSelect = GhostSelect;
  const start = () => { if (document.querySelector('[data-ghost-select]')) GhostSelect.autoInit(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}

export default GhostSelect;
