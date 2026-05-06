/* ── WCAG contrast utilities ── */

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const full = h.length === 3
    ? h.split('').map(c => c + c).join('')
    : h;
  const n = parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function linearize(c) {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function relativeLuminance({ r, g, b }) {
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(hexA, hexB) {
  const L1 = relativeLuminance(hexToRgb(hexA));
  const L2 = relativeLuminance(hexToRgb(hexB));
  const lighter = Math.max(L1, L2);
  const darker  = Math.min(L1, L2);
  return (lighter + 0.05) / (darker + 0.05);
}

function wcagLevel(ratio) {
  if (ratio >= 7)   return 'aaa';
  if (ratio >= 4.5) return 'aa';
  if (ratio >= 3)   return 'large';
  return 'fail';
}

function isValidHex(hex) {
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex);
}

function normalizeHex(raw) {
  const s = raw.trim().replace(/^#?/, '#').toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(s)) {
    return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  }
  return s;
}

/* ── HSV / Hex conversions ── */

function hsvToHex(h, s, v) {
  s /= 100; v /= 100;
  const c = v * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = v - c;
  let r, g, b;
  if      (h < 60)  { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else              { r = c; g = 0; b = x; }
  const toH = n => Math.round((n + m) * 255).toString(16).padStart(2, '0');
  return `#${toH(r)}${toH(g)}${toH(b)}`;
}

function hexToHsv(hex) {
  const { r, g, b } = hexToRgb(hex);
  const rr = r / 255, gg = g / 255, bb = b / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if      (max === rr) h = ((gg - bb) / d % 6 + 6) % 6 * 60;
    else if (max === gg) h = ((bb - rr) / d + 2) * 60;
    else                 h = ((rr - gg) / d + 4) * 60;
  }
  return {
    h: Math.round(h),
    s: max === 0 ? 0 : Math.round(d / max * 100),
    v: Math.round(max * 100),
  };
}

/* ── State ── */

const DEFAULTS = ['#0d0d0d', '#1a1a2e', '#e94560', '#f5f5f5', '#4d9ef5', '#3ecf8e'];
let palette = [...DEFAULTS];

/* ── DOM refs ── */

const colorList    = document.getElementById('color-list');
const btnAdd       = document.getElementById('btn-add-color');
const btnImport    = document.getElementById('btn-import');
const btnExample   = document.getElementById('btn-example');
const btnClear     = document.getElementById('btn-clear');
const gridThead    = document.getElementById('grid-thead');
const gridTbody    = document.getElementById('grid-tbody');
const gridMeta     = document.getElementById('grid-meta');
const modalImport  = document.getElementById('modal-import');
const modalClose   = document.getElementById('modal-close');
const modalCancel  = document.getElementById('modal-cancel');
const modalConfirm = document.getElementById('modal-confirm');
const importInput  = document.getElementById('import-input');

/* ── Custom color picker (singleton) ── */

const pickerEl = document.createElement('div');
pickerEl.className = 'color-picker-popup';
pickerEl.setAttribute('aria-label', 'Selettore colore');
pickerEl.innerHTML = `
  <div class="picker-gradient" id="picker-gradient">
    <div class="picker-cursor" id="picker-cursor"></div>
  </div>
  <input type="range" class="picker-hue" id="picker-hue" min="0" max="359" step="1" value="0">
  <div class="picker-bottom">
    <div class="picker-preview" id="picker-preview"></div>
    <input type="text" class="picker-hex-input" id="picker-hex-input" maxlength="7" spellcheck="false" placeholder="#000000">
  </div>
`;
document.body.appendChild(pickerEl);

const pkGradEl  = pickerEl.querySelector('#picker-gradient');
const pkCursor  = pickerEl.querySelector('#picker-cursor');
const pkHueEl   = pickerEl.querySelector('#picker-hue');
const pkPreview = pickerEl.querySelector('#picker-preview');
const pkHexIn   = pickerEl.querySelector('#picker-hex-input');

let pk = { open: false, chipIndex: -1, h: 0, s: 100, v: 100, dragging: false };

function pkOpen(chipIndex, anchorEl, hex) {
  pk.chipIndex = chipIndex;
  pk.open = true;
  pickerEl.classList.add('is-open');
  pkSetFromHex(hex);
  pkPosition(anchorEl);
}

function pkClose() {
  if (!pk.open) return;
  pk.open = false;
  pk.chipIndex = -1;
  pickerEl.classList.remove('is-open');
}

function pkPosition(anchor) {
  const r  = anchor.getBoundingClientRect();
  const pw = 232, ph = 228;
  let top  = r.bottom + 8;
  let left = r.left;
  if (top  + ph > window.innerHeight - 8) top  = r.top - ph - 8;
  if (left + pw > window.innerWidth  - 8) left = window.innerWidth - pw - 8;
  if (left < 8) left = 8;
  if (top  < 8) top  = 8;
  pickerEl.style.top  = top  + 'px';
  pickerEl.style.left = left + 'px';
}

function pkSetFromHex(hex, keepHue = false) {
  if (!isValidHex(hex)) return;
  const hsv = hexToHsv(hex);
  if (!keepHue) pk.h = hsv.h;
  pk.s = hsv.s;
  pk.v = hsv.v;
  pkUpdateUI();
}

function pkUpdateUI() {
  pkGradEl.style.setProperty('--ph', pk.h);
  pkCursor.style.left = pk.s + '%';
  pkCursor.style.top  = (100 - pk.v) + '%';
  pkHueEl.value = pk.h;
  const hex = hsvToHex(pk.h, pk.s, pk.v);
  pkPreview.style.background = hex;
  pkHexIn.value = hex.toUpperCase();
}

function pkCommit() {
  if (pk.chipIndex < 0) return;
  const hex = hsvToHex(pk.h, pk.s, pk.v);
  palette[pk.chipIndex] = hex;
  const chip = colorList.querySelectorAll('.color-chip')[pk.chipIndex];
  if (chip) {
    chip.querySelector('.chip-swatch').style.background = hex;
    chip.querySelector('.chip-input').value = hex.toUpperCase();
  }
  renderGrid();
}

function pkGradientAt(e) {
  const rect = pkGradEl.getBoundingClientRect();
  const x = Math.max(0, Math.min(1, (e.clientX - rect.left)  / rect.width));
  const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
  pk.s = Math.round(x * 100);
  pk.v = Math.round((1 - y) * 100);
  pkUpdateUI();
  pkCommit();
}

pkGradEl.addEventListener('mousedown', e => {
  pk.dragging = true;
  pkGradientAt(e);
  e.preventDefault();
});
document.addEventListener('mousemove', e => {
  if (pk.dragging) { pkGradientAt(e); e.preventDefault(); }
});
document.addEventListener('mouseup', () => { pk.dragging = false; });

pkGradEl.addEventListener('touchstart', e => {
  pk.dragging = true;
  pkGradientAt(e.touches[0]);
  e.preventDefault();
}, { passive: false });
document.addEventListener('touchmove', e => {
  if (pk.dragging) pkGradientAt(e.touches[0]);
}, { passive: true });
document.addEventListener('touchend', () => { pk.dragging = false; });

pkHueEl.addEventListener('input', () => {
  pk.h = parseInt(pkHueEl.value);
  pkUpdateUI();
  pkCommit();
});

pkHexIn.addEventListener('input', () => {
  const norm = normalizeHex(pkHexIn.value);
  if (isValidHex(norm)) {
    pkSetFromHex(norm, false);
    pkCommit();
  }
});
pkHexIn.addEventListener('blur', () => {
  pkHexIn.value = hsvToHex(pk.h, pk.s, pk.v).toUpperCase();
});

document.addEventListener('click', e => {
  if (!pk.open) return;
  if (!pickerEl.contains(e.target) && !e.target.classList.contains('chip-swatch')) {
    pkClose();
  }
}, true);

/* ── Palette chip rendering ── */

function renderPalette() {
  colorList.innerHTML = '';
  palette.forEach((color, i) => {
    const chip = document.createElement('div');
    chip.className = 'color-chip';

    const swatch = document.createElement('button');
    swatch.type = 'button';
    swatch.className = 'chip-swatch';
    swatch.style.background = color;
    swatch.title = 'Scegli colore';
    swatch.setAttribute('aria-label', `Scegli colore ${i + 1}`);

    const input = document.createElement('input');
    input.type       = 'text';
    input.value      = color.toUpperCase();
    input.className  = 'chip-input';
    input.maxLength  = 7;
    input.spellcheck = false;
    input.setAttribute('aria-label', `Colore ${i + 1} hex`);

    const removeBtn = document.createElement('button');
    removeBtn.type      = 'button';
    removeBtn.className = 'chip-remove';
    removeBtn.innerHTML = '✕';
    removeBtn.title     = 'Rimuovi';
    removeBtn.setAttribute('aria-label', `Rimuovi colore ${color}`);

    swatch.addEventListener('click', e => {
      e.stopPropagation();
      if (pk.open && pk.chipIndex === i) { pkClose(); return; }
      pkOpen(i, swatch, palette[i]);
    });

    input.addEventListener('input', () => {
      const norm = normalizeHex(input.value);
      if (isValidHex(norm)) {
        palette[i] = norm;
        swatch.style.background = norm;
        if (pk.open && pk.chipIndex === i) pkSetFromHex(norm);
        renderGrid();
      }
    });
    input.addEventListener('blur', () => {
      input.value = palette[i].toUpperCase();
    });
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') input.blur();
    });

    removeBtn.addEventListener('click', () => {
      if (pk.open && pk.chipIndex === i) pkClose();
      palette.splice(i, 1);
      renderPalette();
      renderGrid();
    });

    chip.append(swatch, input, removeBtn);
    colorList.appendChild(chip);
  });
}

