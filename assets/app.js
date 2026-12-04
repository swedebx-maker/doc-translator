/* =====================================================================
   ІНТЕРФЕЙС
   ===================================================================== */
(function () {
'use strict';
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------- тексти інтерфейсу ---------------- */
const T = {
  uk: {
    brand: 'Переклад', navDocs: 'Документи', navFiles: 'Файли', navCode: 'За кодом', navHistory: 'Історія',
    dropTitle: 'Перетягніть файли сюди', dropSub: 'PDF, PowerPoint, Word або фото. Можна кілька файлів одразу.', pick: 'Вибрати файли',
    codeTitle: 'Відкрити за кодом', codePill: 'для класу', codeSub: 'Вчитель уже переклав файл? Введіть код із 5 символів — переклад відкриється одразу.', open: 'Відкрити',
    heroTitle: 'Переклад презентацій і документів', heroSub: 'Оформлення лишається як в оригіналі: шрифти, кольори, картинки, розташування. Текст на картинках теж перекладається.',
    feat1: 'PowerPoint і Word — файлом', feat2: 'PDF — з чітким текстом', feat3: 'Оригінал поруч з перекладом',
    recent: 'Нещодавні переклади', emptyHist: 'Тут з’являться ваші переклади', popular: 'Популярні напрямки',
    auto: 'Визначити мову', searchLang: 'Пошук мови',
    cancel: 'Скасувати', orig: 'Оригінал', trans: 'Переклад', exact: 'Як у PowerPoint', share: 'Код', savingShort: 'Зберігаю…',
    dlPdf: 'Завантажити PDF', dlPres: 'Завантажити PPTX', dlDoc: 'Завантажити DOCX',
    read: 'Читаю файл', ocr: 'Шукаю текст на картинках', translate: 'Перекладаю', paint: 'Верстаю переклад', queued: 'У черзі', done: 'Готово', error: 'Помилка',
    page: 'Сторінка {i} з {n}', part: 'Крок {i} з {n}', ocrLoad: 'Завантажую розпізнавання тексту… {p}%',
    hashing: 'Перевіряю, чи вже перекладали', cached: 'Вже перекладено раніше',
    codeLabel: 'Код для класу', shareNote: 'Учні відкривають цей сайт і вводять код — переклад відкриється одразу.', copy: 'Копіювати', copied: 'Скопійовано', close: 'Готово',
    notFound: 'Код не знайдено', noCloud: 'Коди ще не налаштовані на сервері',
    unsupported: '«{f}»: формат не підтримується. Збережіть як PDF.', keynote: '«{f}»: Keynote → Файл → Експорт → PDF, потім завантажте PDF.',
    oldOffice: '«{f}»: старий формат. Збережіть як .pptx/.docx або PDF.', tooBig: '«{f}»: файл завеликий (макс. 80 МБ).',
    quota: 'Ліміт перекладів на цей місяць вичерпано.', net: 'Немає зв’язку з сервером.', fail: 'Не вдалося перекласти. Спробуйте ще раз.',
    tapHint: 'Натисніть на текст — побачите оригінал', original: 'Оригінал',
    batchTitle: 'Ваші файли', batchSub: 'Готово {d} з {n}', addMore: 'Додати ще', batchHint: 'Натисніть на картку, щоб відкрити переклад',
    stillWorking: 'Ще перекладається…', officeNoCloud: 'Переклад готовий — завантажте файл', previewFail: 'Не вдалося показати попередній перегляд. Завантажте файл — у ньому все є.',
    pagesN: '{n} стор.', footer: 'Переклад — DeepL. Розпізнавання тексту — OCR.space / Tesseract.', sameLang: 'Мови однакові — оберіть іншу',
    exactNeedsCloud: 'Точний перегляд доступний після збереження', loading: 'Завантажую…'
  },
  sv: {
    brand: 'Översätt', navDocs: 'Dokument', navFiles: 'Filer', navCode: 'Med kod', navHistory: 'Historik',
    dropTitle: 'Dra filerna hit', dropSub: 'PDF, PowerPoint, Word eller foto. Flera filer samtidigt går bra.', pick: 'Välj filer',
    codeTitle: 'Öppna med kod', codePill: 'för klassen', codeSub: 'Har läraren redan översatt filen? Skriv koden med 5 tecken så öppnas översättningen direkt.', open: 'Öppna',
    heroTitle: 'Översätt presentationer och dokument', heroSub: 'Layouten blir som i originalet: typsnitt, färger, bilder och placering. Text i bilder översätts också.',
    feat1: 'PowerPoint och Word — som fil', feat2: 'PDF — med skarp text', feat3: 'Originalet bredvid översättningen',
    recent: 'Senaste översättningar', emptyHist: 'Här visas dina översättningar', popular: 'Populära språkpar',
    auto: 'Identifiera språk', searchLang: 'Sök språk',
    cancel: 'Avbryt', orig: 'Original', trans: 'Översättning', exact: 'Som i PowerPoint', share: 'Kod', savingShort: 'Sparar…',
    dlPdf: 'Ladda ner PDF', dlPres: 'Ladda ner PPTX', dlDoc: 'Ladda ner DOCX',
    read: 'Läser filen', ocr: 'Letar text i bilder', translate: 'Översätter', paint: 'Sätter översättningen', queued: 'I kö', done: 'Klar', error: 'Fel',
    page: 'Sida {i} av {n}', part: 'Steg {i} av {n}', ocrLoad: 'Laddar textigenkänning… {p}%',
    hashing: 'Kollar om filen redan är översatt', cached: 'Redan översatt',
    codeLabel: 'Kod för klassen', shareNote: 'Eleverna öppnar sidan och skriver koden — översättningen öppnas direkt.', copy: 'Kopiera', copied: 'Kopierat', close: 'Klar',
    notFound: 'Koden finns inte', noCloud: 'Koder är inte inställda på servern än',
    unsupported: '”{f}”: formatet stöds inte. Spara som PDF.', keynote: '”{f}”: Keynote → Arkiv → Exportera → PDF, ladda sedan upp PDF:en.',
    oldOffice: '”{f}”: gammalt format. Spara som .pptx/.docx eller PDF.', tooBig: '”{f}”: filen är för stor (max 80 MB).',
    quota: 'Månadens översättningskvot är slut.', net: 'Ingen kontakt med servern.', fail: 'Det gick inte att översätta. Försök igen.',
    tapHint: 'Tryck på texten för att se originalet', original: 'Original',
    batchTitle: 'Dina filer', batchSub: '{d} av {n} klara', addMore: 'Lägg till fler', batchHint: 'Tryck på ett kort för att öppna översättningen',
    stillWorking: 'Översätts fortfarande…', officeNoCloud: 'Översättningen är klar — ladda ner filen', previewFail: 'Förhandsvisningen gick inte att visa. Ladda ner filen — allt finns där.',
    pagesN: '{n} sid.', footer: 'Översättning — DeepL. Textigenkänning — OCR.space / Tesseract.', sameLang: 'Samma språk — välj ett annat',
    exactNeedsCloud: 'Exakt visning finns efter att filen sparats', loading: 'Laddar…'
  }
};
let UI = (() => { try { return localStorage.getItem('lang') || ((navigator.language || '').startsWith('sv') ? 'sv' : 'uk'); } catch (e) { return 'uk'; } })();
if (!T[UI]) UI = 'uk';
const t = (k, v) => (T[UI][k] || T.uk[k] || k).replace(/\{(\w+)\}/g, (_, x) => v && v[x] !== undefined ? v[x] : '');

/* ---------------- мови перекладу ---------------- */
const LANGS = ['SV', 'UK', 'EN', 'RU', 'DE', 'FR', 'ES', 'IT', 'PL', 'FI', 'NB', 'DA', 'NL', 'PT', 'TR', 'AR', 'CS', 'SK', 'SL', 'HU', 'RO', 'BG', 'EL', 'ET', 'LV', 'LT', 'ID', 'JA', 'KO', 'ZH'];
const PAIRS = [['SV', 'UK'], ['UK', 'SV'], ['EN', 'UK'], ['SV', 'EN'], ['DE', 'UK'], ['SV', 'RU'], ['EN', 'SV'], ['PL', 'UK'], ['SV', 'AR'], ['FR', 'UK'], ['ES', 'UK'], ['UK', 'EN']];
let LS = (() => { try { const v = JSON.parse(localStorage.getItem('pair') || 'null'); if (v && LANGS.includes(v.tgt) && (v.src === '' || LANGS.includes(v.src))) return v; } catch (e) {} return { src: 'SV', tgt: 'UK' }; })();
let _dn = {};
function langName(code) {
  if (!code) return t('auto');
  const key = UI + code;
  if (_dn[key]) return _dn[key];
  let n = code;
  try { n = new Intl.DisplayNames([UI === 'uk' ? 'uk' : 'sv'], { type: 'language' }).of(code.toLowerCase()) || code; } catch (e) {}
  return _dn[key] = n.charAt(0).toUpperCase() + n.slice(1);
}
const pairLabel = (s, g) => `${langName(s)} → ${langName(g)}`;
function savePair() { try { localStorage.setItem('pair', JSON.stringify(LS)); } catch (e) {} renderLangbar(); renderPairs(); }
function renderLangbar() {
  $('#src-btn span').textContent = langName(LS.src);
  $('#tgt-btn span').textContent = langName(LS.tgt);
  $('#swap').disabled = !LS.src;
}
function renderPairs() {
  $('#pairs').innerHTML = PAIRS.map(([s, g]) => `<button data-s="${s}" data-g="${g}" class="${s === LS.src && g === LS.tgt ? 'on' : ''}">${esc(pairLabel(s, g))}</button>`).join('');
}
$('#pairs').onclick = e => { const b = e.target.closest('button'); if (!b) return; LS = { src: b.dataset.s, tgt: b.dataset.g }; savePair(); window.scrollTo({ top: 0, behavior: 'smooth' }); };
$('#swap').onclick = () => { if (!LS.src) return; LS = { src: LS.tgt, tgt: LS.src }; savePair(); };
let POP = null;
function openLangPop(which, anchor) {
  POP = which;
  const pop = $('#langpop'), box = pop.querySelector('.pop-box');
  pop.classList.remove('hidden');
  const r = anchor.getBoundingClientRect();
  const w = Math.min(720, window.innerWidth - 24);
  box.style.left = Math.max(12, Math.min(window.innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
  box.style.top = (r.bottom + 8) + 'px';
  $('#lang-q').value = ''; $('#lang-q').placeholder = t('searchLang');
  renderLangGrid();
  if (window.innerWidth > 900) setTimeout(() => $('#lang-q').focus(), 30);
}
function renderLangGrid() {
  const q = $('#lang-q').value.trim().toLowerCase();
  const cur = POP === 'src' ? LS.src : LS.tgt;
  const list = LANGS.map(c => ({ c, n: langName(c) })).sort((a, b) => a.n.localeCompare(b.n, UI));
  const hit = x => !q || x.n.toLowerCase().includes(q) || x.c.toLowerCase() === q;
  let h = POP === 'src' && (!q || t('auto').toLowerCase().includes(q)) ? `<button class="auto ${cur === '' ? 'on' : ''}" data-c="">${esc(t('auto'))}</button>` : '';
  h += list.filter(hit).map(x => `<button data-c="${x.c}" class="${x.c === cur ? 'on' : ''}">${esc(x.n)}</button>`).join('');
  $('#lang-grid').innerHTML = h;
}
$('#lang-q').oninput = renderLangGrid;
$('#lang-q').onkeydown = e => { if (e.key === 'Enter') { const b = $('#lang-grid button'); if (b) b.click(); } if (e.key === 'Escape') closePop(); };
$('#lang-grid').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const c = b.dataset.c;
  if (POP === 'src') { if (c && c === LS.tgt) LS = { src: c, tgt: LS.src || (c === 'UK' ? 'SV' : 'UK') }; else LS.src = c; }
  else { if (c === LS.src) LS = { src: LS.tgt, tgt: c }; else LS.tgt = c; }
  savePair(); closePop();
};
function closePop() { $('#langpop').classList.add('hidden'); POP = null; }
$('#langpop').onclick = e => { if (e.target.id === 'langpop') closePop(); };
$('#lang-x').onclick = closePop;
$('#src-btn').onclick = e => openLangPop('src', e.currentTarget);
$('#tgt-btn').onclick = e => openLangPop('tgt', e.currentTarget);

/* ---------------- мова інтерфейсу і тема ---------------- */
function applyLang() {
  document.documentElement.lang = UI;
  _dn = {};
  $$('[data-t]').forEach(el => el.textContent = t(el.dataset.t));
  $$('#uilang button, #m-uilang button').forEach(b => b.classList.toggle('on', b.dataset.l === UI));
  renderLangbar(); renderPairs(); renderRecent(); renderBatch(); renderWork();
  if (CUR) viewerLabels();
}
$$('#uilang button, #m-uilang button').forEach(b => b.onclick = () => { UI = b.dataset.l; try { localStorage.setItem('lang', UI); } catch (e) {} applyLang(); });
function toggleTheme() {
  const th = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  document.documentElement.dataset.theme = th;
  document.querySelector('meta[name="theme-color"]').content = th === 'light' ? '#f4f5f8' : '#18181b';
  try { localStorage.setItem('theme', th); } catch (e) {}
}
$('#theme-btn').onclick = toggleTheme; $('#m-theme').onclick = toggleTheme;

let _toastT = 0;
function toast(msg, ms) {
  const el = $('#toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(_toastT); _toastT = setTimeout(() => el.classList.add('hidden'), ms || 3200);
}

/* ---------------- екрани і навігація ---------------- */
let SCREEN = 'home';
function show(id) {
  SCREEN = id;
  ['home', 'work', 'batch'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id));
  $('#view').classList.toggle('hidden', id !== 'view');
  document.body.style.overflow = id === 'view' ? 'hidden' : '';
  const nav = id === 'work' ? 'home' : id;
  $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === nav));
  if (id !== 'view') window.scrollTo(0, 0);
  if (id === 'batch') renderBatch();
}
function go(where) {
  if (where === 'batch') { if (BATCH.length) { show(BATCH.length === 1 && BATCH[0].status !== 'done' ? 'work' : 'batch'); if (BATCH.length === 1) WORK = BATCH[0]; renderWork(); renderBatch(); } return; }
  show('home');
  if (where === 'code') { const c = $('#code-card'); c.scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => $('#code').focus(), 350); $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === 'code')); }
  if (where === 'history') { $('#history-block').scrollIntoView({ behavior: 'smooth', block: 'start' }); $$('[data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === 'history')); }
}
$$('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
$('#brand').onclick = e => { e.preventDefault(); go('home'); };

/* ---------------- хмара (коди) ---------------- */
let CLOUD = null;
async function cloudOn() {
  if (CLOUD !== null) return CLOUD;
  try { const r = await fetch('/api/doc?cfg=1'); CLOUD = r.ok && (await r.json()).cloud; } catch (e) { CLOUD = false; }
  return CLOUD;
}
async function getDoc(q) { const r = await fetch('/api/doc?' + q); if (r.status === 404) return null; if (r.status === 503) throw new Error('noCloud'); if (!r.ok) throw new Error('net'); return r.json(); }
let _blobMod = null;
async function uploadBlob(p, blob) {
  if (!_blobMod) _blobMod = await import(Engine.CDN.blob);
  const res = await _blobMod.upload(p, blob, { access: 'public', handleUploadUrl: '/api/upload', contentType: blob.type || 'application/octet-stream' });
  return res.url;
}

/* ---------------- історія ---------------- */
function recentList() { try { return JSON.parse(localStorage.getItem('recent') || '[]'); } catch (e) { return []; } }
function addRecent(d) {
  const list = recentList().filter(r => r.code !== d.code);
  list.unshift({ code: d.code, title: d.title, kind: d.kind, n: d.pages ? d.pages.length : 0, src: d.src, tgt: d.tgt, at: Date.now() });
  try { localStorage.setItem('recent', JSON.stringify(list.slice(0, 12))); } catch (e) {}
  renderRecent();
}
const KIND_LABEL = { pdf: 'PDF', pptx: 'PPTX', docx: 'DOCX', image: 'IMG' };
function renderRecent() {
  const list = recentList(); const box = $('#recent');
  if (!list.length) { box.innerHTML = `<div class="empty">${esc(t('emptyHist'))}</div>`; return; }
  box.innerHTML = list.map(r => `<a href="?d=${r.code}" data-code="${r.code}"><span class="k ${r.kind || 'pdf'}">${KIND_LABEL[r.kind] || 'PDF'}</span>
    <span class="t"><b>${esc(r.title || r.code)}</b><small>${r.tgt ? esc(pairLabel(r.src, r.tgt)) : ''}</small></span><span class="c">${r.code}</span></a>`).join('');
  box.querySelectorAll('a').forEach(a => a.onclick = e => { e.preventDefault(); openCode(a.dataset.code); });
}

/* ---------------- відкриття за кодом ---------------- */
const codeInput = $('#code');
codeInput.oninput = () => { codeInput.value = codeInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); $('#err').textContent = ''; };
codeInput.onkeydown = e => { if (e.key === 'Enter') $('#open').click(); };
$('#open').onclick = () => { const c = codeInput.value.trim(); if (c.length === 5) openCode(c); else codeInput.focus(); };
async function openCode(code) {
  $('#err').textContent = '';
  try {
    const meta = await getDoc('code=' + encodeURIComponent(code));
    if (!meta) { show('home'); $('#err').textContent = t('notFound'); return; }
    const doc = fromMeta(meta);
    openViewer(doc); addRecent(doc);
    history.replaceState(null, '', '?d=' + meta.code);
  } catch (e) { show('home'); $('#err').textContent = t(e.message === 'noCloud' ? 'noCloud' : 'net'); }
}
function fromMeta(meta) {
  return { id: 'm' + meta.code, title: meta.title, kind: meta.kind, code: meta.code, status: 'done', src: meta.src || 'SV', tgt: meta.tgt || 'UK',
    fileUrl: meta.file, origUrl: meta.original,
    pages: (meta.pages || []).map(p => ({ w: p.w, h: p.h, pw: p.pw, ph: p.ph, uk: p.uk, sv: p.sv, bg: p.bg, blocks: p.blocks || [] })) };
}

/* ---------------- файли ---------------- */
function kindOf(f) {
  const n = (f.name || '').toLowerCase();
  if (n.endsWith('.pdf') || f.type === 'application/pdf') return 'pdf';
  if (n.endsWith('.pptx')) return 'pptx';
  if (n.endsWith('.docx')) return 'docx';
  if (/\.(jpe?g|png|webp)$/.test(n) || /^image\/(jpeg|png|webp)$/.test(f.type)) return 'image';
  if (n.endsWith('.key')) return 'keynote';
  if (/\.(ppt|doc|pps|odp|odt)$/.test(n)) return 'old';
  return 'unknown';
}
const fileInput = $('#file');
$('#pick').onclick = () => fileInput.click();
$('#batch-add').onclick = () => fileInput.click();
fileInput.onchange = () => { addFiles(fileInput.files); fileInput.value = ''; };
let _dragN = 0;
const canDrop = () => SCREEN === 'home' || SCREEN === 'batch' || SCREEN === 'work';
document.addEventListener('dragenter', e => { if (!e.dataTransfer || !Array.from(e.dataTransfer.types || []).includes('Files')) return; e.preventDefault(); _dragN++; if (canDrop()) { $('#dropveil').classList.remove('hidden'); $('#drop').classList.add('over'); } });
document.addEventListener('dragover', e => e.preventDefault());
document.addEventListener('dragleave', e => { e.preventDefault(); if (--_dragN <= 0) { _dragN = 0; $('#dropveil').classList.add('hidden'); $('#drop').classList.remove('over'); } });
document.addEventListener('drop', e => {
  e.preventDefault(); _dragN = 0; $('#dropveil').classList.add('hidden'); $('#drop').classList.remove('over');
  if (canDrop() && e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
});

/* ---------------- черга ---------------- */
let BATCH = [], WORK = null, RUNNING = false, _id = 0;
function addFiles(list) {
  const files = Array.from(list || []); if (!files.length) return;
  if (LS.src && LS.src === LS.tgt) return toast(t('sameLang'));
  const ok = [];
  for (const f of files) {
    const k = kindOf(f);
    if (k === 'keynote' || k === 'old' || k === 'unknown') { toast(t(k === 'unknown' ? 'unsupported' : k === 'old' ? 'oldOffice' : 'keynote', { f: f.name }), 4500); continue; }
    if (f.size > 80 * 1024 * 1024) { toast(t('tooBig', { f: f.name }), 4500); continue; }
    ok.push({ id: ++_id, file: f, kind: k, title: f.name.replace(/\.[^.]+$/, ''), status: 'queued', progress: 0, total: 1, doneSet: new Set(),
      stageKey: 'queued', stageArg: null, sub: '', src: LS.src, tgt: LS.tgt, thumb: null, color: (_id - 1) % CARD_COLORS.length });
  }
  if (!ok.length) return;
  const busy = BATCH.some(d => d.status === 'queued' || d.status === 'work');
  if (!busy) BATCH.forEach(d => d.cancelled = true), BATCH = [];
  BATCH.push(...ok);
  if (BATCH.length === 1) { WORK = BATCH[0]; show('work'); }
  else show('batch');
  render(); runQueue();
}
async function runQueue() {
  if (RUNNING) return; RUNNING = true;
  try { let d; while ((d = BATCH.find(x => x.status === 'queued'))) await processDoc(d); }
  finally { RUNNING = false; }
}
async function sha256(buf) { const h = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(h)).map(b => b.toString(16).padStart(2, '0')).join(''); }
async function cacheKey(buf, d) { const h = await sha256(buf); return sha256(new TextEncoder().encode(`${h}|${Engine.VERSION}|${d.src || 'auto'}|${d.tgt}`)); }
function makeUi(d) {
  const word = d.kind === 'pdf' || d.kind === 'image' ? 'page' : 'part';
  return {
    total: n => { d.total = Math.max(1, n); render(); },
    stage: (i, s) => { d.stageKey = s; d.stageArg = { i, n: d.total, word }; render(); },
    done: i => { d.doneSet.add(i); d.progress = d.doneSet.size / d.total; render(); },
    ocrLoad: p => { d.sub = t('ocrLoad', { p: Math.round(p * 100) }); render(); },
    thumb: blob => { if (d.thumb) URL.revokeObjectURL(d.thumb); d.thumb = URL.createObjectURL(blob); render(); },
    cancelled: () => !!d.cancelled
  };
}
async function processDoc(d) {
  d.status = 'work'; d.stageKey = 'hashing'; render();
  try {
    Engine.setLang(d.src, d.tgt);
    const buf = await d.file.arrayBuffer();
    let key = null; try { key = await cacheKey(buf, d); } catch (e) {}
    if (key && !new URLSearchParams(location.search).has('nocache') && await cloudOn()) {
      try {
        const meta = await getDoc('hash=' + key);
        if (meta) { Object.assign(d, fromMeta(meta), { id: d.id, status: 'done', progress: 1, cached: true }); if (!d.thumb && d.pages && d.pages[0]) d.thumb = d.pages[0].uk; addRecent(d); finished(d); return; }
      } catch (e) {}
    }
    if (d.cancelled) throw new Error('cancelled');
    const ui = makeUi(d);
    if (d.kind === 'pdf') d.pages = await Engine.processPdf(buf, ui);
    else if (d.kind === 'image') d.pages = await Engine.processImage(d.file, ui);
    else {
      d.fileBlob = await Engine.processOffice(new Blob([buf]), d.kind, ui);
      d.origBlob = d.file;
      d.fileName = d.title + ' (' + (d.tgt || 'UK') + ').' + d.kind;
      d.pages = [];
    }
    if (d.cancelled) throw new Error('cancelled');
    d.pages.forEach(p => { p.uk = URL.createObjectURL(p.ukBlob); p.sv = p.svBlob ? URL.createObjectURL(p.svBlob) : p.uk; });
    d.status = 'done'; d.progress = 1; d.saving = true;
    finished(d);
    saveDoc(d, key);
  } catch (e) {
    console.error(e);
    if (e && e.message === 'cancelled') { d.status = 'cancelled'; BATCH = BATCH.filter(x => x !== d); }
    else { d.status = 'error'; d.error = e instanceof Engine.QuotaError ? t('quota') : e && e.message === 'net' ? t('net') : t('fail'); if (WORK === d && SCREEN === 'work') toast(d.error, 5000); }
  }
  render();
}
function finished(d) {
  render();
  if (WORK === d && SCREEN === 'work') openViewer(d);
}
$('#w-cancel').onclick = () => { if (WORK) WORK.cancelled = true; BATCH = BATCH.filter(x => x !== WORK); WORK = null; show(BATCH.length ? 'batch' : 'home'); render(); };

async function saveDoc(d, key) {
  if (!(await cloudOn())) { d.saving = false; viewerSync(d); return; }
  try {
    const r0 = await fetch('/api/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'new' }) });
    const { code } = await r0.json();
    if (!code) throw new Error('code');
    const meta = { title: d.title, kind: d.kind, src: d.src, tgt: d.tgt, v: Engine.VERSION, pages: [], file: '', original: '' };
    let done = 0; const n = d.pages.length * 3 + (d.fileBlob ? 2 : 0);
    const tick = () => { done++; d.saveProgress = done / n; viewerSync(d); };
    if (d.fileBlob) {
      meta.file = await uploadBlob(`docs/${code}/file.${d.kind}`, d.fileBlob); tick();
      try { meta.original = await uploadBlob(`docs/${code}/original.${d.kind}`, d.origBlob); } catch (e) {} tick();
    }
    const urls = new Array(d.pages.length); let k = 0;
    await Promise.all(Array.from({ length: 3 }, async () => {
      while (k < d.pages.length) {
        const i = k++; const p = d.pages[i];
        const uk = await uploadBlob(`docs/${code}/p${i + 1}-uk.jpg`, p.ukBlob); tick();
        const sv = p.svBlob === p.ukBlob || !p.svBlob ? uk : await uploadBlob(`docs/${code}/p${i + 1}-sv.jpg`, p.svBlob); tick();
        const bg = p.bgBlob ? await uploadBlob(`docs/${code}/p${i + 1}-bg.jpg`, p.bgBlob) : ''; tick();
        urls[i] = { w: p.w, h: p.h, pw: p.pw, ph: p.ph, uk, sv, bg, blocks: p.blocks };
      }
    }));
    meta.pages = urls;
    const r = await fetch('/api/doc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'finish', code, hash: key, meta }) });
    if (!r.ok) throw new Error('finish');
    d.code = code; d.fileUrl = meta.file || d.fileUrl; d.origUrl = meta.original;
    addRecent(d);
    if (CUR === d) history.replaceState(null, '', '?d=' + code);
  } catch (e) { console.warn('save failed', e); d.saveFailed = true; }
  d.saving = false;
  viewerSync(d); render();
}

/* ---------------- відмальовка стану ---------------- */
let _raf = 0;
function render() { if (_raf) return; _raf = requestAnimationFrame(() => { _raf = 0; renderWork(); renderBatch(); renderNav(); }); }
function stageText(d) {
  if (d.status === 'queued') return t('queued');
  if (d.status === 'done') return d.cached ? t('cached') : t('done');
  if (d.status === 'error') return d.error || t('error');
  return t(d.stageKey) + (d.stageKey === 'hashing' ? '…' : '');
}
function subText(d) {
  if (d.status !== 'work' || !d.stageArg || d.total <= 1 && d.kind !== 'pdf') return d.sub || '';
  return t(d.stageArg.word, { i: d.stageArg.i, n: d.total });
}
function renderWork() {
  const d = WORK; if (!d) return;
  $('#w-kind').textContent = KIND_LABEL[d.kind] || ''; $('#w-kind').className = 'badge ' + d.kind;
  $('#w-title').textContent = d.title;
  $('#w-pair').textContent = pairLabel(d.src, d.tgt);
  $('#w-bar').style.width = Math.round(Math.max(d.status === 'work' ? 0.03 : 0, d.progress) * 100) + '%';
  $('#w-stage').textContent = stageText(d);
  $('#w-sub').textContent = subText(d);
}
function renderNav() {
  const n = BATCH.length;
  $('#nav-batch').classList.toggle('hidden', n < 2); $('#tab-batch').classList.toggle('hidden', n < 2);
  const busy = BATCH.filter(d => d.status !== 'done' && d.status !== 'error').length;
  $('#nav-batch-n').textContent = busy || ''; $('#nav-batch-n').classList.toggle('hidden', !busy);
}
const CARD_COLORS = [
  { c: '#4a8cf0', cd: '#2c62bd' }, { c: '#5cc46a', cd: '#3a9149' }, { c: '#f4f4f6', cd: '#c3c6cf', ct: '#1b1f27', light: 1 },
  { c: '#45bfc6', cd: '#288c93' }, { c: '#f08c2e', cd: '#bd6716' }, { c: '#8b7cf6', cd: '#5f50c8' }
];
function renderBatch() {
  const iso = $('#iso'); if (!iso) return;
  const n = BATCH.length;
  const doneN = BATCH.filter(d => d.status === 'done').length;
  $('#batch-sub').textContent = t('batchSub', { d: doneN, n });
  const cols = n <= 3 ? n : n === 4 ? 2 : 3, cols0 = cols;
  iso.style.setProperty('--cols', Math.max(1, cols));
  const have = new Map(Array.from(iso.children).map(el => [el.dataset.id, el]));
  BATCH.forEach((d, i) => {
    let el = have.get(String(d.id));
    if (!el) {
      const c = CARD_COLORS[d.color];
      el = document.createElement('div'); el.className = 'icard' + (c.light ? ' light' : ''); el.tabIndex = 0; el.dataset.id = d.id;
      el.style.cssText = `--c:${c.c};--cd:${c.cd};--ct:${c.ct || '#fff'};--z:${[0, 18, 8, 26, 4, 14][i % 6]}px;--d:${(i * 0.08).toFixed(2)}s`;
      el.innerHTML = `<div class="shade"></div><div class="slab s3"></div><div class="slab s2"></div><div class="slab s1"></div>
        <div class="face"><div class="thumb"></div><div class="nm"><span class="dot"></span><span class="tt"></span></div><div class="st"><span class="sx"></span><span class="pb"><i></i></span></div></div>`;
      el.onclick = () => openFromBatch(d);
      el.onkeydown = e => { if (e.key === 'Enter') openFromBatch(d); };
      iso.appendChild(el);
    }
    have.delete(String(d.id));
    el.classList.toggle('done', d.status === 'done'); el.classList.toggle('err', d.status === 'error');
    const th = el.querySelector('.thumb');
    if (d.thumb) { if (th.dataset.u !== d.thumb) { th.dataset.u = d.thumb; th.style.backgroundImage = `url("${d.thumb}")`; th.textContent = ''; } }
    else th.textContent = KIND_LABEL[d.kind];
    el.querySelector('.dot').textContent = (KIND_LABEL[d.kind] || '').slice(0, 4);
    el.querySelector('.tt').textContent = d.title;
    el.querySelector('.sx').textContent = d.status === 'done' && d.pages && d.pages.length ? t('done') + ' · ' + t('pagesN', { n: d.pages.length }) : stageText(d);
    const pb = el.querySelector('.pb');
    pb.classList.toggle('hidden', d.status !== 'work');
    pb.firstChild.style.width = Math.round(Math.max(0.04, d.progress) * 100) + '%';
  });
  have.forEach(el => el.remove());
  // карток може бути більше, ніж влазить на екран (телефон) — зменшуємо всю сцену
  requestAnimationFrame(() => {
    const sc = $('#iso-scale'), st = $('#iso-stage'); if (!sc || SCREEN !== 'batch') return;
    const cs = getComputedStyle(iso), cw = parseFloat(cs.getPropertyValue('--cw')) || 260, cols = Math.max(1, cols0), rows = Math.ceil(n / cols);
    const gw = cols * cw + (cols - 1) * 38, gh = rows * cw * 0.72 + (rows - 1) * 46;
    const a = 34 * Math.PI / 180, need = gw * Math.cos(a) + gh * Math.sin(a) + 40;   // ширина після повороту
    const cur = +sc.dataset.s || 1;
    const k = Math.min(1, (st.clientWidth - 8) / need);
    if (Math.abs(k - cur) > 0.01) { sc.dataset.s = k; sc.style.transform = `scale(${k})`; }
  });
}
function openFromBatch(d) {
  if (d.status === 'done') return openViewer(d);
  if (d.status === 'error') return toast(d.error || t('fail'));
  toast(t('stillWorking'));
}

/* =====================================================================
   ПЕРЕГЛЯД
   ===================================================================== */
let CUR = null, MODE = 'tr', EXACT = false, _io = null;
const isOffice = d => d.kind === 'pptx' || d.kind === 'docx';
function openViewer(d) {
  CUR = d; MODE = 'tr'; EXACT = false;
  show('view');
  viewerLabels();
  $('#v-pages').innerHTML = ''; $('#v-office').innerHTML = '';
  $('#v-frame').classList.add('hidden'); $('#v-frame').src = 'about:blank'; $('#v-msg').classList.add('hidden');
  $('#v-pages').classList.toggle('hidden', isOffice(d)); $('#v-office').classList.toggle('hidden', !isOffice(d));
  $('#v-body').scrollTop = 0;
  const hint = $('#v-hint');
  hint.classList.toggle('hidden', isOffice(d) || !(d.pages || []).some(p => p.blocks && p.blocks.length));
  hint.classList.remove('gone'); setTimeout(() => hint.classList.add('gone'), 3500);
  if (isOffice(d)) showOffice(); else buildPages(d);
  if (d.code) history.replaceState(null, '', '?d=' + d.code);
}
function viewerLabels() {
  const d = CUR; if (!d) return;
  $('#v-title').textContent = d.title || '';
  $('#v-pair').textContent = d.tgt ? pairLabel(d.src, d.tgt) : '';
  $$('#v-mode button').forEach(b => { b.classList.toggle('on', b.dataset.m === MODE); b.textContent = t(b.dataset.t); });
  $('#v-dl span').textContent = isOffice(d) ? t(d.kind === 'pptx' ? 'dlPres' : 'dlDoc') : t('dlPdf');
  viewerSync(d);
}
function viewerSync(d) {
  if (!CUR || CUR !== d) return;
  const b = $('#v-share');
  b.classList.toggle('hidden', !d.code && !d.saving);
  b.disabled = !d.code;
  b.querySelector('span').textContent = d.code ? t('share') + ' ' + d.code : t('savingShort') + (d.saveProgress ? ' ' + Math.round(d.saveProgress * 100) + '%' : '');
  $('#v-exact').classList.toggle('hidden', !(isOffice(d) && d.fileUrl && /^https:/.test(d.fileUrl)));
  $('#v-exact').classList.toggle('on', EXACT);
  if (isOffice(d) && !d.fileBlob && !d.fileUrl && !d.saving) { $('#v-msg').textContent = t('officeNoCloud'); $('#v-msg').classList.remove('hidden'); }
}
$('#v-back').onclick = () => {
  CUR = null; $('#v-frame').src = 'about:blank';
  history.replaceState(null, '', location.pathname);
  show(BATCH.length > 1 ? 'batch' : 'home'); render();
};
$$('#v-mode button').forEach(b => b.onclick = () => setMode(b.dataset.m));
function setMode(m) {
  if (MODE === m) return;
  MODE = m; hideTip();
  $$('#v-mode button').forEach(x => x.classList.toggle('on', x.dataset.m === m));
  if (isOffice(CUR)) { EXACT = false; showOffice(); } else refreshPages();
}

/* ---- PDF / картинки: сторінки одна під одною ---- */
function buildPages(d) {
  const box = $('#v-pages');
  if (_io) _io.disconnect();
  _io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) loadPage(e.target); }), { root: $('#v-body'), rootMargin: '900px 0px' });
  box.innerHTML = d.pages.map((p, i) => {
    const land = p.w > p.h;
    return `<div class="vpage" data-i="${i}" style="--pw:${land ? 1060 : 820}px"><div class="holder" style="aspect-ratio:${p.w}/${p.h}"><img alt="" draggable="false"><div class="hot"></div></div></div>`;
  }).join('');
  box.querySelectorAll('.vpage').forEach(el => _io.observe(el));
  updateCount();
}
function loadPage(el) {
  const p = CUR.pages[+el.dataset.i]; if (!p) return;
  const img = el.querySelector('img'), src = MODE === 'tr' ? p.uk : p.sv;
  if (img.dataset.src !== src) { img.dataset.src = src; img.src = src; }
  const hot = el.querySelector('.hot');
  if (hot.dataset.mode !== MODE) {
    hot.dataset.mode = MODE;
    hot.innerHTML = MODE === 'tr' ? (p.blocks || []).map((b, k) => `<i data-k="${k}" style="left:${b.x0 * 100}%;top:${b.y0 * 100}%;width:${(b.x1 - b.x0) * 100}%;height:${(b.y1 - b.y0) * 100}%"></i>`).join('') : '';
  }
}
function refreshPages() { $$('#v-pages .vpage').forEach(el => { const r = el.getBoundingClientRect(); if (r.bottom > -1200 && r.top < window.innerHeight + 1200) loadPage(el); else { const img = el.querySelector('img'); if (img.dataset.src) { img.removeAttribute('src'); delete img.dataset.src; el.querySelector('.hot').dataset.mode = ''; } } }); }

