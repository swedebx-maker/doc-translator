/* =====================================================================
   ДВИЖОК ПЕРЕКЛАДУ (працює в браузері)
   PDF / картинки: сторінка рендериться двічі — з текстом (оригінал) і без
   перекладного тексту (фон). Переклад верстається один раз (layout) і з
   цієї ж верстки малюється і попередній перегляд, і векторний PDF.
   PPTX / DOCX: переклад XML на місці + підгонка розмірів з урахуванням
   успадкування стилів (layout/master) і метрик реальних шрифтів.
   ===================================================================== */
(function () {
'use strict';

const VERSION = 'v3';
const CDN = {
  pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.min.mjs',
  pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/legacy/build/pdf.worker.min.mjs',
  pdfCmaps: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/cmaps/',
  pdfFonts: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/standard_fonts/',
  tesseract: 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
  jspdf: 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js',
  pptxPreview: 'https://cdn.jsdelivr.net/npm/pptx-preview@1.0.7/dist/pptx-preview.umd.js',
  docxPreview: 'https://cdn.jsdelivr.net/npm/docx-preview@0.3.3/dist/docx-preview.min.js',
  blob: 'https://esm.sh/@vercel/blob@2.8.2/client'
};
const FONT_BASE = 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/';
const FONT_FILES = {
  sans: { r: 'noto-sans@0.4.2/400Regular/NotoSans_400Regular.ttf', b: 'noto-sans@0.4.2/700Bold/NotoSans_700Bold.ttf',
          i: 'noto-sans@0.4.2/400Regular_Italic/NotoSans_400Regular_Italic.ttf', bi: 'noto-sans@0.4.2/700Bold_Italic/NotoSans_700Bold_Italic.ttf' },
  serif: { r: 'noto-serif@0.4.2/400Regular/NotoSerif_400Regular.ttf', b: 'noto-serif@0.4.2/700Bold/NotoSerif_700Bold.ttf',
           i: 'noto-serif@0.4.2/400Regular_Italic/NotoSerif_400Regular_Italic.ttf', bi: 'noto-serif@0.4.2/700Bold_Italic/NotoSerif_700Bold_Italic.ttf' }
};
// мови, для яких Noto Sans не має гліфів — PDF для них збираємо з картинок
const RASTER_TARGET = /^(AR|ZH|JA|KO|HE|TH)/;
const TARGET_LONG = 2000;
const LETTER = /\p{L}/u;

/* ---------------- мова перекладу ---------------- */
const LANG = { src: 'SV', tgt: 'UK' };
function setLang(src, tgt) { LANG.src = src || ''; LANG.tgt = tgt || 'UK'; }
const TESS = { SV: 'swe', UK: 'ukr', EN: 'eng', RU: 'rus', DE: 'deu', FR: 'fra', ES: 'spa', IT: 'ita', PL: 'pol', FI: 'fin', NB: 'nor', DA: 'dan',
  NL: 'nld', PT: 'por', TR: 'tur', AR: 'ara', CS: 'ces', SK: 'slk', SL: 'slv', HU: 'hun', RO: 'ron', BG: 'bul', EL: 'ell', ET: 'est', LV: 'lav',
  LT: 'lit', ID: 'ind', JA: 'jpn', KO: 'kor', ZH: 'chi_sim' };

/* ---------------- завантаження ---------------- */
const _loaded = {};
function loadScript(src) {
  if (_loaded[src]) return _loaded[src];
  return _loaded[src] = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = src; s.async = true;
    s.onload = () => ok(); s.onerror = () => { delete _loaded[src]; bad(new Error('load ' + src)); };
    document.head.appendChild(s);
  });
}
let _pdfjs = null;
async function getPdfjs() {
  if (_pdfjs) return _pdfjs;
  _pdfjs = await import(CDN.pdfjs);
  _pdfjs.GlobalWorkerOptions.workerSrc = CDN.pdfWorker;
  return _pdfjs;
}

/* ---------------- шрифти для верстки перекладу ---------------- */
const _fontBufs = {};   // 'sans-b' → Promise<ArrayBuffer>
const _faces = {};
function fontKey(fam, bold, italic) { return fam + '-' + (bold ? (italic ? 'bi' : 'b') : (italic ? 'i' : 'r')); }
function fontBuf(fam, v) {
  const k = fam + '-' + v;
  if (!_fontBufs[k]) _fontBufs[k] = fetch(FONT_BASE + FONT_FILES[fam][v]).then(r => { if (!r.ok) throw new Error('font'); return r.arrayBuffer(); })
    .catch(e => { delete _fontBufs[k]; throw e; });
  return _fontBufs[k];
}
async function ensureFont(fam, bold, italic) {
  const v = fontKey(fam, bold, italic).split('-')[1];
  const k = fam + '-' + v;
  if (_faces[k]) return _faces[k];
  return _faces[k] = (async () => {
    try {
      const buf = await fontBuf(fam, v);
      const face = new FontFace('DT ' + fam, buf, { weight: bold ? '700' : '400', style: italic ? 'italic' : 'normal' });
      await face.load(); document.fonts.add(face); return true;
    } catch (e) { console.warn('font', k, e); delete _faces[k]; return false; }
  })();
}
async function ensureFamily(fam) { await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(([b, i]) => ensureFont(fam, !!b, !!i))); }
function fontCss(fam, bold, italic, size) {
  const fb = fam === 'serif' ? '"Noto Serif", Georgia, "Times New Roman", serif' : '"Noto Sans", Arial, Helvetica, sans-serif';
  return `${italic ? 'italic ' : ''}${bold ? '700' : '400'} ${size.toFixed(2)}px "DT ${fam}", ${fb}`;
}

/* вимірювання тексту (без кернінгу — так само, як у jsPDF) */
const _mc = document.createElement('canvas').getContext('2d');
try { _mc.fontKerning = 'none'; } catch (e) {}
let _mcFont = '';
const _mcache = new Map();
function measure(font, text) {
  const key = font + '\u0001' + text;
  let v = _mcache.get(key); if (v !== undefined) return v;
  if (_mcFont !== font) { _mc.font = font; _mcFont = font; }
  v = _mc.measureText(text).width;
  if (_mcache.size > 60000) _mcache.clear();
  _mcache.set(key, v); return v;
}
function wrapText(text, maxW, font) {
  const paras = String(text).split(/\n/);
  const lines = []; let broke = false, widest = 0;
  for (const para of paras) {
    const words = para.split(/\s+/).filter(Boolean); let cur = '';
    if (!words.length) { lines.push(''); continue; }
    for (const w of words) {
      const test = cur ? cur + ' ' + w : w;
      if (measure(font, test) <= maxW || !cur) {
        if (!cur && measure(font, w) > maxW) {
          broke = true; let part = '';
          for (const ch of w) { if (part && measure(font, part + ch) > maxW) { lines.push(part); part = ch; } else part += ch; }
          cur = part; continue;
        }
        cur = test;
      } else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
  }
  for (const l of lines) widest = Math.max(widest, measure(font, l));
  return { lines, broke, widest };
}

/* ---------------- OCR ---------------- */
let _ocr = null, _ocrPsm = null, _ocrLang = null;
async function getOcr(onProgress) {
  const lang = TESS[LANG.src] ? (TESS[LANG.src] === 'eng' ? 'eng' : TESS[LANG.src] + '+eng') : 'eng';
  if (_ocr && _ocrLang !== lang) { try { (await _ocr).terminate(); } catch (e) {} _ocr = null; _ocrPsm = null; }
  if (!_ocr) {
    await loadScript(CDN.tesseract);
    _ocrLang = lang;
    _ocr = Tesseract.createWorker(lang, 1, {
      logger: m => { if (onProgress && m.status && /loading|initializ/.test(m.status)) onProgress(m.progress || 0); }
    });
  }
  return _ocr;
}
async function ocrCanvas(canvas, psm, onProgress) {
  const w = await getOcr(onProgress);
  if (_ocrPsm !== psm) { await w.setParameters({ tessedit_pageseg_mode: String(psm), preserve_interword_spaces: '1' }); _ocrPsm = psm; }
  const { data } = await w.recognize(canvas, {}, { blocks: true, text: false });
  const lines = [];
  (data.blocks || []).forEach(b => (b.paragraphs || []).forEach(p => (p.lines || []).forEach(l => lines.push(l))));
  return lines;
}

/* ---------------- утиліти ---------------- */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function copyCanvas(src) { const c = makeCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; }
function imageStats(img) {
  const c = makeCanvas(48, 48), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data; const bins = new Set(); let white = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] > 235) white++;
    bins.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4));
  }
  freeCanvas(c);
  return { white: white / 2304, bins: bins.size };
}
function rotateCanvas(c, deg) {
  const out = makeCanvas(c.height, c.width), x = out.getContext('2d', { willReadFrequently: true });
  if (deg > 0) { x.translate(out.width, 0); x.rotate(Math.PI / 2); } else { x.translate(0, out.height); x.rotate(-Math.PI / 2); }
  x.drawImage(c, 0, 0); return out;
}
function canvasToBlob(c, type, q) { return new Promise(ok => c.toBlob(b => ok(b), type || 'image/jpeg', q || 0.88)); }
function freeCanvas(c) { if (c) { c.width = 1; c.height = 1; } }
const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const hex = c => '#' + c.slice(0, 3).map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
function median(arr) { const s = arr.slice().sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; }
function interArea(a, b) {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return w > 0 && h > 0 ? w * h : 0;
}
const norm = s => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
async function loadImage(blob) {
  const url = URL.createObjectURL(blob);
  try { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 2000); }
}

/* ---------------- переклад (DeepL через /api/translate) ---------------- */
class QuotaError extends Error {}
async function translateTexts(texts, context, tags) {
  if (!texts.length) return [];
  for (let attempt = 0; ; attempt++) {
    let r;
    try {
      r = await fetch('/api/translate', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts, context, tags: !!tags, source: LANG.src || undefined, target: LANG.tgt }) });
    } catch (e) { if (attempt < 3) { await new Promise(s => setTimeout(s, 1200 * (attempt + 1))); continue; } throw new Error('net'); }
    if (r.status === 456) throw new QuotaError('quota');
    if (r.status === 413 && texts.length > 1) {
      const mid = texts.length >> 1;
      return (await translateTexts(texts.slice(0, mid), context, tags)).concat(await translateTexts(texts.slice(mid), context, tags));
    }
    if (!r.ok) { if (attempt < 2) { await new Promise(s => setTimeout(s, 1500)); continue; } throw new Error('translate ' + r.status); }
    return (await r.json()).translations;
  }
}

/* ---------------- PDF: текст ---------------- */
const BULLETS = /^[•●▪◦■□➢➤►▶✓✔‣⁃\-–]$/;
const SERIF_RE = /serif|times|georgia|garamond|cambria|minion|roman|baskerville|bookman|palatino|caslon|didot|bodoni|century school|charter|merriweather|pt ?serif|lora/i;

function pdfTextItems(tc, vp, pdfjs, page) {
  const items = [];
  for (const it of tc.items) {
    if (!it.str || !it.str.trim()) continue;
    const tx = pdfjs.Util.transform(vp.transform, it.transform);
    if (Math.abs(tx[1]) > 0.01 * Math.abs(tx[0]) || Math.abs(tx[2]) > 0.01 * Math.abs(tx[3])) continue;
    const h = Math.hypot(tx[2], tx[3]); if (h < 4) continue;
    const st = tc.styles[it.fontName] || {};
    const asc = st.ascent || 0.86, desc = st.descent || -0.22;
    let fontName = '', bold = false, italic = false;
    try { const f = page.commonObjs.get(it.fontName); fontName = (f && (f.name || f.loadedName)) || ''; bold = !!(f && (f.bold || f.black)); italic = !!(f && f.italic); } catch (e) {}
    if (/bold|black|heavy|semibold|demi/i.test(fontName)) bold = true;
    if (/italic|oblique/i.test(fontName)) italic = true;
    const serif = (SERIF_RE.test(fontName) && !/sans/i.test(fontName)) || /^serif$/i.test(st.fontFamily || '');
    items.push({ x0: tx[4], x1: tx[4] + it.width * vp.scale, base: tx[5], top: tx[5] - h * asc, bot: tx[5] - h * desc, h, str: it.str, bold, italic, serif });
  }
  return items;
}