/* ── Grid rendering ── */

function renderGrid() {
  gridThead.innerHTML = '';
  gridTbody.innerHTML = '';

  const valid = palette.filter(isValidHex);

  if (valid.length < 2) {
    gridTbody.innerHTML = `
      <tr><td colspan="99">
        <div class="empty-state">
          <span class="empty-state-icon">◑</span>
          Aggiungi almeno 2 colori validi per vedere la griglia del contrasto.
        </div>
      </td></tr>`;
    gridMeta.textContent = '';
    return;
  }

  const n = valid.length;
  const pairs = n * n - n;
  const passing = valid.reduce((acc, bg) =>
    acc + valid.filter(fg => fg !== bg && contrastRatio(fg, bg) >= 4.5).length, 0);

  gridMeta.textContent = `${n} colori · ${pairs} combinazioni · ${passing} passano AA`;

  /* thead */
  const headRow = document.createElement('tr');
  const corner = document.createElement('th');
  corner.className = 'grid-corner';
  corner.setAttribute('aria-label', 'Colore testo → / Sfondo ↓');
  headRow.appendChild(corner);

  valid.forEach(fg => {
    const th = document.createElement('th');
    th.className = 'col-header';
    th.innerHTML = `
      <span class="col-header-swatch" style="background:${fg}"></span>
      <span class="col-header-hex">${fg.toUpperCase()}</span>`;
    th.title = `Testo: ${fg}`;
    headRow.appendChild(th);
  });
  gridThead.appendChild(headRow);

  /* tbody */
  valid.forEach(bg => {
    const tr = document.createElement('tr');

    const rowTh = document.createElement('th');
    rowTh.className = 'row-header';
    rowTh.scope = 'row';
    rowTh.innerHTML = `
      <div class="row-header-inner">
        <span class="row-header-swatch" style="background:${bg}"></span>
        <span class="row-header-hex">${bg.toUpperCase()}</span>
      </div>`;
    rowTh.title = `Sfondo: ${bg}`;
    tr.appendChild(rowTh);

    valid.forEach(fg => {
      const td = document.createElement('td');

      if (fg === bg) {
        td.className = 'grid-cell cell-same';
        td.setAttribute('aria-label', 'Stesso colore');
        tr.appendChild(td);
        return;
      }

      const ratio = contrastRatio(fg, bg);
      const level = wcagLevel(ratio);

      td.className = 'grid-cell';
      td.style.background = bg;
      td.setAttribute('aria-label',
        `Testo ${fg} su ${bg}: ${ratio.toFixed(2)}:1 — ${level.toUpperCase()}`);
      td.title = `${ratio.toFixed(2)}:1`;

      const sample = document.createElement('span');
      sample.className = 'cell-sample';
      sample.style.color = fg;
      sample.textContent = 'Aa';

      const ratioEl = document.createElement('span');
      ratioEl.className = 'cell-ratio';
      ratioEl.style.color = fg;
      ratioEl.textContent = ratio.toFixed(2) + ':1';

      const badges = document.createElement('div');
      badges.className = 'cell-badges';

      if (level === 'aaa') {
        badges.appendChild(makeBadge('AAA', 'badge-aaa'));
        badges.appendChild(makeBadge('AA',  'badge-aa'));
      } else if (level === 'aa') {
        badges.appendChild(makeBadge('AA', 'badge-aa'));
      } else if (level === 'large') {
        badges.appendChild(makeBadge('AA Large', 'badge-aa-large'));
      } else {
        badges.appendChild(makeBadge('Fail', 'badge-fail'));
      }

      td.append(sample, ratioEl, badges);
      tr.appendChild(td);
    });

    gridTbody.appendChild(tr);
  });
}