/* ---- PPTX / DOCX ---- */
const OFF = {};   // кеш відрендерених документів: key → element
async function showOffice() {
  const d = CUR, box = $('#v-office'), frame = $('#v-frame'), msg = $('#v-msg');
  msg.classList.add('hidden');
  if (EXACT && d.fileUrl) {
    box.classList.add('hidden'); frame.classList.remove('hidden');
    const u = MODE === 'orig' && d.origUrl ? d.origUrl : d.fileUrl;
    frame.src = 'https://view.officeapps.live.com/op/embed.aspx?src=' + encodeURIComponent(u);
    $('#v-nav').classList.add('hidden');
    return;
  }
  frame.classList.add('hidden'); frame.src = 'about:blank'; box.classList.remove('hidden'); $('#v-nav').classList.remove('hidden');
  const which = MODE === 'orig' ? 'orig' : 'tr';
  const key = d.id + ':' + which;
  Array.from(box.children).forEach(c => c.classList.toggle('hidden', c.dataset.key !== key));
  let el = box.querySelector(`[data-key="${key}"]`);
  if (el) { fitOffice(); updateCount(); return; }
  const src = which === 'orig' ? (d.origBlob || d.origUrl) : (d.fileBlob || d.fileUrl);
  if (!src) { msg.textContent = d.saving ? t('savingShort') : t('officeNoCloud'); msg.classList.remove('hidden'); return; }
  el = document.createElement('div'); el.dataset.key = key; el.className = 'ozoom';
  el.innerHTML = `<div class="vmsg" style="position:static">${esc(t('loading'))}</div>`;
  box.appendChild(el);
  try {
    const blob = typeof src === 'string' ? await (await fetch(src)).blob() : src;
    const buf = await blob.arrayBuffer();
    if (d.kind === 'pptx') await renderPptx(el, buf);
    else await renderDocx(el, buf);
    fitOffice(); updateCount();
  } catch (e) {
    console.error('preview', e); el.remove();
    msg.textContent = t('previewFail'); msg.classList.remove('hidden');
  }
}
const BASE_W = 960;
async function renderPptx(el, buf) {
  await Engine.loadScript(Engine.CDN.jszip);
  if (!window.pptxPreview) await Engine.loadScript(Engine.CDN.pptxPreview);
  const info = await Engine.pptxInfo(buf);
  const H = Math.round(BASE_W * info.ratio);
  el.innerHTML = '';
  const host = document.createElement('div'); el.appendChild(host);
  host.style.fontFamily = Engine.fontStack(info.theme.minor);   // шрифт теми, якщо в тексті не вказано інший
  const pv = window.pptxPreview.init(host, { width: BASE_W, height: H, mode: 'list' });
  await pv.preview(buf);
  // бібліотека іноді малює квадратики-маркери на порожніх рядках — прибираємо
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  let n; while ((n = walker.nextNode())) if (/[■▪◼▫◻]/.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(/[■▪◼▫◻]/g, '');
  // бібліотека ставить letter-spacing −4% і line-height 1.0, а PowerPoint «одинарний» = 1.2 — виправляємо
  host.querySelectorAll('span[style*="letter-spacing"]').forEach(x => {
    const ls = parseFloat(x.style.letterSpacing), fz = parseFloat(x.style.fontSize);
    if (ls < 0 && fz && Math.abs(ls + fz * 0.04) < 0.05) x.style.letterSpacing = 'normal';
  });
  host.querySelectorAll('p[style*="line-height"]').forEach(x => { const v = x.style.lineHeight; if (/^[\d.]+$/.test(v)) x.style.lineHeight = String(+v * 1.2); });
  host.querySelectorAll('[style*="font-family"]').forEach(x => { const first = x.style.fontFamily.split(',')[0].replace(/["']/g, '').trim(); if (first) x.style.fontFamily = Engine.fontStack(first); });
  el.dataset.w = BASE_W; el.dataset.h = H;
  el.__slides = () => Array.from(host.querySelectorAll('.pptx-preview-slide-wrapper'));
  el.__slides().forEach(s => { s.classList.add('oslide'); s.style.margin = '0 0 18px'; });
  try { await document.fonts.ready; } catch (e) {}
}
async function renderDocx(el, buf) {
  await Engine.loadScript(Engine.CDN.jszip);
  if (!window.docx) await Engine.loadScript(Engine.CDN.docxPreview);
  el.innerHTML = '';
  await window.docx.renderAsync(buf, el, null, { inWrapper: false, ignoreWidth: false, ignoreHeight: false, breakPages: true, className: 'docx' });
  el.querySelectorAll('section.docx').forEach(s => { s.classList.add('oslide'); s.style.margin = '0 0 18px'; });
  const w = Math.max(...Array.from(el.querySelectorAll('section.docx')).map(s => s.offsetWidth), 600);
  el.dataset.w = w;
  el.__slides = () => Array.from(el.querySelectorAll('section.docx'));
  try { await document.fonts.ready; } catch (e) {}
}
function fitOffice() {
  const el = Array.from($('#v-office').children).find(c => !c.classList.contains('hidden')); if (!el) return;
  const w = +el.dataset.w || BASE_W;
  const avail = $('#v-body').clientWidth - 32;
  const h = +el.dataset.h || 0;
  const availH = $('#v-body').clientHeight - 60;
  const z = Math.max(0.2, Math.min(1.25, avail / w, h ? availH / h : 9));
  el.style.zoom = z;
}
window.addEventListener('resize', () => { if (CUR && isOffice(CUR)) fitOffice(); if (SCREEN === 'batch') renderBatch(); });

/* ---- лічильник сторінок і навігація ---- */
function pageEls() {
  if (!CUR) return [];
  if (!isOffice(CUR)) return $$('#v-pages .vpage');
  const el = Array.from($('#v-office').children).find(c => !c.classList.contains('hidden'));
  return el && el.__slides ? el.__slides() : [];
}
function curIndex() {
  const els = pageEls(); const body = $('#v-body'); const mid = body.getBoundingClientRect().top + body.clientHeight * 0.35;
  let k = 0; els.forEach((e, i) => { if (e.getBoundingClientRect().top <= mid) k = i; });
  return k;
}
function updateCount() { const n = pageEls().length; $('#v-count').textContent = n ? `${curIndex() + 1} / ${n}` : ''; $('#v-nav').classList.toggle('hidden', n < 2 || EXACT); }
function gotoPage(i) {
  const els = pageEls(); if (!els.length) return;
  i = Math.max(0, Math.min(els.length - 1, i));
  const body = $('#v-body');
  body.scrollTo({ top: body.scrollTop + els[i].getBoundingClientRect().top - body.getBoundingClientRect().top - 16, behavior: 'smooth' });
}
let _sc = 0;
$('#v-body').addEventListener('scroll', () => { if (_sc) return; _sc = requestAnimationFrame(() => { _sc = 0; updateCount(); hideTip(); }); }, { passive: true });
$('#v-prev').onclick = () => gotoPage(curIndex() - 1);
$('#v-next').onclick = () => gotoPage(curIndex() + 1);
document.addEventListener('keydown', e => {
  if (SCREEN !== 'view' || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); gotoPage(curIndex() + 1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); gotoPage(curIndex() - 1); }
  else if (e.key.toLowerCase() === 'o') setMode(MODE === 'tr' ? 'orig' : 'tr');
  else if (e.key === 'Escape') { if (!$('#tip').classList.contains('hidden')) hideTip(); else $('#v-back').click(); }
});

/* ---- оригінал під пальцем ---- */
const tip = $('#tip');
$('#v-pages').addEventListener('click', e => {
  const hit = e.target.closest('.hot i');
  if (!hit) return hideTip();
  const pg = hit.closest('.vpage'); const b = CUR.pages[+pg.dataset.i].blocks[+hit.dataset.k]; if (!b) return;
  tip.innerHTML = `<div class="k">${esc(t('original'))}</div><div class="o">${esc(b.sv)}</div><div class="u">${esc(b.uk)}</div>`;
  tip.classList.remove('hidden');
  const r = hit.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
  const x = Math.min(window.innerWidth - tw - 10, Math.max(10, r.left + r.width / 2 - tw / 2));
  let y = r.bottom + 10; if (y + th > window.innerHeight - 80) y = Math.max(70, r.top - th - 10);
  tip.style.left = x + 'px'; tip.style.top = y + 'px';
  e.stopPropagation();
});
function hideTip() { tip.classList.add('hidden'); }

/* ---- точний перегляд (Office Online) ---- */
$('#v-exact').onclick = () => { EXACT = !EXACT; viewerSync(CUR); showOffice(); };

/* ---- завантаження ---- */
$('#v-dl').onclick = async () => {
  const d = CUR; if (!d) return;
  const btn = $('#v-dl'); btn.disabled = true;
  try {
    if (isOffice(d)) {
      const blob = d.fileBlob || await (await fetch(d.fileUrl)).blob();
      saveAs(blob, d.fileName || (d.title + ' (' + (d.tgt || 'UK') + ').' + d.kind));
    } else {
      Engine.setLang(d.src, d.tgt);
      const blob = await Engine.pagesToPdf(d.pages, async (p, which) => {
        if (which === 'bg') return p.bgBlob || await (await fetch(p.bg)).blob();
        return p.ukBlob || await (await fetch(p.uk)).blob();
      });
      saveAs(blob, (d.title || 'pereklad') + ' (' + (d.tgt || 'UK') + ').pdf');
    }
  } catch (e) { console.error(e); toast(t('fail')); }
  btn.disabled = false;
};
function saveAs(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/* ---- код для класу ---- */
$('#v-share').onclick = () => {
  if (!CUR || !CUR.code) return;
  const link = location.origin + location.pathname + '?d=' + CUR.code;
  $('#s-code').textContent = CUR.code; $('#s-link').textContent = link.replace(/^https?:\/\//, '');
  $('#s-qr').src = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&margin=0&data=' + encodeURIComponent(link);
  $('#share').classList.remove('hidden');
};
$('#s-close').onclick = () => $('#share').classList.add('hidden');
$('#share').onclick = e => { if (e.target.id === 'share') $('#share').classList.add('hidden'); };
$('#s-copy').onclick = async () => {
  try { await navigator.clipboard.writeText(location.origin + location.pathname + '?d=' + CUR.code); $('#s-copy').textContent = t('copied'); setTimeout(() => $('#s-copy').textContent = t('copy'), 1500); } catch (e) {}
};

/* ---------------- старт ---------------- */
applyLang();
(function boot() {
  const q = new URLSearchParams(location.search);
  const d = q.get('d');
  if (d) openCode(d.toUpperCase());
  cloudOn();
})();
window.App = { addFiles, get BATCH() { return BATCH; }, get CUR() { return CUR; } };
})();