function itemsToLines(items) {
  items.sort((a, b) => a.base - b.base || a.x0 - b.x0);
  const clusters = [];
  for (const it of items) {
    const c = clusters[clusters.length - 1];
    if (c && Math.abs(it.base - c.base) < 0.4 * Math.min(it.h, c.h)) c.items.push(it);
    else clusters.push({ base: it.base, h: it.h, items: [it] });
  }
  const lines = [];
  for (const c of clusters) {
    c.items.sort((a, b) => a.x0 - b.x0);
    let cur = null;
    for (const it of c.items) {
      const gap = cur ? it.x0 - cur.x1 : 0;
      if (!cur || gap > Math.max(1.6 * it.h, 1.6 * cur.h)) { cur = { items: [], x0: it.x0, x1: it.x1, top: it.top, bot: it.bot, base: it.base, h: it.h, text: '' }; lines.push(cur); }
      if (cur.items.length) {
        const prev = cur.items[cur.items.length - 1];
        const g = it.x0 - prev.x1;
        if (g > 0.13 * it.h && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' ';
      }
      cur.items.push(it); cur.text += it.str;
      cur.x1 = Math.max(cur.x1, it.x1); cur.top = Math.min(cur.top, it.top); cur.bot = Math.max(cur.bot, it.bot); cur.h = Math.max(cur.h, it.h);
    }
  }
  for (const l of lines) {
    const first = l.items[0];
    if (first && BULLETS.test(first.str.trim()) && l.items.length > 1) {
      l.bullet = true; l.items.shift(); const nf = l.items[0];
      l.x0 = nf.x0; l.text = l.items.map(i => i.str).join('').replace(/^\s+/, '');
      l.top = Math.min(...l.items.map(i => i.top)); l.bot = Math.max(...l.items.map(i => i.bot));
    } else if (/^[•●▪◦■➢►]\s+/.test(l.text)) { l.bulletInline = true; }
    l.text = l.text.replace(/\s+/g, ' ').trim();
    const n = l.items.length;
    l.bold = l.items.filter(i => i.bold).length > n / 2;
    l.italic = l.items.filter(i => i.italic).length > n / 2;
    l.serif = l.items.filter(i => i.serif).length > n / 2;
  }
  return lines.filter(l => l.text);
}

function linesToBlocks(lines, opts) {
  const o = Object.assign({ gap: 0.95, align: 1.2 }, opts || {});
  lines.sort((a, b) => a.top - b.top || a.x0 - b.x0);
  const blocks = [];
  for (const l of lines) {
    let best = null;
    for (const b of blocks) {
      const last = b.lines[b.lines.length - 1];
      const h = Math.max(l.h, last.h);
      const vgap = l.top - last.bot;
      if (vgap < -0.35 * h || vgap > o.gap * h) continue;
      const ratio = l.h / last.h; if (ratio < 0.8 || ratio > 1.25) continue;
      if (l.bold !== last.bold && l.text.length > 3 && last.text.length > 3) continue;
      if (l.bullet || l.bulletInline) continue;
      if (l.x1 < b.x0 || l.x0 > b.x1) continue;
      // нумерований пункт («2. …», «b) …») — новий абзац
      if (/^(\d{1,2}|[a-zA-Z])[.)]\s/.test(l.text) && /^(\d{1,2}|[a-zA-Z])[.)]\s/.test(b.lines[0].text)) continue;
      // новий рядок з великої літери після короткого рядка — окремий напис (підписи на схемах, пункти без маркерів)
      const bw = Math.max(b.x1 - b.x0, l.x1 - l.x0);
      if (/^\p{Lu}/u.test(l.text) && ((last.x1 - last.x0) < 0.72 * bw || !/[.!?:;,\-–]$/.test(last.text))) continue;
      const leftOk = Math.abs(l.x0 - b.x0) < o.align * h;
      const centerOk = Math.abs((l.x0 + l.x1) / 2 - (b.x0 + b.x1) / 2) < o.align * h;
      const rightOk = Math.abs(l.x1 - b.x1) < o.align * h;
      if (!(leftOk || centerOk || rightOk)) continue;
      if (!best || vgap < best.vgap) best = { b, vgap };
    }
    if (best) { const b = best.b; b.lines.push(l); b.x0 = Math.min(b.x0, l.x0); b.x1 = Math.max(b.x1, l.x1); b.y1 = Math.max(b.y1, l.bot); }
    else blocks.push({ lines: [l], x0: l.x0, x1: l.x1, y0: l.top, y1: l.bot });
  }
  for (const b of blocks) {
    const ls = b.lines;
    b.size = median(ls.map(l => l.h));
    b.bold = ls.filter(l => l.bold).length > ls.length / 2;
    b.italic = ls.filter(l => l.italic).length > ls.length / 2;
    b.serif = ls.filter(l => l.serif).length > ls.length / 2;
    b.bullet = !!ls[0].bullet;
    let text = '';
    ls.forEach((l, i) => {
      if (i && /[-‐]$/.test(text) && /^\p{Ll}/u.test(l.text)) text = text.replace(/[-‐]$/, '') + l.text;
      else text += (i ? ' ' : '') + l.text;
    });
    b.text = text;
    b.pitch = ls.length > 1 ? (ls[ls.length - 1].base - ls[0].base) / (ls.length - 1) : b.size * 1.2;
    if (ls.length > 1) {
      const sd = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length); };
      const L = sd(ls.map(l => l.x0)), C = sd(ls.map(l => (l.x0 + l.x1) / 2)), R = sd(ls.map(l => l.x1));
      b.align = (C < L * 0.6 && C < R) ? 'center' : (R < L * 0.6 ? 'right' : 'left');
    } else b.align = 'left';
  }
  return blocks;
}
// заголовок, відцентрований на сторінці — центруємо і переклад
function guessCenter(blocks, W) {
  for (const b of blocks) if (b.lines.length === 1 && b.align === 'left') {
    const cx = (b.x0 + b.x1) / 2;
    if (Math.abs(cx - W / 2) < W * 0.012 && b.x0 > W * 0.12) b.align = 'center';
  }
}

async function pdfImageRects(page, vp, pdfjs) {
  const ops = await page.getOperatorList();
  const O = pdfjs.OPS, U = pdfjs.Util;
  let ctm = [1, 0, 0, 1, 0, 0]; const stack = []; const rects = [];
  for (let i = 0; i < ops.fnArray.length; i++) {
    const fn = ops.fnArray[i], a = ops.argsArray[i];
    if (fn === O.save) stack.push(ctm.slice());
    else if (fn === O.restore) { if (stack.length) ctm = stack.pop(); }
    else if (fn === O.transform) ctm = U.transform(ctm, a);
    else if (fn === O.paintFormXObjectBegin) { stack.push(ctm.slice()); if (a && a[0]) ctm = U.transform(ctm, a[0]); }
    else if (fn === O.paintFormXObjectEnd) { if (stack.length) ctm = stack.pop(); }
    else if (fn === O.paintImageXObject || fn === O.paintInlineImageXObject || fn === O.paintImageXObjectRepeat) {
      const m = U.transform(vp.transform, ctm);
      const pts = [[0, 0], [1, 0], [0, 1], [1, 1]].map(p => U.applyTransform(p, m));
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
      const r = { x0: clamp(Math.min(...xs), 0, vp.width), y0: clamp(Math.min(...ys), 0, vp.height), x1: clamp(Math.max(...xs), 0, vp.width), y1: clamp(Math.max(...ys), 0, vp.height) };
      if (r.x1 - r.x0 > 60 && r.y1 - r.y0 > 40) rects.push(r);
    }
  }
  const out = [];
  rects.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0));
  for (const r of rects) { if (!out.some(o => interArea(o, r) > 0.85 * (r.x1 - r.x0) * (r.y1 - r.y0))) out.push(r); }
  return out.slice(0, 12);
}

/* Рендер сторінки БЕЗ потрібного тексту: pdf.js малює кожен гліф через fillText,
   тому для «фонового» полотна просто не малюємо гліфи всередині рядків, що перекладаються. */
(function patchCanvasText() {
  const P = CanvasRenderingContext2D.prototype;
  const of = P.fillText, os = P.strokeText;
  const hidden = (ctx, x, y) => {
    const f = ctx.__dtHide; if (!f) return false;
    const m = ctx.getTransform();
    return f(m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f);
  };
  P.fillText = function (t, x, y, w) { if (this.__dtHide && hidden(this, x, y)) return; return w === undefined ? of.call(this, t, x, y) : of.call(this, t, x, y, w); };
  P.strokeText = function (t, x, y, w) { if (this.__dtHide && hidden(this, x, y)) return; return w === undefined ? os.call(this, t, x, y) : os.call(this, t, x, y, w); };
})();

// Порівнюємо «з текстом» і «без тексту»: де текст справді зник — беремо його точний колір;
// де не зник (Type3-шрифти, групи прозорості) — позначаємо блок для піксельного стирання.
function checkVectorBlocks(fullD, bgD, W, H, blocks) {
  for (const b of blocks) {
    let area = 0, ink = 0; const px = [];
    for (const l of b.lines) {
      const x0 = clamp(Math.floor(l.x0), 0, W - 1), x1 = clamp(Math.ceil(l.x1), 0, W), y0 = clamp(Math.floor(l.top), 0, H - 1), y1 = clamp(Math.ceil(l.bot), 0, H);
      const st = (x1 - x0) * (y1 - y0) > 400000 ? 2 : 1;
      for (let y = y0; y < y1; y += st) for (let x = x0; x < x1; x += st) {
        const i = (y * W + x) * 4;
        const d = Math.abs(fullD[i] - bgD[i]) + Math.abs(fullD[i + 1] - bgD[i + 1]) + Math.abs(fullD[i + 2] - bgD[i + 2]);
        area++;
        if (d > 60) { ink++; if (px.length < 40000) px.push([d, fullD[i], fullD[i + 1], fullD[i + 2]]); }
      }
    }
    b.needErase = !area || ink / area < 0.006;
    if (!b.needErase) {
      px.sort((a, c) => c[0] - a[0]);
      const top = px.slice(0, Math.max(6, Math.round(px.length * 0.35)));
      b.fg = [1, 2, 3].map(k => median(top.map(p => p[k])));
    }
  }
}

/* ---------------- піксельний аналіз / стирання (для тексту на картинках) ---------------- */
function binarize(c, mode) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += lum[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  const r = Math.max(12, Math.round(Math.max(w, h) / 55)), K = 22;
  const out = makeCanvas(w, h), octx = out.getContext('2d'), img = octx.createImageData(w, h), o = img.data;
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const mean = (I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0]) / ((y1 - y0) * (x1 - x0));
      const v = lum[y * w + x];
      const ink = mode === 'light' ? v > mean + K : v < mean - K;
      const j = (y * w + x) * 4; o[j] = o[j + 1] = o[j + 2] = ink ? 0 : 255; o[j + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}
function lumStats(c) {
  const w = c.width, h = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let s = 0, s2 = 0, n = 0; const step = Math.max(1, Math.floor(Math.sqrt(w * h / 20000))) * 4;
  for (let i = 0; i < d.length; i += step * 4) { const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; s += v; s2 += v * v; n++; }
  const m = s / n; return { mean: m, std: Math.sqrt(Math.max(0, s2 / n - m * m)) };
}

