// Перевод через DeepL. Ключ хранится в переменной окружения DEEPL_KEY (Vercel → Settings → Environment Variables).
// POST { texts: [...], context?: "весь текст страницы", tags?: true, source?: "SV", target?: "UK" }  →  { translations: [...] }
const KEY = process.env.DEEPL_KEY || '';
const BASE = KEY.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
const MAX_CHARS = 40000;

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method' });
  if (!KEY) return res.status(500).json({ error: 'no_key' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const texts = Array.isArray(body.texts) ? body.texts.map(t => String(t == null ? '' : t)) : [];
    if (!texts.length) return res.status(200).json({ translations: [] });
    const total = texts.reduce((a, t) => a + t.length, 0);
    if (total > MAX_CHARS || texts.length > 400) return res.status(413).json({ error: 'too_big' });
    // DeepL: EN/PT/ZH як мова перекладу потребують варіанту
    const T_FIX = { EN: 'EN-GB', PT: 'PT-PT', ZH: 'ZH-HANS' };
    let target = String(body.target || 'UK').toUpperCase();
    target = T_FIX[target] || target;
    if (!/^[A-Z]{2}(-[A-Z]{2,4})?$/.test(target)) target = 'UK';
    // явна мова оригіналу: короткі підписи («Roten», «Bladen») DeepL інакше плутає з норвезькою/німецькою
    const source = /^[A-Z]{2}$/.test(String(body.source || '').toUpperCase()) ? String(body.source).toUpperCase() : '';
    const context = body.context ? String(body.context).slice(0, 4000) : undefined;

    const out = [];
    const call = async (chunk, useTags) => {
      const payload = { text: chunk, target_lang: target, preserve_formatting: true };
      if (source && source !== target.slice(0, 2)) payload.source_lang = source;
      if (context) payload.context = context;
      if (useTags) payload.tag_handling = 'xml';
      let r, tries = 0;
      while (true) {
        r = await fetch(BASE + '/v2/translate', {
          method: 'POST',
          headers: { 'Authorization': 'DeepL-Auth-Key ' + KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if ((r.status === 429 || r.status >= 500) && tries < 5) { tries++; await new Promise(s => setTimeout(s, 1000 * tries)); continue; }
        break;
      }
      return r;
    };
    for (let i = 0; i < texts.length; i += 50) {
      const chunk = texts.slice(i, i + 50);
      let r = await call(chunk, !!body.tags);
      if (r.status === 456) return res.status(456).json({ error: 'quota' });
      if (r.status === 400) {
        // один «плохой» текст не должен ронять весь файл: переводим по одному, без тегов; что не вышло — оставляем как есть
        console.error('deepl 400', (await r.text()).slice(0, 300));
        for (const t of chunk) {
          let rr = await call([t], !!body.tags);
          if (rr.status === 400 && body.tags) rr = await call([t], false);
          if (rr.status === 456) return res.status(456).json({ error: 'quota' });
          if (rr.ok) out.push((await rr.json()).translations[0].text);
          else { console.error('deepl skip', rr.status, (await rr.text()).slice(0, 200)); out.push(t); }
        }
        continue;
      }
      if (!r.ok) { const d = (await r.text()).slice(0, 300); console.error('deepl', r.status, d); return res.status(502).json({ error: 'deepl', status: r.status, detail: d }); }
      const j = await r.json();
      j.translations.forEach(t => out.push(t.text));
    }
    return res.status(200).json({ translations: out });
  } catch (e) {
    return res.status(500).json({ error: 'server', detail: String(e && e.message || e) });
  }
};