function makeBadge(text, cls) {
  const b = document.createElement('span');
  b.className = `badge ${cls}`;
  b.textContent = text;
  return b;
}

/* ── Event listeners ── */

btnAdd.addEventListener('click', () => {
  palette.push('#888888');
  renderPalette();
  renderGrid();
  const inputs = colorList.querySelectorAll('.chip-input');
  inputs[inputs.length - 1]?.focus();
  inputs[inputs.length - 1]?.select();
});

btnExample.addEventListener('click', () => {
  pkClose();
  palette = [...DEFAULTS];
  renderPalette();
  renderGrid();
});

btnClear.addEventListener('click', () => {
  pkClose();
  palette = [];
  renderPalette();
  renderGrid();
});

btnImport.addEventListener('click', () => {
  importInput.value = '';
  modalImport.hidden = false;
  importInput.focus();
});

function closeModal() { modalImport.hidden = true; }
modalClose.addEventListener('click', closeModal);
modalCancel.addEventListener('click', closeModal);
modalImport.addEventListener('click', e => { if (e.target === modalImport) closeModal(); });

modalConfirm.addEventListener('click', () => {
  const tokens = importInput.value.split(/[\s,;]+/).filter(Boolean);
  const colors = tokens.map(t => normalizeHex(t)).filter(isValidHex);
  if (colors.length) {
    palette = colors.slice(0, 16);
    renderPalette();
    renderGrid();
  }
  closeModal();
});

importInput.addEventListener('keydown', e => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) modalConfirm.click();
  if (e.key === 'Escape') closeModal();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (pk.open) { pkClose(); return; }
    if (!modalImport.hidden) closeModal();
  }
});

/* ── Init ── */
renderPalette();
renderGrid();