async function ocrRegion(src, r, psm, onOcrLoad) {
  const w = r.x1 - r.x0, h = r.y1 - r.y0;
  const long = Math.max(w, h);
  const k = long < 1300 ? Math.min(2.2, 1600 / long) : 1;
  const c = makeCanvas(w * k, h * k); const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(src, r.x0, r.y0, w, h, 0, 0, c.width, c.height);
  const st = lumStats(c);
  const modes = ['dark']; if (st.std > 30 || st.mean < 170) modes.push('light');
  let raw = [];
  const cd = ctx.getImageData(0, 0, c.width, c.height).data;
  for (const m of modes) {
    const bin = binarize(c, m);
    const bd = bin.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, bin.width, bin.height).data;
    let got = await ocrCanvas(bin, psm, onOcrLoad);
    freeCanvas(bin);
    got = got.filter(l => {
      const bb = l.bbox, W = c.width; let inkS = 0, inkN = 0; const all = [];
      for (let y = Math.max(0, bb.y0); y < Math.min(c.height, bb.y1); y += 2) for (let x = Math.max(0, bb.x0); x < Math.min(W, bb.x1); x += 2) {
        const i = (y * W + x) * 4; const v = cd[i] * 0.3 + cd[i + 1] * 0.59 + cd[i + 2] * 0.11; all.push(v);
        if (bd[i] === 0) { inkS += v; inkN++; }
      }
      if (!inkN || !all.length) return false;
      const med = median(all), ink = inkS / inkN;
      return m === 'light' ? ink - med > 35 : med - ink > 35;
    });
    got.forEach(l => {
      l.mode = m;
      const ws = (l.words || []).filter(wd => wd.confidence > 40 && /[\p{L}\p{N}]/u.test(wd.text));
      if (ws.length) {
        l.text = ws.map(wd => wd.text).join(' ');
        l.bbox = { x0: Math.min(...ws.map(wd => wd.bbox.x0)), y0: Math.min(...ws.map(wd => wd.bbox.y0)), x1: Math.max(...ws.map(wd => wd.bbox.x1)), y1: Math.max(...ws.map(wd => wd.bbox.y1)) };
        l.words = ws;
      }
    });
    raw = raw.concat(got);
  }
  const area = b => Math.max(1, (b.x1 - b.x0) * (b.y1 - b.y0));
  const score = l => (l.confidence / 100) * ((l.text || '').replace(/[^\p{L}\p{N}]/gu, '').length);
  raw = raw.filter(l => l.confidence >= 58);
  raw.sort((a, b) => score(b) - score(a));
  const kept = [];
  for (const l of raw) { if (kept.some(q => interArea(q.bbox, l.bbox) > 0.35 * Math.min(area(q.bbox), area(l.bbox)))) continue; kept.push(l); }
  freeCanvas(c);
  const lines = [];
  for (const l of kept) {
    const text = (l.text || '').replace(/(^|\s)[|¦!lI1]{1,2}(?=\s|$)/g, ' ').replace(/[|¦]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if ((text.match(/\p{L}/gu) || []).length < 2) continue;
    if ((text.match(/[^\p{L}\p{N}\s.,:;!?()\-–%'"’/+&=°€$₂²³]/gu) || []).length > text.length * 0.2) continue;
    const bb = l.bbox;
    const x0 = r.x0 + bb.x0 / k, x1 = r.x0 + bb.x1 / k, y0 = r.y0 + bb.y0 / k, y1 = r.y0 + bb.y1 / k;
    const hh = y1 - y0; if (hh < 7) continue;
    const words = (l.words || []).filter(wd => wd.confidence > 30);
    const base = r.y0 + (words.length ? median(words.map(wd => wd.baseline ? (wd.baseline.y0 + wd.baseline.y1) / 2 : wd.bbox.y1)) : bb.y1 - (bb.y1 - bb.y0) * 0.2) / k;
    lines.push({ x0, x1, top: y0, bot: y1, base: Math.min(y1, Math.max(y0 + hh * 0.5, base)), h: hh * 0.92, text, ocr: true, region: r, conf: l.confidence, mode: l.mode });
  }
  return lines;
}

function analyzeBlock(ctx, b, W, H) {
  const pad = Math.max(3, Math.round(b.size * 0.3));
  const R = Math.max(6, Math.round(b.size * 0.6));
  const padX = b.ocr ? Math.ceil(b.size * 0.45) + 2 : pad;
  const X0 = clamp(Math.floor(b.x0 - padX - R), 0, W - 1), Y0 = clamp(Math.floor(b.y0 - pad - R), 0, H - 1);
  const X1 = clamp(Math.ceil(b.x1 + padX + R), X0 + 1, W), Y1 = clamp(Math.ceil(b.y1 + pad + R), Y0 + 1, H);
  const w = X1 - X0, h = Y1 - Y0;
  const d = ctx.getImageData(X0, Y0, w, h).data;
  const ring = [];
  const ix0 = b.x0 - X0 - 1, ix1 = b.x1 - X0 + 1, iy0 = b.y0 - Y0 - 1, iy1 = b.y1 - Y0 + 1;
  const step = Math.max(1, Math.round(Math.sqrt(w * h / 30000)));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
    if (x >= ix0 && x <= ix1 && y >= iy0 && y <= iy1) continue;
    if (x < ix0 - pad - 3 || x > ix1 + pad + 3 || y < iy0 - pad - 3 || y > iy1 + pad + 3) continue;
    if (b.region && (x + X0 < b.region.x0 || x + X0 >= b.region.x1 || y + Y0 < b.region.y0 || y + Y0 >= b.region.y1)) continue;
    const i = (y * w + x) * 4; ring.push([d[i], d[i + 1], d[i + 2]]);
  }
  if (!ring.length) ring.push([255, 255, 255]);
  const bins = new Map();
  for (const p of ring) { const key = (p[0] >> 4) << 8 | (p[1] >> 4) << 4 | (p[2] >> 4); const e = bins.get(key); if (e) { e.n++; e.s[0] += p[0]; e.s[1] += p[1]; e.s[2] += p[2]; } else bins.set(key, { n: 1, s: [p[0], p[1], p[2]] }); }
  const top = Array.from(bins.values()).sort((a, b2) => b2.n - a.n);
  const t1 = top[0], t2 = top[1] || { n: 0 };
  const c1 = t1.s.map(v => v / t1.n), c2 = t2.n ? t2.s.map(v => v / t2.n) : c1;
  const share1 = ring.filter(p => dist(p, c1) < 14).length / ring.length;
  const share12 = ring.filter(p => dist(p, c1) < 14 || dist(p, c2) < 14).length / ring.length;
  let bg = c1, bgVar;
  if (share1 > 0.5 && share12 > 0.88) bgVar = 0;
  else { bg = [0, 1, 2].map(k => median(ring.map(p => p[k]))); bgVar = Math.max(10, ring.reduce((a, p) => a + Math.min(120, dist(p, bg)), 0) / ring.length); }
  b.bg = bg; b.bgVar = bgVar;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  const W1 = w + 1, I = new Float64Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += lum[y * w + x]; I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row; } }
  const K = bgVar < 10 ? 30 : 12;
  const light = new Uint8Array(w * h), dark = new Uint8Array(w * h);
  let inL = 0, inD = 0, outL = 0, outD = 0, nIn = 0, nOut = 0;
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - R), yb = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - R), xb = Math.min(w, x + R + 1);
      const mean = (I[yb * W1 + xb] - I[ya * W1 + xb] - I[yb * W1 + xa] + I[ya * W1 + xa]) / ((yb - ya) * (xb - xa));
      const v = lum[y * w + x], i = y * w + x;
      const isIn = x >= ix0 && x <= ix1 && y >= iy0 && y <= iy1;
      if (v > mean + K) { light[i] = 1; isIn ? inL++ : outL++; }
      else if (v < mean - K) { dark[i] = 1; isIn ? inD++ : outD++; }
      isIn ? nIn++ : nOut++;
    }
  }
  let mode = b.mode;
  if (!mode) {
    const rl = []; for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) { if (x >= ix0 && x <= ix1 && y >= iy0 && y <= iy1) continue; rl.push(lum[y * w + x]); }
    rl.sort((p, q) => p - q);
    const lo = rl[Math.floor(rl.length * 0.03)] || 0, hi = rl[Math.floor(rl.length * 0.97)] || 255;
    let nL = 0, nD = 0;
    for (let y = Math.max(0, Math.floor(iy0)); y < Math.min(h, Math.ceil(iy1)); y++) for (let x = Math.max(0, Math.floor(ix0)); x < Math.min(w, Math.ceil(ix1)); x++) {
      const v = lum[y * w + x]; if (v > hi + 8) nL++; else if (v < lo - 8) nD++;
    }
    if (nL === nD) { const sL = inL / Math.max(1, nIn) - outL / Math.max(1, nOut), sD = inD / Math.max(1, nIn) - outD / Math.max(1, nOut); mode = sL > sD ? 'light' : 'dark'; }
    else mode = nL > nD ? 'light' : 'dark';
  }
  const mask = mode === 'light' ? light : dark;
  if (bgVar < 10) for (let i = 0; i < w * h; i++) mask[i] = dist([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], bg) > 50 ? 1 : 0;
  b._uniformRefine = bgVar < 10;
  const cand = [];
  for (let y = Math.max(0, Math.floor(iy0)); y < Math.min(h, Math.ceil(iy1)); y++) for (let x = Math.max(0, Math.floor(ix0)); x < Math.min(w, Math.ceil(ix1)); x++) {
    const i = y * w + x; if (!mask[i]) continue;
    cand.push([d[i * 4], d[i * 4 + 1], d[i * 4 + 2], Math.abs(lum[i] - (bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11))]);
  }
  let fg;
  if (cand.length > 8) {
    cand.sort((p, q) => q[3] - p[3]);
    const tp = cand.slice(0, Math.max(4, Math.round(cand.length * 0.4)));
    fg = [0, 1, 2].map(k => tp.reduce((a, p) => a + p[k], 0) / tp.length);
  } else { const l = bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11; fg = l > 140 ? [20, 20, 20] : [245, 245, 245]; }
  if (!b.fg) b.fg = fg;
  if (b._uniformRefine) {
    const lim = Math.max(90, 0.45 * dist(fg, bg));
    for (let i = 0; i < w * h; i++) if (mask[i] && dist([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], fg) > lim) mask[i] = 0;
  }
  b.ink = cand.length / Math.max(1, (ix1 - ix0) * (iy1 - iy0));
  if (b.ocr && b.bold === undefined) b.bold = b.ink > 0.22;
  b._m = { X0, Y0, w, h, mask };
}

function eraseBlock(ctx, b) {
  const padX = b.ocr ? Math.ceil(b.size * 0.45) + 2 : Math.ceil(b.size * 0.16) + 2;
  const { X0, Y0, w, h, mask } = b._m;
  const uniform = b.bgVar < 10;
  const img = ctx.getImageData(X0, Y0, w, h), d = img.data;
  const sm = b.ocr ? 3 : 2;
  const sx = b.ocr && !uniform ? padX * 0.5 : sm;
  let bx0 = Math.floor(b.x0 - X0 - sx), bx1 = Math.ceil(b.x1 - X0 + sx), by0 = Math.floor(b.y0 - Y0 - sm), by1 = Math.ceil(b.y1 - Y0 + sm);
  if (b.region) {
    bx0 = Math.max(bx0, Math.ceil(b.region.x0 - X0)); bx1 = Math.min(bx1, Math.floor(b.region.x1 - X0));
    by0 = Math.max(by0, Math.ceil(b.region.y0 - Y0)); by1 = Math.min(by1, Math.floor(b.region.y1 - Y0));
  }
  const rr = Math.max(2, Math.round(b.size * (b.ocr && !uniform ? 0.24 : 0.12)));
  const m = new Uint8Array(w * h);
  for (let y = Math.max(0, by0); y < Math.min(h, by1); y++) for (let x = Math.max(0, bx0); x < Math.min(w, bx1); x++) {
    if (!mask[y * w + x]) continue;
    for (let dy = -rr; dy <= rr; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
      for (let dx = -rr; dx <= rr; dx++) { const xx = x + dx; if (xx >= 0 && xx < w) m[yy * w + xx] = 1; } }
  }
  if (b.region) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x + X0 < b.region.x0 || x + X0 >= b.region.x1 || y + Y0 < b.region.y0 || y + Y0 >= b.region.y1) m[y * w + x] = 0;
  }
  if (uniform) {
    for (let i = 0; i < w * h; i++) if (m[i]) { d[i * 4] = b.bg[0]; d[i * 4 + 1] = b.bg[1]; d[i * 4 + 2] = b.bg[2]; }
    ctx.putImageData(img, X0, Y0); return;
  }
  const far = new Uint8Array(w * h); const r2 = rr + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!m[y * w + x]) continue;
    for (let dy = -r2; dy <= r2; dy += 1) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
      for (let dx = -r2; dx <= r2; dx += 1) { const xx = x + dx; if (xx >= 0 && xx < w) far[yy * w + xx] = 1; } }
  }
  let lw = w, lh = h;
  let C = new Float32Array(w * h * 3), Wt = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) if (!far[i]) { C[i * 3] = d[i * 4]; C[i * 3 + 1] = d[i * 4 + 1]; C[i * 3 + 2] = d[i * 4 + 2]; Wt[i] = 1; }
  const levels = [{ C, Wt, w: lw, h: lh }];
  while (lw > 2 || lh > 2) {
    const nw = Math.max(1, Math.ceil(lw / 2)), nh = Math.max(1, Math.ceil(lh / 2));
    const NC = new Float32Array(nw * nh * 3), NW = new Float32Array(nw * nh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = y * lw + x, wt = Wt[i]; if (!wt) continue;
      const j = (y >> 1) * nw + (x >> 1);
      NW[j] += wt; NC[j * 3] += C[i * 3] * wt; NC[j * 3 + 1] += C[i * 3 + 1] * wt; NC[j * 3 + 2] += C[i * 3 + 2] * wt;
    }
    for (let j = 0; j < nw * nh; j++) if (NW[j]) { NC[j * 3] /= NW[j]; NC[j * 3 + 1] /= NW[j]; NC[j * 3 + 2] /= NW[j]; NW[j] = Math.min(1, NW[j]); }
    C = NC; Wt = NW; lw = nw; lh = nh; levels.push({ C, Wt, w: lw, h: lh });
    if (levels.length > 14) break;
  }
  for (let L = levels.length - 2; L >= 0; L--) {
    const cur = levels[L], up = levels[L + 1];
    for (let y = 0; y < cur.h; y++) for (let x = 0; x < cur.w; x++) {
      const i = y * cur.w + x; if (cur.Wt[i] >= 1) continue;
      const fx = Math.min(up.w - 1, Math.max(0, (x - 0.5) / 2)), fy = Math.min(up.h - 1, Math.max(0, (y - 0.5) / 2));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(up.w - 1, x0 + 1), y1 = Math.min(up.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0;
      const wt = cur.Wt[i];
      for (let k = 0; k < 3; k++) {
        const v = (up.C[(y0 * up.w + x0) * 3 + k] * (1 - tx) + up.C[(y0 * up.w + x1) * 3 + k] * tx) * (1 - ty)
                + (up.C[(y1 * up.w + x0) * 3 + k] * (1 - tx) + up.C[(y1 * up.w + x1) * 3 + k] * tx) * ty;
        cur.C[i * 3 + k] = cur.C[i * 3 + k] * wt + v * (1 - wt);
      }
      cur.Wt[i] = 1;
    }
  }
  const F = levels[0].C;
  let ss = 0, s2 = 0, nn = 0;
  for (let i = 0; i < w * h; i += 3) if (!far[i]) { const l = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11; ss += l; s2 += l * l; nn++; }
  const grain = Math.min(14, (nn ? Math.sqrt(Math.max(0, s2 / nn - (ss / nn) ** 2)) : 0) * 0.18);
  for (let i = 0; i < w * h; i++) {
    if (!m[i]) continue;
    const n = grain ? (Math.random() + Math.random() + Math.random() - 1.5) * grain : 0;
    d[i * 4] = clamp(F[i * 3] + n, 0, 255); d[i * 4 + 1] = clamp(F[i * 3 + 1] + n, 0, 255); d[i * 4 + 2] = clamp(F[i * 3 + 2] + n, 0, 255);
  }
  ctx.putImageData(img, X0, Y0);
}

/* ---------------- ВЕРСТКА ПЕРЕКЛАДУ ----------------
   Одна верстка → і картинка попереднього перегляду, і векторний PDF.
   Шукаємо найкращий варіант: спочатку оригінальний розмір (текст може рости вниз/вбік,
   якщо там порожньо), потім трохи ширше, потім менший шрифт. «Порожньо» = немає
   інших блоків, картинок і контрастних пікселів (карта країв фонового полотна). */
function edgeIntegral(ctx, W, H) {
  const d = ctx.getImageData(0, 0, W, H).data;
  const W1 = W + 1, I = new Uint32Array(W1 * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      let e = 0;
      if (x + 1 < W) e += Math.abs(d[i] - d[i + 4]) + Math.abs(d[i + 1] - d[i + 5]) + Math.abs(d[i + 2] - d[i + 6]);
      if (y + 1 < H) { const j = i + W * 4; e += Math.abs(d[i] - d[j]) + Math.abs(d[i + 1] - d[j + 1]) + Math.abs(d[i + 2] - d[j + 2]); }
      row += e > 60 ? 1 : 0;
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row;
    }
  }
  return (x0, y0, x1, y1) => {
    x0 = clamp(Math.floor(x0), 0, W); x1 = clamp(Math.ceil(x1), 0, W); y0 = clamp(Math.floor(y0), 0, H); y1 = clamp(Math.ceil(y1), 0, H);
    if (x1 <= x0 || y1 <= y0) return 0;
    return I[y1 * W1 + x1] - I[y0 * W1 + x1] - I[y1 * W1 + x0] + I[y0 * W1 + x0];
  };
}

function layoutBlocks(todo, all, obstacles, edges, W, H) {
  const placed = [];
  const order = todo.slice().sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const rectOf = b => ({ x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 });
  for (const b of order) {
    const others = [];
    for (const o of all) if (o !== b) others.push(o.L ? o.L.box : rectOf(o));
    const obs = obstacles.filter(r => !(b.x0 >= r.x0 - 2 && b.x1 <= r.x1 + 2 && b.y0 >= r.y0 - 2 && b.y1 <= r.y1 + 2));
    b.L = layoutBlock(b, b.tr, { others, obs, edges, W, H });
    placed.push(b);
  }
}

function layoutBlock(b, text, P) {
  const fam = b.serif ? 'serif' : 'sans', bold = !!b.bold, italic = !!b.italic;
  const s0 = Math.max(5, b.size * (b.ocr ? 0.95 : 1));
  const multi = b.lines.length > 1;
  const pitchK = multi ? clamp(b.pitch / b.size, 1.05, 1.7) : 1.22;
  const origW = Math.max(b.x1 - b.x0, s0 * 1.2);
  const reg = b.region;
  const mx = P.W * 0.03, my = P.H * 0.022;
  const lim = reg ? { L: reg.x0 + 2, R: reg.x1 - 2, B: reg.y1 - 2 }
                  : { L: Math.min(b.x0, mx), R: Math.max(b.x1, P.W - mx), B: Math.max(b.y1, P.H - my) };
  const cx = (b.x0 + b.x1) / 2;
  const maxW = Math.max(origW, b.align === 'center' ? 2 * Math.min(cx - lim.L, lim.R - cx) : b.align === 'right' ? b.x1 - lim.L : lim.R - b.x0);
  const widths = [...new Set([1, 1.12, 1.25, 1.45, 1.8, 2.4].map(k => Math.min(maxW, origW * k)).concat([maxW]).map(v => Math.round(v)))].sort((a, c) => a - c);
  const cands = [];
  for (let f = 1; f >= 0.5 - 1e-9; f -= 0.04) for (const w of widths) {
    const widen = w / origW - 1;
    cands.push({ f, w, cost: (1 - f) * 200 + widen * (multi ? 70 : 14) + (f < 0.66 ? 40 : 0) });
  }
  cands.sort((a, c) => a.cost - c.cost);
  const gap = s0 * 0.25;
  const tolerance = area => 3 + area * 0.002;
  const build = (c) => {
    const s = s0 * c.f;
    const font = fontCss(fam, bold, italic, s);
    const r = wrapText(text, c.w, font);
    const base0 = b.lines[0].base - (s0 - s) * 0.72;
    const lines = r.lines.map((t, k) => {
      const lw = measure(font, t);
      const x = b.align === 'center' ? cx - lw / 2 : b.align === 'right' ? b.x1 - lw : b.x0;
      return [t, +x.toFixed(2), +(base0 + k * s * pitchK).toFixed(2), lw];
    });
    const box = { x0: Math.min(...lines.map(l => l[1])), x1: Math.max(...lines.map(l => l[1] + l[3])),
                  y0: base0 - s * 0.92, y1: base0 + (lines.length - 1) * s * pitchK + s * 0.27 };
    return { s, font, lines, box, broke: r.broke };
  };
  const free = (L) => {
    const bx = L.box;
    if (bx.x0 < lim.L - 1 || bx.x1 > lim.R + 1 || bx.y1 > lim.B + 1) return false;
    const g = { x0: bx.x0 - gap, y0: bx.y0, x1: bx.x1 + gap, y1: bx.y1 + gap };
    for (const o of P.others) if (interArea(g, o) > 0) return false;
    for (const o of P.obs) if (interArea(bx, o) > 0) return false;
    // пікселі: нова площа (поза оригінальним блоком) має бути «чистою»
    const tot = P.edges(bx.x0, bx.y0, bx.x1, bx.y1);
    const ix0 = Math.max(bx.x0, b.x0 - 2), iy0 = Math.max(bx.y0, b.y0 - 2), ix1 = Math.min(bx.x1, b.x1 + 2), iy1 = Math.min(bx.y1, b.y1 + 2);
    const inner = ix1 > ix0 && iy1 > iy0 ? P.edges(ix0, iy0, ix1, iy1) : 0;
    const newArea = (bx.x1 - bx.x0) * (bx.y1 - bx.y0) - Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0);
    return tot - inner <= tolerance(Math.max(0, newArea));
  };
  let best = null;
  // однорядковий напис спершу пробуємо лишити в один рядок (ширше/трохи менше), і лише потім переносимо
  for (const pass of multi ? [2] : [1, 2]) {
    for (const c of cands) {
      if (pass === 1 && c.f < 0.72) continue;
      const L = build(c);
      if (L.broke && c.f > 0.55) continue;
      if (pass === 1 && L.lines.length > 1) continue;
      if (free(L)) { best = L; break; }
    }
    if (best) break;
  }
  if (!best) best = build({ f: 0.62, w: widths[widths.length - 1] });
  return {
    f: fam, b: bold ? 1 : 0, i: italic ? 1 : 0, s: +best.s.toFixed(2), c: hex(b.fg || [20, 20, 20]),
    l: best.lines.map(l => [l[0], l[1], l[2]]),
    box: { x0: best.box.x0, y0: best.box.y0, x1: best.box.x1, y1: best.box.y1 }
  };
}

function paintLayout(ctx, L) {
  ctx.save();
  try { ctx.fontKerning = 'none'; } catch (e) {}
  ctx.font = fontCss(L.f, !!L.b, !!L.i, L.s); ctx.fillStyle = L.c; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  for (const [t, x, y] of L.l) ctx.fillText(t, x, y);
  ctx.restore();
}
async function ensureLayoutFonts(blocks) {
  const need = new Set();
  blocks.forEach(b => { const L = b.L || b; if (L && L.f) need.add(L.f + (L.b ? 1 : 0) + (L.i ? 1 : 0)); });
  await Promise.all([...need].map(k => ensureFont(k.slice(0, -2), k[k.length - 2] === '1', k[k.length - 1] === '1')));
}

/* ---------------- спільний крок для сторінки / картинки ----------------
   P = { W, H, bg (полотно без перекладного тексту), full (оригінал або null), vblocks, oblocks, obstacles, context } */
async function finishPage(P, onStage) {
  const { W, H } = P;
  const ctx = P.bg.getContext('2d', { willReadFrequently: true });
  let oblocks = (P.oblocks || []).filter(b => LETTER.test(b.text) && b.text.length > 1);
  oblocks.forEach(b => analyzeBlock(ctx, b, W, H));
  oblocks = oblocks.filter(b => {
    const letters = (b.text.match(/\p{L}/gu) || []).length;
    const conf = Math.min(...b.lines.map(l => l.conf || 0));
    const longWord = /\p{L}{4,}/u.test(b.text);
    if (b.bgVar > 0) return letters >= 8 && longWord && conf >= 80;
    return conf >= 65 && (longWord || letters >= 2 && conf >= 85);
  });
  const vblocks = P.vblocks || [];
  const all = vblocks.concat(oblocks);
  if (!all.length) return { blocks: [] };
  // сім'я шрифту потрібна і для верстки — вантажимо паралельно з перекладом
  const fontsReady = Promise.all([ensureFamily('sans'), all.some(b => b.serif) ? ensureFamily('serif') : null]);
  // маркер списку не перекладаємо — знімаємо і повертаємо на місце
  const PRE = /^([•●▪◦■□➢➤►▶✓✔‣⁃–-])\s+/;
  all.forEach(b => { const m = b.text.match(PRE); b.pre = m ? m[1] + ' ' : ''; b.body = m ? b.text.slice(m[0].length) : b.text; });
  const context = ((P.context ? P.context + '\n' : '') + all.map(b => b.body).join('\n')).slice(-3800);
  if (onStage) onStage('translate');
  const tr = await translateTexts(all.map(b => b.body), context);
  if (onStage) onStage('paint');
  all.forEach((b, i) => {
    const x = String(tr[i] || '').replace(/\s+/g, ' ').trim();
    b.tr = x ? b.pre + x.replace(PRE, '') : ''; b.same = !b.tr || norm(b.tr) === norm(b.text);
  });
  // перекладу не треба → повертаємо оригінальні пікселі (тільки для векторного тексту, який ми сховали)
  if (P.full) {
    const fctx = P.full.getContext('2d');
    for (const b of vblocks) if (b.same && !b.needErase) for (const l of b.lines) {
      const x0 = Math.floor(l.x0 - 3), y0 = Math.floor(l.top - 3), w = Math.ceil(l.x1 - l.x0 + 6), h = Math.ceil(l.bot - l.top + 6);
      if (w > 0 && h > 0) ctx.putImageData(fctx.getImageData(x0, y0, w, h), x0, y0);
    }
  }
  const todo = all.filter(b => !b.same);
  for (const b of todo) if (b.ocr || b.needErase) { if (!b._m) analyzeBlock(ctx, b, W, H); eraseBlock(ctx, b); }
  all.forEach(b => { b._m = null; });
  if (!todo.length) return { blocks: [] };
  await fontsReady;
  const edges = edgeIntegral(ctx, W, H);
  layoutBlocks(todo, all, P.obstacles || [], edges, W, H);
  return {
    blocks: todo.map(b => {
      const u = { x0: Math.min(b.x0, b.L.box.x0), y0: Math.min(b.y0, b.L.box.y0), x1: Math.max(b.x1, b.L.box.x1), y1: Math.max(b.y1, b.L.box.y1) };
      const L = Object.assign({}, b.L); delete L.box;
      return { x0: +(u.x0 / W).toFixed(4), y0: +(u.y0 / H).toFixed(4), x1: +(u.x1 / W).toFixed(4), y1: +(u.y1 / H).toFixed(4), sv: b.text, uk: b.tr, L };
    })
  };
}
function paintBlocks(canvas, blocks) {
  const ctx = canvas.getContext('2d');
  blocks.forEach(b => paintLayout(ctx, b.L));
}

/* ---------------- хмарний OCR (OCR.space) ---------------- */
let CLOUD_OFF = false;
async function cloudLines(canvas) {
  if (CLOUD_OFF) return null;
  try {
    let s = 1, blob = null;
    for (let t = 0; t < 4; t++) {
      const c = makeCanvas(canvas.width * s, canvas.height * s), x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(canvas, 0, 0, c.width, c.height);
      blob = await canvasToBlob(c, 'image/jpeg', t ? 0.7 : 0.85); freeCanvas(c);
      if (blob.size < 900e3) break; s *= 0.75;
    }
    if (!blob || blob.size > 3.2e6) return null;
    const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    const r = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: b64, lang: LANG.src }) });
    if (r.status === 404 || r.status === 405 || r.status === 503) { if (r.status !== 503 || (await r.json().catch(() => ({}))).error === 'no_ocr') CLOUD_OFF = true; return null; }
    if (!r.ok) return null;
    const j = await r.json();
    return (j.lines || []).map(l => ({ ...l, x0: l.x0 / s, x1: l.x1 / s, y0: l.y0 / s, y1: l.y1 / s }));
  } catch (e) { console.warn('cloud ocr', e); return null; }
}
// deg: 0 — звичайний текст; 90/-90 — рядки, які стануть горизонтальними після повороту полотна на deg
function cloudToBlocks(cl, W, H, deg, off) {
  const want = deg === 0 ? 0 : -deg;
  const o = off || { x: 0, y: 0 };
  const region = deg === 0 ? { x0: o.x, y0: o.y, x1: o.x + W, y1: o.y + H } : { x0: 0, y0: 0, x1: H, y1: W };
  const lines = [];
  for (const l of cl) {
    if ((l.angle || 0) !== want) continue;
    const text = String(l.text || '').replace(/\s+/g, ' ').trim();
    if (!text || (text.match(/\p{L}/gu) || []).length < 2) continue;
    let x0 = l.x0, x1 = l.x1, y0 = l.y0, y1 = l.y1;
    if (deg === 90) { x0 = H - l.y1; x1 = H - l.y0; y0 = l.x0; y1 = l.x1; }
    else if (deg === -90) { x0 = l.y0; x1 = l.y1; y0 = W - l.x1; y1 = W - l.x0; }
    else { x0 += o.x; x1 += o.x; y0 += o.y; y1 += o.y; }
    const hh = y1 - y0; if (hh < 7) continue;
    lines.push({ x0, x1, top: y0, bot: y1, base: y1 - hh * 0.2, h: hh * 0.92, text, ocr: true, region, conf: l.conf == null ? 90 : l.conf });
  }
  const blocks = linesToBlocks(lines, { gap: 0.7, align: 0.9 });
  blocks.forEach(b => { b.ocr = true; b.region = b.lines[0].region; b.bold = undefined; b.mode = undefined; b.serif = false; });
  return blocks;
}
async function ocrBlocksFor(canvas, regions, avoid, onOcrLoad, pageArea) {
  let lines = [];
  for (const r of regions) {
    // спершу хмарний OCR (точніший), потім Tesseract у браузері
    const crop = makeCanvas(r.x1 - r.x0, r.y1 - r.y0);
    crop.getContext('2d').drawImage(canvas, r.x0, r.y0, crop.width, crop.height, 0, 0, crop.width, crop.height);
    const cl = await cloudLines(crop); freeCanvas(crop);
    if (cl) { cloudToBlocks(cl, r.x1 - r.x0, r.y1 - r.y0, 0, { x: r.x0, y: r.y0 }).forEach(b => b.lines.forEach(l => { l.region = r; lines.push(l); })); continue; }
    const big = pageArea && (r.x1 - r.x0) * (r.y1 - r.y0) > pageArea * 0.45;
    lines = lines.concat(await ocrRegion(canvas, r, big ? 3 : 11, onOcrLoad));
  }
  lines = lines.filter(l => !avoid.some(a => interArea(a, { x0: l.x0, x1: l.x1, y0: l.top, y1: l.bot }) > 0.3 * (l.x1 - l.x0) * (l.bot - l.top)));
  const blocks = linesToBlocks(lines, { gap: 0.7, align: 0.9 });
  blocks.forEach(b => { b.ocr = true; b.region = b.lines[0].region; b.bold = undefined; b.mode = b.lines[0].mode; b.serif = false; });
  return blocks;
}

/* ---------------- PDF ---------------- */
async function processPdf(buf, ui) {
  const pdfjs = await getPdfjs();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: true,
    cMapUrl: CDN.pdfCmaps, cMapPacked: true, standardFontDataUrl: CDN.pdfFonts }).promise;
  const n = pdf.numPages; const pages = new Array(n);
  ui.total(n);
  ensureFamily('sans');
  const pending = [];
  let docContext = '';
  for (let i = 1; i <= n; i++) {
    if (ui.cancelled()) throw new Error('cancelled');
    ui.stage(i, 'read');
    const page = await pdf.getPage(i);
    const vp1 = page.getViewport({ scale: 1 });
    const scale = clamp(TARGET_LONG / Math.max(vp1.width, vp1.height), 1, 4);
    const vp = page.getViewport({ scale });
    const W = Math.round(vp.width), H = Math.round(vp.height);
    // спершу рендер (після нього шрифти сторінки завантажені → знаємо жирний/курсив)
    const full = makeCanvas(W, H), fctx = full.getContext('2d', { willReadFrequently: true });
    fctx.fillStyle = '#fff'; fctx.fillRect(0, 0, W, H);
    await page.render({ canvasContext: fctx, viewport: vp }).promise;
    const tc = await page.getTextContent();
    const lines = itemsToLines(pdfTextItems(tc, vp, pdfjs, page));
    const vblocks = linesToBlocks(lines).filter(b => LETTER.test(b.text) && b.text.length > 1);
    guessCenter(vblocks, W);
    const hide = vblocks.flatMap(b => b.lines.map(l => ({ x0: l.x0 - 2, x1: l.x1 + 1.5, y0: l.top - 2, y1: l.bot + 2 })));
    const bg = makeCanvas(W, H), bctx = bg.getContext('2d', { willReadFrequently: true });
    bctx.fillStyle = '#fff'; bctx.fillRect(0, 0, W, H);
    if (hide.length) {
      bctx.__dtHide = (x, y) => { for (const r of hide) if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true; return false; };
      await page.render({ canvasContext: bctx, viewport: vp }).promise;
      bctx.__dtHide = null;
      checkVectorBlocks(fctx.getImageData(0, 0, W, H).data, bctx.getImageData(0, 0, W, H).data, W, H, vblocks);
    } else bctx.drawImage(full, 0, 0);
    let regions = [];
    try { regions = await pdfImageRects(page, vp, pdfjs); } catch (e) { regions = []; }
    let oblocks = [];
    if (regions.length) {
      ui.stage(i, 'ocr');
      oblocks = await ocrBlocksFor(bg, regions, vblocks.flatMap(b => b.lines.map(l => ({ x0: l.x0, x1: l.x1, y0: l.top, y1: l.bot }))), p => ui.ocrLoad(p), W * H);
    }
    page.cleanup();
    const svBlob = await canvasToBlob(full, 'image/jpeg', 0.86);
    if (i === 1 && ui.thumb) ui.thumb(svBlob);
    const ctxText = docContext;
    docContext = (docContext + '\n' + vblocks.map(b => b.text).join('\n')).slice(-1500);
    const job = (async () => {
      const res = await finishPage({ W, H, bg, full, vblocks, oblocks, obstacles: regions, context: ctxText }, s => ui.stage(i, s));
      let bgBlob = null, ukBlob = svBlob;
      if (res.blocks.length) {
        bgBlob = await canvasToBlob(bg, 'image/jpeg', 0.9);
        paintBlocks(bg, res.blocks);
        ukBlob = await canvasToBlob(bg, 'image/jpeg', 0.88);
      }
      pages[i - 1] = { w: W, h: H, pw: +vp1.width.toFixed(2), ph: +vp1.height.toFixed(2), ukBlob, svBlob, bgBlob, blocks: res.blocks };
      if (i === 1 && ui.thumb) ui.thumb(ukBlob);
      freeCanvas(full); freeCanvas(bg); ui.done(i);
    })();
    pending.push(job);
    if (pending.length >= 2) await pending.shift();
  }
  await Promise.all(pending);
  pdf.destroy();
  return pages;
}

/* ---------------- картинки ---------------- */
async function processImageBlob(blob, ui, i, keepSize, context) {
  const img = await loadImage(blob);
  const w = img.naturalWidth, h = img.naturalHeight;
  const k = keepSize ? clamp(1500 / Math.max(w, h), 0.6, 2) : Math.min(1, 2400 / Math.max(w, h));
  const canvas = makeCanvas(w * k, h * k); const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const W = canvas.width, H = canvas.height;
  const svBlob = keepSize ? null : await canvasToBlob(canvas, 'image/jpeg', 0.86);
  if (ui && ui.thumb && svBlob) ui.thumb(svBlob);
  if (ui) ui.stage(i, 'ocr');
  const stage = s => ui && ui.stage(i, s);
  const run = async (cv, blocks) => {
    const res = await finishPage({ W: cv.width, H: cv.height, bg: cv, full: null, vblocks: [], oblocks: blocks, obstacles: [], context }, stage);
    let bgBlob = null;
    if (res.blocks.length) { if (!keepSize) bgBlob = await canvasToBlob(cv, 'image/jpeg', 0.9); paintBlocks(cv, res.blocks); }
    return { res, bgBlob };
  };
  const cl = await cloudLines(canvas);
  if (cl) {
    const first = await run(canvas, cloudToBlocks(cl, W, H, 0));
    let blocks = first.res.blocks, bgBlob = first.bgBlob, rotated = false;
    if (keepSize) for (const deg of [90, -90]) {
      const bl = cloudToBlocks(cl, W, H, deg); if (!bl.length) continue;
      const r = rotateCanvas(canvas, deg);
      const r2 = await run(r, bl);
      if (r2.res.blocks.length) {
        const back = rotateCanvas(r, -deg); ctx.clearRect(0, 0, W, H); ctx.drawImage(back, 0, 0, W, H); freeCanvas(back);
        blocks = blocks.concat(r2.res.blocks.map(b => ({ ...b, rot: deg }))); rotated = true;
      }
      freeCanvas(r);
    }
    return { canvas, svBlob, bgBlob: rotated ? null : bgBlob, res: { blocks } };
  }
  const full = c => [{ x0: 0, y0: 0, x1: c.width, y1: c.height }];
  const orig = keepSize ? copyCanvas(canvas) : null;
  const blocks = await ocrBlocksFor(canvas, full(canvas), [], p => ui && ui.ocrLoad(p), W * H);
  let { res, bgBlob } = await run(canvas, blocks);
  if (orig) {
    // текст на схемах часто повернутий на 90° — пробуємо обидва напрямки, якщо горизонтального тексту майже нема
    if (res.blocks.length < 2 && imageStats(canvas).white > 0.3) {
      const score = bl => bl.reduce((a, b) => a + (b.text.match(/\p{L}/gu) || []).length, 0);
      let best = null;
      for (const deg of [90, -90]) {
        const r = rotateCanvas(orig, deg);
        const bl = await ocrBlocksFor(r, full(r), [], null, r.width * r.height);
        const sc = score(bl);
        if (!best || sc > best.sc) { if (best) freeCanvas(best.r); best = { r, bl, sc, deg }; } else freeCanvas(r);
      }
      if (best && best.sc >= 12) {
        const r2 = await run(best.r, best.bl);
        if (r2.res.blocks.length > res.blocks.length) {
          const back = rotateCanvas(best.r, -best.deg);
          ctx.clearRect(0, 0, W, H); ctx.drawImage(back, 0, 0, W, H);
          freeCanvas(back); res = { blocks: r2.res.blocks.map(b => ({ ...b, rot: best.deg })) }; bgBlob = null;
        }
      }
      if (best) freeCanvas(best.r);
    }
    freeCanvas(orig);
  }
  return { canvas, svBlob, bgBlob, res };
}
async function processImage(file, ui) {
  ui.total(1); ui.stage(1, 'read');
  const { canvas, svBlob, bgBlob, res } = await processImageBlob(file, ui, 1, false);
  const ukBlob = res.blocks.length ? await canvasToBlob(canvas, 'image/jpeg', 0.88) : svBlob;
  const page = { w: canvas.width, h: canvas.height, pw: canvas.width * 0.75, ph: canvas.height * 0.75, ukBlob, svBlob, bgBlob, blocks: res.blocks };
  if (ui.thumb) ui.thumb(ukBlob);
  freeCanvas(canvas); ui.done(1);
  return [page];
}

/* ---------------- PDF з перекладом: фон + векторний текст ---------------- */
function b64(buf) {
  const u = new Uint8Array(buf); let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
async function pagesToPdf(pages, get, opts) {
  await loadScript(CDN.jspdf);
  const { jsPDF } = window.jspdf;
  const vectorOk = !(opts && opts.raster) && !RASTER_TARGET.test(LANG.tgt || '');
  let pdf = null; const fontsAdded = new Set();
  const STYLE = { r: 'normal', b: 'bold', i: 'italic', bi: 'bolditalic' };
  for (const p of pages) {
    const pw = p.pw || p.w * 0.75, ph = p.ph || p.h * 0.75;
    if (!pdf) pdf = new jsPDF({ orientation: pw > ph ? 'l' : 'p', unit: 'pt', format: [pw, ph], compress: true });
    else pdf.addPage([pw, ph], pw > ph ? 'l' : 'p');
    const vec = vectorOk && p.blocks && p.blocks.length && p.blocks.every(b => b.L && !b.rot) && (p.bgBlob || p.bg);
    if (vec) {
      const bgData = new Uint8Array(await (await get(p, 'bg')).arrayBuffer());
      pdf.addImage(bgData, 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
      const k = pw / p.w;
      for (const b of p.blocks) {
        const L = b.L, v = (L.b ? (L.i ? 'bi' : 'b') : (L.i ? 'i' : 'r')), id = L.f + '-' + v;
        if (!fontsAdded.has(id)) {
          const buf = await fontBuf(L.f, v);
          pdf.addFileToVFS(id + '.ttf', b64(buf)); pdf.addFont(id + '.ttf', 'DT' + L.f, STYLE[v]); fontsAdded.add(id);
        }
        pdf.setFont('DT' + L.f, STYLE[v]); pdf.setFontSize(L.s * k);
        const c = L.c.replace('#', ''); pdf.setTextColor(parseInt(c.slice(0, 2), 16), parseInt(c.slice(2, 4), 16), parseInt(c.slice(4, 6), 16));
        for (const [t, x, y] of L.l) pdf.text(t, x * k, y * k, { baseline: 'alphabetic' });
      }
    } else {
      const data = new Uint8Array(await (await get(p, 'uk')).arrayBuffer());
      pdf.addImage(data, 'JPEG', 0, 0, pw, ph, undefined, 'FAST');
    }
  }
  return pdf.output('blob');
}

/* =====================================================================
   OFFICE (PPTX / DOCX)
   ===================================================================== */
const NS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  w: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  rel: 'http://schemas.openxmlformats.org/package/2006/relationships'
};
const OFFICE = {
  pptx: { parts: /^ppt\/(slides\/slide\d+|diagrams\/(data|drawing)\d+|charts\/chart\d+|notesSlides\/notesSlide\d+)\.xml$/, ns: NS.a, p: 'p', r: 'r', t: 't', br: 'br', media: /^ppt\/media\/[^/]+\.(png|jpe?g)$/i },
  docx: { parts: /^word\/(document|header\d+|footer\d+|footnotes|endnotes)\.xml$/, ns: NS.w, p: 'p', r: 'r', t: 't', br: 'br', media: /^word\/media\/[^/]+\.(png|jpe?g)$/i }
};
const escXml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const kid = (el, name) => { if (!el) return null; for (const n of el.childNodes) if (n.nodeType === 1 && n.localName === name) return n; return null; };
const kids = (el, name) => { const o = []; if (el) for (const n of el.childNodes) if (n.nodeType === 1 && n.localName === name) o.push(n); return o; };
const path = (el, ...names) => { let n = el; for (const nm of names) { n = kid(n, nm); if (!n) return null; } return n; };
const upTo = (n, name) => { while (n && n.localName !== name) n = n.parentNode; return n; };

function officeParagraphs(doc, cfg) {
  const ps = Array.from(doc.getElementsByTagNameNS(cfg.ns, cfg.p));
  const out = [];
  for (const p of ps) {
    const runs = Array.from(p.getElementsByTagNameNS(cfg.ns, cfg.r)).filter(r => {
      let a = r.parentNode; while (a && a !== p) { if (a.localName === cfg.p) return false; a = a.parentNode; } return true;
    });
    const parts = [];
    for (const r of runs) {
      const ts = Array.from(r.getElementsByTagNameNS(cfg.ns, cfg.t));
      if (!ts.length) continue;
      // перенос рядка (a:br між ранами / w:br всередині рана) — це пробіл, інакше слова склеюються
      let brBefore = false;
      if (cfg.ns === NS.a) { let s = r.previousSibling; while (s && !(s.nodeType === 1 && (s.localName === 'r' || s.localName === 'fld'))) { if (s.nodeType === 1 && s.localName === 'br') brBefore = true; s = s.previousSibling; } }
      let text = '';
      ts.forEach((t, k) => {
        if (k && cfg.ns === NS.w) { let s = t.previousSibling, br = false; while (s && s !== ts[k - 1]) { if (s.nodeType === 1 && /^(br|cr|tab)$/.test(s.localName)) br = true; s = s.previousSibling; } if (br && !/\s$/.test(text)) text += ' '; }
        text += t.textContent;
      });
      parts.push({ r, ts, text, brBefore });
    }
    let full = '';
    parts.forEach((x, i) => { if (i && x.brBefore && !/\s$/.test(full) && !/^\s/.test(x.text)) full += ' '; full += x.text; });
    if (!LETTER.test(full) || full.trim().length < 2) continue;
    out.push({ p, parts, full });
  }
  return out;
}
function mergeLabelParagraphs(pars) {
  const bodyOf = n => upTo(n, 'txBody');
  const out = []; let i = 0;
  while (i < pars.length) {
    const body = bodyOf(pars[i].p);
    let j = i + 1;
    while (body && j < pars.length && bodyOf(pars[j].p) === body && pars[j].full.trim().length <= 24 && /^\p{Ll}/u.test(pars[j].full.trim())
           && pars[j - 1].full.trim().length <= 24 && !/[.!?:;]$/.test(pars[j - 1].full.trim())) j++;
    if (j - i > 1) {
      const group = pars.slice(i, j);
      const first = group[0];
      first.full = group.map(g => g.full.trim()).join(' ');
      first.parts = [{ r: first.parts[0].r, ts: first.parts.flatMap(x => x.ts), text: first.full }];
      first.merged = group.slice(1);
      out.push(first);
    } else out.push(pars[i]);
    i = j;
  }
  return out;
}
function paragraphToTagged(par) {
  if (par.parts.length === 1) return { tagged: escXml(par.parts[0].text), simple: true };
  return { tagged: par.parts.map((x, i) => (i && x.brBefore ? ' ' : '') + `<r${i}>${escXml(x.text)}</r${i}>`).join(''), simple: false };
}
function applyTranslation(par, translated, simple) {
  const parts = par.parts;
  const setText = (x, s) => { x.ts[0].textContent = s; x.ts[0].setAttribute('xml:space', 'preserve'); for (let k = 1; k < x.ts.length; k++) x.ts[k].textContent = ''; };
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  if (simple) {
    setText(parts[0], unesc(translated.replace(/<[^>]+>/g, '')));
    (par.merged || []).forEach(m => m.p.parentNode && m.p.parentNode.removeChild(m.p));
    return;
  }
  const pieces = new Array(parts.length).fill(''); let last = 0;
  const re = /<r(\d+)>([\s\S]*?)<\/r\1>|([^<]+)|<[^>]*>/g; let m;
  while ((m = re.exec(translated))) {
    if (m[1] !== undefined) { const k = +m[1]; if (k < parts.length) { pieces[k] += m[2].replace(/<[^>]+>/g, ''); last = k; } }
    else if (m[3]) pieces[last] += m[3];
  }
  // пробіл, який стояв на місці переносу, не потрібен — перенос лишається в XML
  parts.forEach((x, k) => setText(x, unesc(k + 1 < parts.length && parts[k + 1].brBefore ? pieces[k].replace(/\s+$/, '') : pieces[k])));
}

/* ---------- PPTX: стилі з урахуванням успадкування ---------- */
const FONT_ALT = { 'calibri': 'Carlito', 'calibri light': 'Carlito', 'cambria': 'Caladea', 'arial': 'Arimo', 'helvetica': 'Arimo', 'arial narrow': 'Arimo',
  'times new roman': 'Tinos', 'courier new': 'Cousine', 'segoe ui': 'Open Sans', 'verdana': 'Open Sans', 'tahoma': 'Open Sans', 'trebuchet ms': 'Fira Sans',
  'century gothic': 'Didact Gothic', 'georgia': 'Gelasio', 'comic sans ms': 'Comic Neue', 'impact': 'Anton', 'garamond': 'EB Garamond', 'franklin gothic book': 'Libre Franklin' };
const _gf = new Set();
function loadWebFont(name) {
  const fam = FONT_ALT[name.toLowerCase()] || name;
  if (_gf.has(fam) || /^(Symbol|Wingdings.*|Webdings|Segoe UI Emoji|Marlett)$/i.test(name)) return Promise.resolve();
  _gf.add(fam);
  const id = 'gf-' + fam.replace(/\W/g, '');
  if (!document.getElementById(id)) {
    const l = document.createElement('link'); l.id = id; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(fam).replace(/%20/g, '+') + ':ital,wght@0,400;0,700;1,400;1,700&display=swap';
    l.onerror = () => l.remove();
    document.head.appendChild(l);
  }
  const wait = new Promise(r => setTimeout(r, 2500));
  return Promise.race([wait, Promise.all(['400', '700'].map(w => document.fonts.load(`${w} 16px "${fam}"`).catch(() => null)))]);
}
const fontStack = name => {
  const alt = FONT_ALT[(name || '').toLowerCase()];
  return `"${name}"${alt ? `, "${alt}"` : ''}, Arimo, Arial, sans-serif`;
};

class PptxStyles {
  constructor(zip) { this.zip = zip; this.docs = {}; this.relsCache = {}; }
  async xml(p) {
    if (this.docs[p] !== undefined) return this.docs[p];
    const f = this.zip.file(p);
    return this.docs[p] = f ? new DOMParser().parseFromString(await f.async('string'), 'application/xml') : null;
  }
  async rels(p) {
    if (this.relsCache[p]) return this.relsCache[p];
    const dir = p.replace(/[^/]+$/, ''), base = p.slice(dir.length);
    const doc = await this.xml(dir + '_rels/' + base + '.rels');
    const map = {};
    if (doc) for (const r of Array.from(doc.getElementsByTagNameNS(NS.rel, 'Relationship'))) {
      const t = r.getAttribute('Target') || '';
      const parts = (t.startsWith('/') ? t.slice(1) : dir + t).split('/'); const st = [];
      for (const x of parts) { if (x === '..') st.pop(); else if (x !== '.') st.push(x); }
      map[r.getAttribute('Id')] = { type: (r.getAttribute('Type') || '').split('/').pop(), target: st.join('/') };
    }
    return this.relsCache[p] = map;
  }
  async relOf(p, type) { const m = await this.rels(p); const r = Object.values(m).find(x => x.type === type); return r ? r.target : null; }
  async init() {
    const pres = await this.xml('ppt/presentation.xml');
    const sz = pres && pres.getElementsByTagNameNS(NS.p, 'sldSz')[0];
    this.slideW = sz ? +sz.getAttribute('cx') / 12700 : 720; this.slideH = sz ? +sz.getAttribute('cy') / 12700 : 540;
    this.defaultStyle = pres && pres.getElementsByTagNameNS(NS.p, 'defaultTextStyle')[0];
    this.themeFonts = { major: 'Calibri', minor: 'Calibri' };
    const master = Object.keys(this.zip.files).find(n => /^ppt\/slideMasters\/slideMaster\d+\.xml$/.test(n));
    if (master) {
      const th = await this.relOf(master, 'theme');
      const tdoc = th && await this.xml(th);
      if (tdoc) {
        const mj = tdoc.getElementsByTagNameNS(NS.a, 'majorFont')[0], mn = tdoc.getElementsByTagNameNS(NS.a, 'minorFont')[0];
        const lat = e => { const l = e && kid(e, 'latin'); return l && l.getAttribute('typeface'); };
        this.themeFonts = { major: lat(mj) || 'Calibri', minor: lat(mn) || 'Calibri' };
      }
    }
  }
  async slideCtx(slidePath) {
    const layout = await this.relOf(slidePath, 'slideLayout');
    const master = layout && await this.relOf(layout, 'slideMaster');
    return { layout: layout && await this.xml(layout), master: master && await this.xml(master) };
  }
  static phOf(sp) {
    const nv = sp && (kid(sp, 'nvSpPr') || kid(sp, 'nvGraphicFramePr'));
    const ph = nv && path(nv, 'nvPr', 'ph');
    return ph ? { type: ph.getAttribute('type') || 'body', idx: ph.getAttribute('idx') } : null;
  }
  static findPh(doc, ph, master) {
    if (!doc || !ph) return null;
    const sps = Array.from(doc.getElementsByTagNameNS(NS.p, 'sp'));
    const norm = t => t === 'ctrTitle' ? 'title' : (t === 'subTitle' || t === 'obj' ? 'body' : t);
    let byType = null;
    for (const sp of sps) {
      const p2 = PptxStyles.phOf(sp); if (!p2) continue;
      if (!master && ph.idx != null && p2.idx === ph.idx) return sp;
      if (!byType && norm(p2.type) === norm(ph.type)) byType = sp;
    }
    return byType;
  }
  chain(sp, ctx) {
    const ph = PptxStyles.phOf(sp);
    const lay = ph ? PptxStyles.findPh(ctx.layout, ph, false) : null;
    const mas = ph ? PptxStyles.findPh(ctx.master, lay ? PptxStyles.phOf(lay) || ph : ph, true) : null;
    const t = ph ? ph.type : null;
    const isTitle = t === 'title' || t === 'ctrTitle';
    const txStyles = ctx.master && ctx.master.getElementsByTagNameNS(NS.p, 'txStyles')[0];
    const masterStyle = txStyles && (ph ? kid(txStyles, isTitle ? 'titleStyle' : (/^(body|subTitle|obj)$/.test(t) ? 'bodyStyle' : 'otherStyle')) : kid(txStyles, 'otherStyle'));
    const lst = s => s && path(s, 'txBody', 'lstStyle');
    const lists = [lst(sp), lst(lay), lst(mas), ph ? masterStyle : this.defaultStyle, ph ? this.defaultStyle : masterStyle].filter(Boolean);
    return { ph, isTitle, shapes: [sp, lay, mas].filter(Boolean), lists };
  }
  static lvlProp(lists, lvl, get) {
    for (const l of lists) { const p = kid(l, 'lvl' + (lvl + 1) + 'pPr'); if (p) { const v = get(p); if (v != null) return v; } }
    return null;
  }
  xfrm(ch) {
    for (const s of ch.shapes) {
      const x = path(s, 'spPr', 'xfrm');
      const off = kid(x, 'off'), ext = kid(x, 'ext');
      if (ext && +ext.getAttribute('cx') > 0) {
        let r = { x: off ? +off.getAttribute('x') : 0, y: off ? +off.getAttribute('y') : 0, cx: +ext.getAttribute('cx'), cy: +ext.getAttribute('cy') };
        if (s === ch.shapes[0]) {   // фігура в групі → переводимо в координати слайда
          let g = s.parentNode;
          while (g && g.localName === 'grpSp') {
            const gx = path(g, 'grpSpPr', 'xfrm');
            const go = kid(gx, 'off'), ge = kid(gx, 'ext'), co = kid(gx, 'chOff'), ce = kid(gx, 'chExt');
            if (go && ge && co && ce && +ce.getAttribute('cx') && +ce.getAttribute('cy')) {
              const sx = +ge.getAttribute('cx') / +ce.getAttribute('cx'), sy = +ge.getAttribute('cy') / +ce.getAttribute('cy');
              r = { x: +go.getAttribute('x') + (r.x - +co.getAttribute('x')) * sx, y: +go.getAttribute('y') + (r.y - +co.getAttribute('y')) * sy, cx: r.cx * sx, cy: r.cy * sy };
            }
            g = g.parentNode;
          }
        }
        return { x: r.x / 12700, y: r.y / 12700, w: r.cx / 12700, h: r.cy / 12700 };
      }
    }
    return null;
  }
  bodyPr(ch) {
    const bps = ch.shapes.map(s => path(s, 'txBody', 'bodyPr')).filter(Boolean);
    const attr = (k, d) => { for (const b of bps) if (b.hasAttribute(k)) return b.getAttribute(k); return d; };
    let fit = null;
    for (const b of bps) { const f = kids(b, 'normAutofit')[0] ? 'norm' : kids(b, 'spAutoFit')[0] ? 'sp' : kids(b, 'noAutofit')[0] ? 'no' : null; if (f) { fit = f; break; } }
    return { lIns: +attr('lIns', 91440) / 12700, rIns: +attr('rIns', 91440) / 12700, tIns: +attr('tIns', 45720) / 12700, bIns: +attr('bIns', 45720) / 12700,
             wrap: attr('wrap', 'square'), vert: attr('vert', 'horz'), fit: fit || 'no' };
  }
}

// Опис абзаців тіла тексту: розмір, шрифт, інтервали — все з урахуванням успадкування
function bodyParas(body, ch, st) {
  const A = NS.a;
  const out = [];
  for (const p of kids(body, 'p')) {
    const pPr = kid(p, 'pPr');
    const lvl = pPr && pPr.hasAttribute('lvl') ? +pPr.getAttribute('lvl') : 0;
    const LP = get => { const own = pPr ? get(pPr) : null; return own != null ? own : PptxStyles.lvlProp(ch.lists, lvl, get); };
    const defR = get => PptxStyles.lvlProp(ch.lists, lvl, pp => { const d = kid(pp, 'defRPr'); return d ? get(d) : null; });
    const spc = name => LP(pp => { const e = kid(pp, name); if (!e) return null; const pc = kid(e, 'spcPct'), pt = kid(e, 'spcPts');
      return pc ? { pct: +pc.getAttribute('val') / 100000 } : pt ? { pt: +pt.getAttribute('val') / 100 } : null; });
    const segs = []; let cur = { text: '', runs: [] };
    for (const n of p.childNodes) {
      if (n.nodeType !== 1) continue;
      if (n.localName === 'br') { segs.push(cur); cur = { text: '', runs: [] }; continue; }
      if (n.localName !== 'r' && n.localName !== 'fld') continue;
      const rPr = kid(n, 'rPr');
      const t = Array.from(n.getElementsByTagNameNS(A, 't')).map(x => x.textContent).join('');
      const sz = (rPr && rPr.hasAttribute('sz') ? +rPr.getAttribute('sz') : defR(d => d.hasAttribute('sz') ? +d.getAttribute('sz') : null)) || 1800;
      const bAttr = rPr && rPr.hasAttribute('b') ? rPr.getAttribute('b') : defR(d => d.hasAttribute('b') ? d.getAttribute('b') : null);
      let face = (rPr && kid(rPr, 'latin') && kid(rPr, 'latin').getAttribute('typeface')) || defR(d => kid(d, 'latin') ? kid(d, 'latin').getAttribute('typeface') : null)
        || (ch.isTitle ? '+mj-lt' : '+mn-lt');
      if (/^\+mj/.test(face)) face = st.themeFonts.major; else if (/^\+mn/.test(face)) face = st.themeFonts.minor;
      cur.text += t; cur.runs.push({ el: n, rPr, sz, bold: bAttr === '1' || bAttr === 'true', face, len: t.length });
    }
    segs.push(cur);
    const endR = kid(p, 'endParaRPr');
    const endSz = (endR && endR.hasAttribute('sz') ? +endR.getAttribute('sz') : null) || defR(d => d.hasAttribute('sz') ? +d.getAttribute('sz') : null) || 1800;
    const allRuns = segs.flatMap(s => s.runs);
    const main = allRuns.slice().sort((a, b) => b.sz - a.sz || b.len - a.len)[0];
    out.push({
      p, pPr, lvl, segs, runs: allRuns, endR, endSz,
      sz: main ? main.sz : endSz, bold: main ? allRuns.filter(r => r.bold).reduce((a, r) => a + r.len, 0) * 2 > allRuns.reduce((a, r) => a + r.len, 0) : false,
      face: main ? main.face : st.themeFonts.minor,
      lnSpc: spc('lnSpc'), spcBef: spc('spcBef'), spcAft: spc('spcAft'),
      marL: (LP(pp => pp.hasAttribute('marL') ? +pp.getAttribute('marL') : null) || 0) / 12700,
      indent: (LP(pp => pp.hasAttribute('indent') ? +pp.getAttribute('indent') : null) || 0) / 12700
    });
  }
  return out;
}
// висота тексту в пунктах при множнику f (fs — fontScale, lr — lnSpcReduction)
function measureParas(paras, W, f, fs, lr, wrap) {
  let h = 0, wordOk = true, widest = 0;
  paras.forEach((P, i) => {
    const s = P.sz / 100 * fs * f;
    const font = `${P.bold ? '700' : '400'} 100px ${fontStack(P.face)}`;
    const k = s / 100;
    const lnH = P.lnSpc && P.lnSpc.pt ? P.lnSpc.pt * (1 - lr) : s * 1.2 * (P.lnSpc && P.lnSpc.pct ? P.lnSpc.pct : 1) * (1 - lr);
    const sp = v => !v ? 0 : v.pt != null ? v.pt : v.pct * s;
    if (i) h += sp(P.spcBef);
    h += sp(P.spcAft);
    const avail = Math.max(10, W - P.marL);
    let lines = 0;
    for (const seg of P.segs) {
      const words = seg.text.split(/\s+/).filter(Boolean);
      if (!words.length) { lines++; continue; }
      if (wrap === 'none') { lines++; widest = Math.max(widest, measure(font, seg.text) * k + P.marL); continue; }
      let cur = 0; const spW = measure(font, ' ') * k; lines++;
      for (const w of words) {
        const ww = measure(font, w) * k;
        if (ww > avail * 1.01) wordOk = false;
        if (cur && cur + spW + ww > avail) { lines++; cur = ww; } else cur += (cur ? spW : 0) + ww;
      }
    }
    h += lines * lnH;
  });
  return { h, wordOk, widest };
}
async function preloadPptxFonts(zip, st) {
  const names = new Set([st.themeFonts.major, st.themeFonts.minor]);
  for (const n of Object.keys(zip.files).filter(n => /^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(n))) {
    const x = await zip.file(n).async('string');
    for (const m of x.matchAll(/<a:latin\s+typeface="([^"]+)"/g)) if (!/^[+#]/.test(m[1])) names.add(m[1]);
  }
  await Promise.all([...names].filter(Boolean).map(loadWebFont));
  return [...names];
}
// Знімок тіл тексту ДО перекладу: потрібен, щоб знати, наскільки текст виріс
async function snapshotBodies(doc, st, slidePath) {
  const ctx = await st.slideCtx(slidePath);
  const map = new Map();
  for (const body of Array.from(doc.getElementsByTagNameNS(NS.p, 'txBody')).concat(Array.from(doc.getElementsByTagNameNS(NS.a, 'txBody')))) {
    const sp = body.parentNode;
    const inTable = !!upTo(body, 'tc');
    const ch = inTable ? { ph: null, isTitle: false, shapes: [], lists: [st.defaultStyle].filter(Boolean) } : st.chain(sp, ctx);
    map.set(body, { ch, sp, inTable, before: bodyParas(body, ch, st) });
  }
  return { ctx, map };
}
function fitBody(body, info, st) {
  const { ch, inTable } = info;
  const after = bodyParas(body, ch, st);
  const origChars = info.before.reduce((a, P) => a + P.segs.reduce((x, s) => x + s.text.length, 0), 0);
  const newChars = after.reduce((a, P) => a + P.segs.reduce((x, s) => x + s.text.length, 0), 0);
  const bodyPrEl = kid(body, 'bodyPr');
  const nAuto = bodyPrEl && kid(bodyPrEl, 'normAutofit');
  const fs = nAuto && nAuto.hasAttribute('fontScale') ? (+nAuto.getAttribute('fontScale') / 100000 || 1) : 1;
  const lr = nAuto && nAuto.hasAttribute('lnSpcReduction') ? (+nAuto.getAttribute('lnSpcReduction') / 100000 || 0) : 0;
  let f = 1;
  if (inTable) {
    // таблиця: ширина з tblGrid, висота рядка може рости
    const tc = upTo(body, 'tc'), tr = tc && tc.parentNode, tbl = tr && upTo(tr, 'tbl');
    const cols = tbl ? kids(path(tbl, 'tblGrid'), 'gridCol').map(g => +g.getAttribute('w') / 12700) : [];
    const ci = tr ? kids(tr, 'tc').indexOf(tc) : -1;
    const span = tc && tc.hasAttribute('gridSpan') ? +tc.getAttribute('gridSpan') : 1;
    const tcPr = kid(tc, 'tcPr');
    const W = cols.slice(ci, ci + span).reduce((a, v) => a + v, 0) - ((tcPr && tcPr.hasAttribute('marL') ? +tcPr.getAttribute('marL') : 91440) + (tcPr && tcPr.hasAttribute('marR') ? +tcPr.getAttribute('marR') : 91440)) / 12700;
    const rowH = tr && tr.hasAttribute('h') ? +tr.getAttribute('h') / 12700 : 0;
    if (W > 10) {
      const T = Math.max(rowH, measureParas(info.before, W, 1, 1, 0).h) * 1.3;
      for (; f > 0.7; f *= 0.97) { const r = measureParas(after, W, f, 1, 0); if (r.wordOk && r.h <= T) break; }
    }
  } else {
    const xf = st.xfrm(ch), bp = st.bodyPr(ch);
    const vertical = bp.vert && bp.vert !== 'horz';
    if (xf && !vertical) {
      const W = xf.w - bp.lIns - bp.rIns, H = xf.h - bp.tIns - bp.bIns;
      if (W > 8) {
        const orig = measureParas(info.before, W, 1, fs, lr, bp.wrap);
        // дозволяємо тексту займати стільки ж місця, скільки займав оригінал (навіть якщо він вже вилазив)
        // автопідбір (normAutofit): як PowerPoint після редагування — текст має влізти в рамку;
        // інакше дозволяємо стільки ж місця, скільки займав оригінал (навіть якщо він уже вилазив)
        let T = bp.fit === 'norm' ? H : Math.max(H, orig.h) * 1.02;
        if (bp.fit === 'sp') T = Math.max(T, st.slideH - xf.y - bp.tIns - bp.bIns - 6);
        const minF = bp.fit === 'norm' ? 0.45 : 0.6;
        const Wmax = bp.wrap === 'none' ? Math.max(W, orig.widest, st.slideW - xf.x - 6) : W;
        // спершу пробуємо вмістити переклад у ту ж висоту, що й оригінал (щоб текст не «з'їжджав» вниз), шрифт не менше 85%
        let ok1 = false;
        if (bp.fit !== 'sp') for (let g = 1; g >= 0.85; g *= 0.98) {
          const r = measureParas(after, W, g, fs, lr, bp.wrap);
          if (r.wordOk && r.h <= Math.min(T, orig.h * 1.03) && r.widest <= Wmax) { f = g; ok1 = true; break; }
        }
        if (!ok1) {
          for (; f > minF; f *= 0.97) {
            const r = measureParas(after, W, f, fs, lr, bp.wrap);
            if (r.wordOk && r.h <= T && r.widest <= Wmax) break;
          }
          f = Math.max(f, minF);
        }
      }
    } else if (origChars && newChars / origChars > 1.2) f = Math.max(0.8, Math.sqrt(1.15 * origChars / newChars));
  }
  const k = f * fs;
  // «запікаємо» розмір у кожен ран (і успадковані відступи/маркери/положення) → однаково
  // в PowerPoint, Google Slides, LibreOffice і в попередньому перегляді
  const A = NS.a, doc = body.ownerDocument;
  if (!inTable) bakeInherited(body, info, st, after);
  const setSz = (rPr, base) => rPr.setAttribute('sz', String(clamp(Math.round(base * k / 10) * 10, 100, 400000)));
  for (const P of after) {
    for (const r of P.runs) {
      let rPr = r.rPr;
      if (!rPr) { rPr = doc.createElementNS(A, 'a:rPr'); rPr.setAttribute('lang', 'uk-UA'); r.el.insertBefore(rPr, r.el.firstChild); }
      setSz(rPr, r.sz);
    }
    if (P.endR) setSz(P.endR, P.endSz);
    else if (!P.runs.length) { const e = doc.createElementNS(A, 'a:endParaRPr'); setSz(e, P.endSz); P.p.appendChild(e); }
    if (lr) {
      let pPr = P.pPr; if (!pPr) { pPr = doc.createElementNS(A, 'a:pPr'); P.p.insertBefore(pPr, P.p.firstChild); }
      const old = kid(pPr, 'lnSpc'); if (old) pPr.removeChild(old);
      const ln = doc.createElementNS(A, 'a:lnSpc');
      if (P.lnSpc && P.lnSpc.pt) { const e = doc.createElementNS(A, 'a:spcPts'); e.setAttribute('val', String(Math.round(P.lnSpc.pt * (1 - lr) * 100))); ln.appendChild(e); }
      else { const e = doc.createElementNS(A, 'a:spcPct'); e.setAttribute('val', String(Math.round((P.lnSpc && P.lnSpc.pct ? P.lnSpc.pct : 1) * (1 - lr) * 100000))); ln.appendChild(e); }
      pPr.insertBefore(ln, pPr.firstChild);
    }
  }
  // розмір вже в sz — старі fontScale/lnSpcReduction приберемо, інакше шрифт зменшиться вдруге
  if (nAuto) { nAuto.removeAttribute('fontScale'); nAuto.removeAttribute('lnSpcReduction'); }
}

const PPR_ORDER = ['lnSpc', 'spcBef', 'spcAft', 'buClrTx', 'buClr', 'buSzTx', 'buSzPct', 'buSzPts', 'buFontTx', 'buFont', 'buNone', 'buAutoNum', 'buChar', 'buBlip', 'tabLst', 'defRPr', 'extLst'];
function insertOrdered(parent, el, order) {
  const idx = order.indexOf(el.localName);
  for (const n of parent.childNodes) if (n.nodeType === 1 && order.indexOf(n.localName) > idx) { parent.insertBefore(el, n); return; }
  parent.appendChild(el);
}
function bakeInherited(body, info, st, paras) {
  const { ch, sp } = info;
  if (!ch.ph) return;                        // звичайні текстові поля й так усе мають у собі
  const doc = body.ownerDocument, A = NS.a;
  // положення плейсхолдера
  const spPr = kid(sp, 'spPr');
  if (spPr && !kid(spPr, 'xfrm')) {
    for (const s2 of ch.shapes.slice(1)) { const x = path(s2, 'spPr', 'xfrm'); if (x && kid(x, 'ext')) { spPr.insertBefore(doc.importNode(x, true), spPr.firstChild); break; } }
  }
  // параметри тіла тексту
  const bp = kid(body, 'bodyPr');
  if (bp) {
    const chainBp = ch.shapes.slice(1).map(s2 => path(s2, 'txBody', 'bodyPr')).filter(Boolean);
    for (const a of ['anchor', 'anchorCtr', 'lIns', 'tIns', 'rIns', 'bIns', 'wrap', 'vert', 'rtlCol']) {
      if (bp.hasAttribute(a)) continue;
      const from = chainBp.find(b => b.hasAttribute(a)); if (from) bp.setAttribute(a, from.getAttribute(a));
    }
    if (!bp.hasAttribute('anchor')) bp.setAttribute('anchor', 't');
    if (!['normAutofit', 'spAutoFit', 'noAutofit'].some(n => kid(bp, n))) {
      for (const b of chainBp) { const f = ['normAutofit', 'spAutoFit', 'noAutofit'].map(n => kid(b, n)).find(Boolean); if (f) { const c = doc.importNode(f, true); c.removeAttribute && c.removeAttribute('fontScale'); bp.insertBefore(c, bp.firstChild); break; } }
    }
  }
  // абзаци: відступи, вирівнювання, інтервали, маркери
  for (const P of paras) {
    let pPr = P.pPr;
    if (!pPr) { pPr = doc.createElementNS(A, 'a:pPr'); P.p.insertBefore(pPr, P.p.firstChild); P.pPr = pPr; }
    const lv = PptxStyles.lvlProp.bind(null, ch.lists, P.lvl);
    for (const a of ['marL', 'indent', 'algn']) if (!pPr.hasAttribute(a)) { const v = lv(pp => pp.hasAttribute(a) ? pp.getAttribute(a) : null); if (v != null) pPr.setAttribute(a, v); }
    for (const n of ['lnSpc', 'spcBef', 'spcAft']) if (!kid(pPr, n)) { const e = lv(pp => kid(pp, n)); if (e) insertOrdered(pPr, doc.importNode(e, true), PPR_ORDER); }
    const BU = ['buNone', 'buAutoNum', 'buChar', 'buBlip'];
    if (!BU.some(n => kid(pPr, n))) {
      const src = lv(pp => BU.some(n => kid(pp, n)) ? pp : null);
      if (src) for (const n of ['buClr', 'buSzPct', 'buSzPts', 'buFont'].concat(BU)) { const e = kid(src, n); if (e && !kid(pPr, n)) insertOrdered(pPr, doc.importNode(e, true), PPR_ORDER); }
    }
  }
}

// Стандартний стиль таблиці PowerPoint (Medium Style 2 – Accent 1) не записується у файл —
// прописуємо його заливки прямо в клітинки, щоб усі програми й попередній перегляд показували однаково.
const DEFAULT_TBL = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';
function bakeTableStyle(doc) {
  const A = NS.a;
  for (const tbl of Array.from(doc.getElementsByTagNameNS(A, 'tbl'))) {
    const tblPr = kid(tbl, 'tblPr'); if (!tblPr) continue;
    const idEl = kid(tblPr, 'tableStyleId');
    if (!idEl || idEl.textContent.trim().toUpperCase() !== DEFAULT_TBL) continue;
    const firstRow = tblPr.getAttribute('firstRow') === '1', band = tblPr.getAttribute('bandRow') === '1';
    kids(tbl, 'tr').forEach((tr, ri) => {
      const head = firstRow && ri === 0;
      const dataIdx = ri - (firstRow ? 1 : 0);
      const tint = head ? null : (band && dataIdx % 2 === 0 ? 40000 : 20000);
      for (const tc of kids(tr, 'tc')) {
        let tcPr = kid(tc, 'tcPr'); if (!tcPr) { tcPr = doc.createElementNS(A, 'a:tcPr'); tc.appendChild(tcPr); }
        if (!['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'].some(n => kid(tcPr, n))) {
          const sf = doc.createElementNS(A, 'a:solidFill'), sc = doc.createElementNS(A, 'a:schemeClr'); sc.setAttribute('val', 'accent1');
          if (tint) { const t = doc.createElementNS(A, 'a:tint'); t.setAttribute('val', String(tint)); sc.appendChild(t); }
          sf.appendChild(sc);
          const before = ['headers', 'extLst'].map(n => kid(tcPr, n)).find(Boolean);
          before ? tcPr.insertBefore(sf, before) : tcPr.appendChild(sf);
        }
        if (head) for (const r of Array.from(tc.getElementsByTagNameNS(A, 'r'))) {
          let rPr = kid(r, 'rPr'); if (!rPr) { rPr = doc.createElementNS(A, 'a:rPr'); r.insertBefore(rPr, r.firstChild); }
          if (!rPr.hasAttribute('b')) rPr.setAttribute('b', '1');
          if (!['solidFill', 'gradFill', 'noFill'].some(n => kid(rPr, n))) {
            const sf = doc.createElementNS(A, 'a:solidFill'), sc = doc.createElementNS(A, 'a:schemeClr'); sc.setAttribute('val', 'lt1'); sf.appendChild(sc);
            const ln = kid(rPr, 'ln'); ln ? rPr.insertBefore(sf, ln.nextSibling) : rPr.insertBefore(sf, rPr.firstChild);
          }
        }
      }
    });
  }
}

async function processOffice(file, kind, ui) {
  await loadScript(CDN.jszip);
  const cfg = OFFICE[kind];
  const zip = await JSZip.loadAsync(file);
  const names = Object.keys(zip.files);
  const num = n => parseInt((n.match(/(\d+)\.xml$/) || [])[1]) || 0;
  const xmlNames = names.filter(n => cfg.parts.test(n)).sort((a, b) => {
    const g = n => /slides\/slide/.test(n) ? 0 : /notesSlide/.test(n) ? 2 : 1;
    return g(a) - g(b) || num(a) - num(b);
  });
  const media = names.filter(n => cfg.media.test(n));
  ui.total(xmlNames.length + media.length);
  const thumb = zip.file('docProps/thumbnail.jpeg') || zip.file('docProps/thumbnail.png');
  // мініатюра з файлу (часто порожня біла — таку не показуємо)
  if (thumb && ui.thumb) try { const tb = await thumb.async('blob'); const st0 = imageStats(await loadImage(tb)); if (st0.white < 0.97 && st0.bins > 3) ui.thumb(tb); } catch (e) {}
  let st = null;
  if (kind === 'pptx') { st = new PptxStyles(zip); await st.init(); ui.stage(1, 'read'); await preloadPptxFonts(zip, st); }
  let step = 0, allText = '';
  for (const name of xmlNames) {
    if (ui.cancelled()) throw new Error('cancelled');
    step++; ui.stage(step, 'translate');
    const xml = await zip.file(name).async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const pars = mergeLabelParagraphs(officeParagraphs(doc, cfg));
    const isSlide = kind === 'pptx' && /^ppt\/slides\/slide\d+\.xml$/.test(name);
    const snap = isSlide ? await snapshotBodies(doc, st, name) : null;
    if (pars.length) {
      allText += pars.map(p => p.full).join('\n') + '\n';
      const tagged = pars.map(paragraphToTagged);
      const context = (allText.length > 3800 ? allText.slice(0, 600) + '\n' : '') + pars.map(p => p.full).join('\n').slice(0, 3200);
      const tr = await translateTexts(tagged.map(t => t.tagged), context, true);
      const plainIdx = [];
      tr.forEach((t, i) => {
        if (tagged[i].simple || !t) return;
        const words = t.replace(/<[^>]+>/g, ' ').toLowerCase().match(/\p{L}{4,}/gu) || [];
        const src = pars[i].full.toLowerCase().match(/\p{L}{4,}/gu) || [];
        if (words.length - new Set(words).size > src.length - new Set(src).size) plainIdx.push(i);
      });
      if (plainIdx.length) {
        const again = await translateTexts(plainIdx.map(i => escXml(pars[i].full)), context, true);
        plainIdx.forEach((i, k) => {
          const p = pars[i]; p.parts.slice(1).forEach(x => x.ts.forEach(t => t.textContent = ''));
          tr[i] = again[k]; tagged[i].simple = true; p.parts = [p.parts[0]];
        });
      }
      const bodies = new Set();
      pars.forEach((par, i) => {
        if (!tr[i]) return;
        applyTranslation(par, tr[i], tagged[i].simple);
        const body = upTo(par.p, 'txBody'); if (body) bodies.add(body);
      });
      if (isSlide) try { bakeTableStyle(doc); } catch (e) { console.warn('tbl', e); }
      if (isSlide) for (const body of bodies) { const info = snap.map.get(body); if (info) try { fitBody(body, info, st); } catch (e) { console.warn('fit', e); } }
      // текст на передній план, щоб не ховався за картинками
      if (isSlide) {
        const front = new Set();
        pars.forEach(par => { const sp = upTo(par.p, 'sp'); if (sp && sp.parentNode) front.add(sp); });
        front.forEach(sp => sp.parentNode.appendChild(sp));
      }
      zip.file(name, new XMLSerializer().serializeToString(doc));
    }
    ui.done(step);
  }
  let mi = 0;
  const imgWorker = async () => {
    while (mi < media.length) {
      const name = media[mi++];
      if (ui.cancelled()) throw new Error('cancelled');
      const my = ++step; ui.stage(my, 'ocr');
      try {
        const data = await zip.file(name).async('blob');
        const typed = new Blob([data], { type: /\.png$/i.test(name) ? 'image/png' : 'image/jpeg' });
        const probe = await loadImage(typed);
        const s = imageStats(probe);
        const photo = s.white < 0.2 && s.bins > 200;
        if (!photo && probe.naturalWidth >= 100 && probe.naturalHeight >= 60 && probe.naturalWidth * probe.naturalHeight <= 16e6) {
          const { canvas, res } = await processImageBlob(typed, null, my, true, allText.slice(0, 2500));
          if (res.blocks.length) zip.file(name, await canvasToBlob(canvas, typed.type, 0.92));
          freeCanvas(canvas);
        }
      } catch (e) { if (e instanceof QuotaError) throw e; console.warn('image', name, e); }
      ui.done(my);
    }
  };
  await Promise.all([imgWorker(), imgWorker()]);
  const mime = kind === 'pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  return await zip.generateAsync({ type: 'blob', mimeType: mime, compression: 'DEFLATE' });
}

// розмір слайда (для правильних пропорцій у попередньому перегляді)
async function pptxInfo(buf) {
  await loadScript(CDN.jszip);
  const zip = await JSZip.loadAsync(buf);
  const pres = zip.file('ppt/presentation.xml');
  let w = 960, h = 540;
  if (pres) { const x = await pres.async('string'); const m = x.match(/<p:sldSz[^>]*cx="(\d+)"[^>]*cy="(\d+)"/); if (m) { w = +m[1]; h = +m[2]; } }
  const st = new PptxStyles(zip); await st.init();
  const fonts = await preloadPptxFonts(zip, st);
  return { ratio: h / w, fonts, theme: st.themeFonts, stack: fontStack };
}

window.Engine = { VERSION, CDN, LANG, setLang, loadScript, processPdf, processImage, processOffice, pagesToPdf, pptxInfo, fontStack, QuotaError, ensureLayoutFonts };
})();
