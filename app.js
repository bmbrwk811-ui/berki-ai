/* ============================================================
   Berki AI — client-only chat app with pooled free API keys
   Keys and chats live in this browser only. No server, no tracking.
   ============================================================ */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/* Berki AI: the Worker proxy that holds keys server-side.
   Leave empty to run on the visitor's own keys only. The app also accepts a
   per-device URL in Settings -> Keys, which wins over this constant. */
const CLOUD_BASE = 'https://berki-cloud.bmbrwk811.workers.dev';
/* Optional access token for the cloud. Leave empty while the cloud is open.
   Note: anything shipped in this file is readable by anyone who opens the site. */
const CLOUD_TOKEN = '';
const cloudUrl = () => String((S && S.cloudUrl) || CLOUD_BASE || '').replace(/\/+$/, '');

const PROVIDERS = [
  {
    id: 'cloud', name: 'Berki AI', letter: 'B', color: '#25204D',
    cloud: true, keysUrl: '',
    hint: 'جاهز بدون أي مفتاح: المفاتيح محفوظة على السيرفر.',
    models: [{ id: 'berki-cloud', label: 'Berki AI', note: 'تلقائي · بدون مفتاح' }]
  },
  {
    id: 'google', name: 'Google AI Studio', letter: 'G', color: '#4285F4',
    api: 'gemini', keysUrl: 'https://aistudio.google.com/apikey',
    hint: 'مجاني بدون كرت. افتح aistudio.google.com واضغط Get API key.',
    models: [
      { id: 'gemini-4-hydrogen', label: 'Gemini Hydrogen', note: 'سريع · مجاني' },
      { id: 'gemini-helium', label: 'Gemini Helium', note: 'أذكى · مجاني' },
      { id: 'gemma-4-31b-it', label: 'Gemma 4 31B', note: 'مفتوح المصدر · مجاني' }
    ]
  },
  {
    id: 'groq', name: 'Groq', letter: 'Q', color: '#F55036',
    base: 'https://api.groq.com/openai/v1', keysUrl: 'https://console.groq.com/keys',
    hint: 'أسرع استجابة. من console.groq.com اعمل مفتاح مجاني.',
    models: [
      { id: 'qwen/qwen3.8-27b', label: 'Qwen 3.8 27B', note: 'متوازن · مجاني' },
      { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', note: 'كبير · مجاني' }
    ]
  },
  {
    id: 'openrouter', name: 'OpenRouter', letter: 'O', color: '#6B4EF2',
    base: 'https://openrouter.ai/api/v1', keysUrl: 'https://openrouter.ai/keys',
    hint: 'مفتاح واحد لعدة نماذج مجانية. من openrouter.ai/keys.',
    models: [
      { id: 'google/gemma-4-31b-it:free', label: 'Gemma 4 31B (free)', note: 'مجاني' },
      { id: 'z-ai/glm-5.3:free', label: 'GLM 5.3 (free)', note: 'مجاني' },
      { id: 'openrouter/free', label: 'Free Models Router', note: 'يختار نموذج مجاني تلقائياً' }
    ]
  },
  {
    id: 'nvidia', name: 'NVIDIA NIM', letter: 'N', color: '#76B900',
    base: 'https://integrate.api.nvidia.com/v1', keysUrl: 'https://build.nvidia.com',
    hint: 'نماذج مفتوحة كبيرة ببلاش مقابل رقم هاتف. المفتاح من build.nvidia.com.',
    models: [
      { id: 'qwen/qwen4-35b-a3b', label: 'Qwen 4 35B', note: 'مفتوح · مجاني' },
      { id: 'nvidia/nemotron-3-ultra-550b-a55b', label: 'Nemotron 3 Ultra', note: 'ضخم · مجاني' },
      { id: 'moonshotai/kimi-k3.1-pro', label: 'Kimi K3.1 Pro', note: 'سياق طويل · مجاني' }
    ]
  }
];
/* Adding a provider = one entry here. Adding a model = one line in its models[],
   or type any model id in the Models tab and it is kept on this device. */
const P = Object.fromEntries(PROVIDERS.map(p => [p.id, p]));
const modelLabel = (pid, mid) => (P[pid]?.models.find(m => m.id === mid)?.label) || mid;

const STORE = 'berki.ai.v1';
const defaults = {
  keys: {}, enabled: {}, modelOn: {}, custom: {}, order: PROVIDERS.map(p => p.id),
  lang: 'ar', theme: 'dark', stream: true, sysPrompt: '',
  chats: [], activeId: null, deep: false, short: false, usage: {}, cache: {}, cloudUrl: '', cloudToken: ''
};
let S = structuredClone(defaults);

function load() {
  try {
    const raw = localStorage.getItem(STORE);
    if (raw) S = Object.assign(structuredClone(defaults), JSON.parse(raw));
  } catch (e) { /* storage blocked: run in memory */ }
  const known = PROVIDERS.map(p => p.id);
  S.order = (S.order || []).filter(id => known.includes(id));
  for (const id of known) if (!S.order.includes(id)) S.order.unshift(id);
}
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(S)); } catch (e) {
    // quota blown by image data: strip images and retry once
    try {
      S.chats.forEach(c => c.msgs.forEach(m => { if (m.img) { m.img = null; m.imgTag = true; } }));
      localStorage.setItem(STORE, JSON.stringify(S));
    } catch (e2) { }
  }
}

/* ---------- i18n ---------- */
const T = {
  ar: {
    'brand.sub': 'مساعدك الذكي', 'nav.new': 'محادثة جديدة', 'nav.home': 'الرئيسية', 'nav.chats': 'المحادثات',
    'nav.keys': 'المفاتيح والمزودون', 'nav.models': 'النماذج', 'nav.settings': 'الإعدادات', 'nav.tools': 'أدوات', 'bnav.new': 'جديدة',
    'nav.guide': 'دليل البدء', 'nav.lang': 'اللغة: العربية', 'nav.theme': 'الوضع الليلي',
    'user.sub': 'Berki AI · مجاني', 'meter.label': 'المفاتيح الفعّالة', 'keys.add': 'أضف مفتاح',
    'top.private': 'محادثة خاصة', 'home.sub': 'شو بدك نعمل اليوم؟',
    'card1.t': 'اكتب كود', 'card1.d': 'كود جاهز مع شرح بالعربي',
    'card2.t': 'اشرح فكرة', 'card2.d': 'شرح مبسّط مع أمثلة',
    'card3.t': 'ترجم نص', 'card3.d': 'عربي ↔ إنجليزي بأسلوب طبيعي',
    'card4.t': 'لخّص ملف', 'card4.d': 'نقاط مرتبة من أي نص',
    'composer.ph': 'اسأل Berki AI', 'chip.deep': 'تفكير عميق', 'chip.short': 'رد قصير',
    'chip.file': 'مرفق', 'chip.img': 'صورة', 'call.title': 'مكالمة فيديو', 'sheet.camera': 'الكاميرا', 'sheet.photos': 'الصور', 'sheet.files': 'الملفات', 'sheet.addons': 'المكونات الإضافية', 'sheet.deep': 'فكّر بعمق أكبر', 'disclaimer': 'Berki AI ممكن يغلط. تأكد من المعلومات المهمة.',
    'hist.title': 'سجل المحادثات', 'hist.search': 'ابحث في المحادثات...', 'hist.all': 'الكل',
    'hist.pinned': 'مثبتة', 'hist.new': 'محادثة جديدة',
    'tab.keys': 'المفاتيح', 'tab.models': 'النماذج', 'tab.general': 'عام', 'tab.help': 'دليل البدء',
    'today': 'اليوم', 'yesterday': 'أمس', 'older': 'أقدم', 'empty.hist': 'ما في محادثات بعد. ابدأ واحدة جديدة.',
    'no.key': 'لا يوجد مفتاح', 'install': 'ثبّت التطبيق'
  },
  en: {
    'brand.sub': 'Your AI assistant', 'nav.new': 'New chat', 'nav.home': 'Home', 'nav.chats': 'Chats',
    'nav.keys': 'Keys & providers', 'nav.models': 'Models', 'nav.settings': 'Settings', 'nav.tools': 'Tools', 'bnav.new': 'New',
    'nav.guide': 'Getting started', 'nav.lang': 'Language: English', 'nav.theme': 'Dark mode',
    'user.sub': 'Berki AI · Free', 'meter.label': 'Active keys', 'keys.add': 'Add key',
    'top.private': 'Private chat', 'home.sub': 'What would you like to do today?',
    'card1.t': 'Write code', 'card1.d': 'Ready code with an explanation',
    'card2.t': 'Explain a topic', 'card2.d': 'Plain language with examples',
    'card3.t': 'Translate', 'card3.d': 'Arabic ↔ English, natural tone',
    'card4.t': 'Summarise a file', 'card4.d': 'Clean bullets from any text',
    'composer.ph': 'Ask anything, or type / for commands...', 'chip.deep': 'Deep think', 'chip.short': 'Short answers',
    'chip.file': 'Attach', 'chip.img': 'Image', 'call.title': 'Video call', 'sheet.camera': 'Camera', 'sheet.photos': 'Photos', 'sheet.files': 'Files', 'sheet.addons': 'Add-ons', 'sheet.deep': 'Think deeper', 'disclaimer': 'Berki AI can make mistakes. Check important info.',
    'hist.title': 'Chat history', 'hist.search': 'Search chats...', 'hist.all': 'All',
    'hist.pinned': 'Pinned', 'hist.new': 'New chat',
    'tab.keys': 'Keys', 'tab.models': 'Models', 'tab.general': 'General', 'tab.help': 'Guide',
    'today': 'Today', 'yesterday': 'Yesterday', 'older': 'Older', 'empty.hist': 'No chats yet. Start a new one.',
    'no.key': 'No key yet', 'install': 'Install app'
  }
};
const t = k => (T[S.lang] && T[S.lang][k]) || T.ar[k] || k;

/* ---------- utils ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function toast(msg, ms = 2800) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), ms);
}
const todayKey = () => new Date().toISOString().slice(0, 10);
/* ---------- answer cache (on-device, no quota used) ---------- */
function normQ(s) {
  return String(s || '')
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
    .replace(/\u0649/g, '\u064A')
    .replace(/\u0629/g, '\u0647')
    .replace(/[\u0660-\u0669]/g, d => String('\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d)))
    .toLowerCase()
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function cacheKey(q) { return normQ(q) + '|' + (S.deep ? 'd' : '') + (S.short ? 's' : ''); }
function pruneCache() {
  const keys = Object.keys(S.cache || {});
  if (keys.length <= 200) return;
  keys.sort((a, b) => (S.cache[a].ts || 0) - (S.cache[b].ts || 0));
  for (const k of keys.slice(0, keys.length - 200)) delete S.cache[k];
}
function cacheStats() {
  const keys = Object.keys(S.cache || {});
  let bytes = 0, hits = 0;
  for (const k of keys) { bytes += (S.cache[k].t || '').length + k.length; hits += S.cache[k].hits || 0; }
  return { count: keys.length, kb: Math.round(bytes / 1024), hits };
}

function relTime(ts) {
  const d = new Date(ts), now = new Date();
  const hm = d.toLocaleTimeString(S.lang === 'ar' ? 'ar-EG' : 'en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === now.toDateString()) return hm;
  const yd = new Date(now); yd.setDate(now.getDate() - 1);
  if (d.toDateString() === yd.toDateString()) return S.lang === 'ar' ? 'أمس' : 'Yesterday';
  return d.toLocaleDateString(S.lang === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short' });
}
function activeChat() { return S.chats.find(c => c.id === S.activeId) || null; }
function newChat() {
  const c = { id: uid(), title: '', msgs: [], ts: Date.now(), pinned: false };
  S.chats.unshift(c); S.activeId = c.id; save(); renderAll(); $('#input').focus();
  return c;
}

/* ---------- markdown-lite (text escaped first, so model output cannot inject HTML) ---------- */
function md(src) {
  let out = esc(src || '');
  const blocks = [];
  out = out.replace(/```([\w+-]*)\n([\s\S]*?)```/g, (m, lang, code) => {
    blocks.push('<pre><button class="copy" type="button">copy</button><code>' + code.replace(/\n$/, '') + '</code></pre>');
    return '\u0000B' + (blocks.length - 1) + '\u0000';
  });
  out = out.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  out = out.replace(/^#{1,6}\s+(.*)$/gm, (m, x) => '<h3>' + x + '</h3>');
  out = out.replace(/^\s*[-*+]\s+(.*)$/gm, '<li>$1</li>');
  out = out.replace(/^\s*\d+[.)]\s+(.*)$/gm, '<li>$1</li>');
  out = out.replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>').replace(/<\/ul>\s*<ul>/g, '');
  out = out.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
           .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1<em>$2</em>')
           .replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  out = out.replace(/(^|[\s>])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  out = out.replace(/^&gt;\s?(.*)$/gm, '<blockquote>$1</blockquote>');
  out = out.replace(/^---+$/gm, '<hr>');
  out = out.split(/\n{2,}/).map(chunk => {
    const c = chunk.trim();
    if (!c) return '';
    if (/^\u0000B\d+\u0000$/.test(c)) return c;
    if (/^<(h1|h2|h3|ul|ol|pre|blockquote|hr|li|table)/.test(c)) return c;
    return '<p>' + c.replace(/\n/g, '<br>') + '</p>';
  }).join('');
  return out.replace(/\u0000B(\d+)\u0000/g, (m, i) => blocks[+i]);
}

/* ---------- pool ---------- */
function modelsFor(pid) {
  const base = (P[pid] && P[pid].models) || [];
  const extra = (S.custom && S.custom[pid]) || [];
  return base.concat(extra);
}
function pool() {
  const out = [];
  for (const pid of S.order) {
    const prov = P[pid]; if (!prov) continue;
    if (prov.cloud) {
      if (!cloudUrl() || S.enabled[pid] === false) continue;
      out.push({ pid: pid, mid: 'berki-cloud', label: 'Berki AI', key: (S.cloudToken || '').trim() });
      continue;
    }
    const key = (S.keys[pid] || '').trim();
    if (!key || S.enabled[pid] === false) continue;
    for (const m of modelsFor(pid)) {
      if (S.modelOn[pid + '/' + m.id] === false) continue;
      out.push({ pid, mid: m.id, label: m.label || m.id, key });
    }
  }
  return out;
}
const activeKeyCount = () => PROVIDERS.filter(p => p.cloud ? (!!cloudUrl() && S.enabled[p.id] !== false) : ((S.keys[p.id] || '').trim() && S.enabled[p.id] !== false)).length;

/* ---------- render ---------- */
function applyLang() {
  const ar = S.lang === 'ar';
  document.documentElement.lang = ar ? 'ar' : 'en';
  document.documentElement.dir = ar ? 'rtl' : 'ltr';
  $$('[data-i18n]').forEach(el => { const k = el.dataset.i18n; if (k) el.textContent = t(k); });
  $$('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  const themeParam = new URLSearchParams(location.search).get('theme');
if (themeParam === 'dark' || themeParam === 'light') S.theme = themeParam;
document.body.dataset.theme = S.theme;
  const h = new Date().getHours();
  const greet = ar
    ? (h < 12 ? 'صباح الخير، ' : h < 17 ? 'نهارك سعيد، ' : 'مساء الخير، ')
    : (h < 12 ? 'Good morning, ' : h < 18 ? 'Good afternoon, ' : 'Good evening, ');
  $('#hello').innerHTML = esc(greet) + '<em>' + esc(ar ? 'بركي' : 'Berki') + '</em>';
}

function renderMeter() {
  const n = activeKeyCount();
  $('#keyMeter').textContent = n + ' / ' + PROVIDERS.length;
  $('#keyBar').style.width = Math.round((n / PROVIDERS.length) * 100) + '%';
  $('#chatCount').textContent = String(S.chats.length);
  const pl = pool();
  const pd = $('#poolDot'); if (pd) pd.className = 'dot ' + (pl.length ? '' : 'off');
  const mn = $('#modelName'); if (mn) mn.textContent = 'Berki AI';
}

function renderHomeNote() {
  const el = $('#homeNote');
  if (pool().length) { el.innerHTML = ''; return; }
  el.innerHTML =
    '<div class="note"><svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg>' +
    '<div><b>' + (S.lang === 'ar' ? 'ضيف مفتاحك الأول لتبلّش.' : 'Add your first key to start.') + '</b><br>' +
    (S.lang === 'ar'
      ? 'المفاتيح بتتخزن على جهازك إنت بس، وما بتطلع لأي سيرفر.'
      : 'Keys are stored on your device only and never sent anywhere but the provider.') +
    '<br><button class="mini primary" style="margin-top:8px" data-modal="keys">' + (S.lang === 'ar' ? 'أضف مفتاح' : 'Add key') + '</button></div></div>';
}

function renderChat() {
  const c = activeChat();
  const home = $('#home'), chat = $('#chat');
  if (!c || !c.msgs.length) {
    home.hidden = false; chat.hidden = true; chat.innerHTML = '';
    renderHomeNote();
    return;
  }
  home.hidden = true; chat.hidden = false;
  chat.innerHTML = c.msgs.map((m, i) => {
    const isUser = m.role === 'user';
    const who = isUser ? (S.lang === 'ar' ? 'إنت' : 'You') : 'Berki AI';
    const tag = '';   // provider and model names stay out of the UI
    const cacheTag = (!isUser && m.cached) ? '<span class="tag" style="background:var(--gold-soft);color:#6b4d12;border-color:rgba(232,179,78,.5)">' + (S.lang === 'ar' ? 'من المخزن' : 'from cache') + '</span>' : '';
    const imgEl = (m.img || m.imgTag)
      ? (m.img ? '<img class="msg-img" src="' + m.img + '" alt="">' : '<span class="tag">' + (S.lang === 'ar' ? 'صورة' : 'image') + '</span>')
      : '';
    const body = isUser
      ? (imgEl ? '<div class="msg-imgs">' + imgEl + '</div>' : '') + '<div class="prose">' + md(m.text) + '</div>'
      : '<div class="prose" id="msg' + i + '">' + md(m.text || '') + (m.pending ? '<span class="cursor"></span>' : '') + '</div>';
    const acts = isUser ? '' :
      '<div class="actions">' +
      '<button class="act" data-copy="' + i + '"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>' + (S.lang === 'ar' ? 'نسخ' : 'Copy') + '</button>' +
      (i === c.msgs.length - 1 ? '<button class="act" data-regen="' + i + '"><svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/></svg>' + (S.lang === 'ar' ? 'أعد' : 'Retry') + '</button>' : '') +
      '</div>';
    return '<div class="msg ' + (isUser ? 'user' : 'bot') + '">' +
      '<div class="who">' + (isUser ? 'ب' : '✦') + '</div>' +
      '<div class="body"><div class="name">' + who + tag + cacheTag + '</div>' + body + (m.err ? '<div class="note err" style="margin-top:9px"><svg viewBox="0 0 24 24"><path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.6 17a2 2 0 0 0 1.7 3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/></svg><div>' + esc(m.err) + '</div></div>' : '') + acts + '</div></div>';
  }).join('');
  const sc = $('#scroll'); sc.scrollTop = sc.scrollHeight;
}

function renderHist() {
  const q = ($('#search').value || '').trim().toLowerCase();
  const filter = $('.seg button[aria-pressed="true"]').dataset.filter;
  let list = S.chats.slice().sort((a, b) => b.ts - a.ts);
  if (filter === 'pinned') list = list.filter(c => c.pinned);
  if (q) list = list.filter(c => (c.title || '') .toLowerCase().includes(q) || c.msgs.some(m => (m.text || '').toLowerCase().includes(q)));
  const now = new Date(), yd = new Date(now); yd.setDate(now.getDate() - 1);
  const groups = { today: [], yesterday: [], older: [] };
  for (const c of list) {
    const d = new Date(c.ts);
    if (d.toDateString() === now.toDateString()) groups.today.push(c);
    else if (d.toDateString() === yd.toDateString()) groups.yesterday.push(c);
    else groups.older.push(c);
  }
  const el = $('#histList');
  if (!list.length) { el.innerHTML = '<div class="empty">' + t('empty.hist') + '</div>'; return; }
  const item = c => {
    const first = c.msgs.find(m => m.role === 'user');
    const prev = c.msgs.filter(m => m.role === 'assistant').pop();
    const title = c.title || (first ? first.text.slice(0, 34) : (S.lang === 'ar' ? 'محادثة جديدة' : 'New chat'));
    const sub = prev ? prev.text.replace(/[#*`>\n]/g, ' ').slice(0, 40) : (S.lang === 'ar' ? 'فاضية' : 'Empty');
    return '<button class="hitem" data-id="' + c.id + '" aria-current="' + (c.id === S.activeId) + '">' +
      '<span class="tile">' + (c.pinned ? ICON_PIN : ICON_CHAT) + '</span>' +
      '<span class="txt"><span class="t">' + esc(title) + '</span><span class="p">' + esc(sub) + '</span></span>' +
      '<span class="tools">' +
      '<button data-pin="' + c.id + '" aria-label="تثبيت"><svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z"/><path d="M12 15v5"/></svg></button>' +
      '<button data-del="' + c.id + '" aria-label="حذف"><svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13"/></svg></button>' +
      '</span></button>';
  };
  el.innerHTML = Object.entries(groups).filter(([, v]) => v.length).map(([k, v]) =>
    '<div class="hist-day">' + t(k) + '</div>' + v.map(item).join('')
  ).join('');
}

function renderAll() { applyLang(); renderMeter(); renderChat(); renderHist(); }

/* ---------- providers ---------- */
let CURRENT = null;

function httpErr(res, bodyText) {
  const e = new Error('HTTP ' + res.status);
  e.status = res.status;
  e.detail = (bodyText || '').slice(0, 300);
  return e;
}
async function* sseLines(res) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i); buf = buf.slice(i + 2);
      for (const line of block.split('\n')) {
        if (!line.startsWith('data:')) continue;
        const d = line.slice(5).trim();
        if (d && d !== '[DONE]') yield d;
      }
    }
  }
}
async function streamOne(entry, history, sys, onDelta, signal, opts) {
  const noStream = !!(opts && opts.noStream);
  if (entry.pid === 'google') {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/' + entry.mid +
      ':streamGenerateContent?alt=sse&key=' + encodeURIComponent(entry.key);
    const body = {
      contents: history.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })),
      generationConfig: { temperature: 0.85, maxOutputTokens: 3000 }
    };
    if (sys) body.systemInstruction = { parts: [{ text: sys }] };
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    if (!res.ok) throw httpErr(res, await res.text().catch(() => ''));
    for await (const data of sseLines(res)) {
      let j; try { j = JSON.parse(data); } catch (e) { continue; }
      if (j.error) { const e = new Error(j.error.message || 'error'); e.status = j.error.code; throw e; }
      const parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || [];
      for (const p of parts) if (p.text) onDelta(p.text);
    }
    return;
  }
  const base = entry.pid === 'cloud' ? cloudUrl() + '/v1' : P[entry.pid].base;
  const headers = { 'Content-Type': 'application/json' };
  if (entry.pid === 'cloud') { if (entry.key) headers['x-berki-token'] = entry.key; }
  else headers.Authorization = 'Bearer ' + entry.key;
  if (entry.pid === 'openrouter') { headers['X-Title'] = 'Berki AI'; headers['HTTP-Referer'] = location.origin || 'https://berki.ai'; }
  const msgs = (sys ? [{ role: 'system', content: sys }] : []).concat(history.map(m => {
    if (m.img) return { role: m.role, content: [
      { type: 'text', text: m.text || ' ' },
      { type: 'image_url', image_url: { url: m.img } }
    ] };
    return { role: m.role, content: m.text };
  }));
  const res = await fetch(base + '/chat/completions', {
    method: 'POST', headers, signal,
    body: JSON.stringify({ model: entry.mid, messages: msgs, stream: !noStream, temperature: 0.85, max_tokens: 3000 })
  });
  if (!res.ok) throw httpErr(res, await res.text().catch(() => ''));
  if (noStream) {
    const j = await res.json();
    const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
    if (!text) { const e = new Error('empty non-stream answer'); e.status = 0; throw e; }
    onDelta(text);
    return;
  }
  for await (const data of sseLines(res)) {
    let j; try { j = JSON.parse(data); } catch (e) { continue; }
    if (j.error) { const e = new Error(j.error.message || 'error'); e.status = j.error.code; throw e; }
    const d = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
    if (d) onDelta(d);
  }
}

function systemPrompt() {
  const ar = S.lang === 'ar';
  let p = ar
    ? 'أنت Berki AI، مساعد ذكي ودود. جاوب بنفس لغة المستخدم، وبعربية واضحة إذا كتب بالعربي. كون دقيق وما تخترع معلومات، وإذا ما بتعرف قول ما بتعرف. استخدم Markdown لما يناسب (عناوين، نقاط، كود).'
    : 'You are Berki AI, a friendly, precise assistant. Reply in the user\'s language. Never invent facts; say when you are unsure. Use Markdown where it helps (headings, lists, code).';
  if (S.deep) p += ar ? '\nفكّر خطوة خطوة قبل الجواب، واشرح الأسباب باختصار.' : '\nThink step by step before answering, and show brief reasoning.';
  if (S.short) p += ar ? '\nخلّي الجواب قصير جداً، نقاط بس بدون مقدمات.' : '\nKeep answers very short: bullets only, no preamble.';
  if (S.sysPrompt.trim()) p += '\n' + S.sysPrompt.trim();
  return p;
}

function paint(bot, chat) {
  const i = chat.msgs.indexOf(bot);
  const el = document.getElementById('msg' + i);
  if (el) el.innerHTML = md(bot.text) + (bot.pending ? '<span class="cursor"></span>' : '');
  const sc = $('#scroll');
  if (sc.scrollHeight - sc.scrollTop - sc.clientHeight < 240) sc.scrollTop = sc.scrollHeight;
}

async function runTurn(chat, bot) {
  const entries = pool();
  if (!entries.length) {
    bot.pending = false;
    bot.err = S.lang === 'ar'
      ? 'ما في مفتاح فعّال. ضيف مفتاح Google أو Groq أو OpenRouter من «المفاتيح».'
      : 'No active key. Add a Google, Groq or OpenRouter key under Keys.';
    save(); renderAll(); return;
  }
  const history = chat.msgs.filter(m => m !== bot && !m.pending && (m.text || m.img)).map(m => ({ role: m.role, text: m.text || '', img: m.img || null }));
  const sys = systemPrompt();
  let lastErr = null;
  for (let n = 0; n < entries.length; n++) {
    const e = entries[n];
    bot.pid = e.pid; bot.model = e.mid; bot.text = ''; bot.err = null; bot.pending = true;
    renderChat();
    const ctrl = new AbortController();
    CURRENT = { ctrl, chat, bot };
    try {
      try {
        await streamOne(e, history, sys, delta => {
          bot.text += delta;
          if (S.stream) paint(bot, chat);
        }, ctrl.signal);
      } catch (streamErr) {
        if (streamErr.name === 'AbortError') throw streamErr;
        // a provider that stalls mid-stream: retry this same provider once without streaming
        if (e.pid === 'cloud' && !bot.text.trim()) {
          toast(S.lang === 'ar' ? 'البث تعطّل، بجرّب بدون بث' : 'Stream stalled, retrying without it');
          const ctrl2 = new AbortController();
          CURRENT = { ctrl: ctrl2, chat, bot };
          await streamOne(e, history, sys, delta => {
            bot.text += delta;
            if (S.stream) paint(bot, chat);
          }, ctrl2.signal, { noStream: true });
        } else throw streamErr;
      }
      bot.pending = false; CURRENT = null;
      const bi = chat.msgs.indexOf(bot);
      const prev = chat.msgs[bi - 1];
      if (prev && prev.role === 'user' && bot.text.trim() && chat.msgs.filter(m => m.role === 'user').length === 1) {
        S.cache = S.cache || {};
        S.cache[cacheKey(prev.text)] = { t: bot.text, m: bot.model, p: bot.pid, ts: Date.now(), hits: 0 };
        pruneCache();
      }
      const day = todayKey();
      S.usage[day] = S.usage[day] || {};
      S.usage[day][e.pid] = (S.usage[day][e.pid] || 0) + 1;
      chat.ts = Date.now();
      save(); renderAll();
      if (n > 0) toast((S.lang === 'ar' ? 'انتقلنا لـ ' : 'Switched to ') + e.label);
      return;
    } catch (err) {
      CURRENT = null;
      if (err.name === 'AbortError') {
        bot.pending = false;
        if (!bot.text.trim()) { const i = chat.msgs.indexOf(bot); if (i >= 0) chat.msgs.splice(i, 1); }
        save(); renderAll(); return;
      }
      lastErr = err;
      bot.pending = false;
      if (err.status === 401 || err.status === 403) {
        toast((S.lang === 'ar' ? 'مفتاح ' : 'Key for ') + P[e.pid].name + (S.lang === 'ar' ? ' مرفوض' : ' rejected'));
      }
      if (n < entries.length - 1) {
        toast((S.lang === 'ar' ? 'تعذّر على ' : 'Failed on ') + e.label + (S.lang === 'ar' ? '، بجرّب التالي' : ', trying next'));
      }
    }
  }
  bot.pending = false;
  const code = lastErr && lastErr.status ? ' (' + lastErr.status + ')' : '';
  bot.err = S.lang === 'ar'
    ? 'ما قدرنا نكمل الجواب. جرّب مرة ثانية أو بدّل النموذج' + code + '.'
    : 'Could not finish the answer. Try again or switch model' + code + '.';
  save(); renderAll();
}

async function send(text, img) {
  const clean = (text || '').trim();
  if (!clean && !img) return;
  if (!clean && img) text = S.lang === 'ar' ? 'شو في بهالصورة؟' : 'What is in this image?';
  let chat = activeChat();
  if (!chat) chat = newChat();
  const firstUser = !chat.msgs.some(m => m.role === 'user');
  const key = cacheKey(clean);
  const hit = !img && firstUser && S.cache[key];
  chat.msgs.push({ role: 'user', text: clean, img: img || null, ts: Date.now() });
  if (hit) {
    hit.hits = (hit.hits || 0) + 1; hit.ts = Date.now();
    if (!chat.title) chat.title = clean.replace(/\s+/g, ' ').slice(0, 42);
    chat.msgs.push({ role: 'assistant', text: hit.t, model: hit.m, pid: hit.p, cached: true, ts: Date.now() });
    chat.ts = Date.now();
    $('#input').value = ''; autoGrow(); setSendState();
    save(); renderAll();
    toast(S.lang === 'ar' ? 'من المخزن — ما استهلكنا من رصيدك ✅' : 'From cache — no quota used ✅');
    return;
  }
  if (!chat.title) chat.title = clean.replace(/\s+/g, ' ').slice(0, 42);
  chat.ts = Date.now();
  const bot = { role: 'assistant', text: '', model: '', pid: '', pending: true };
  chat.msgs.push(bot);
  $('#input').value = ''; autoGrow(); setSendState();
  save(); renderAll();
  await runTurn(chat, bot);
}

/* ---------- settings modal ---------- */
let currentTab = 'models';

function openModal(tab) {
  currentTab = tab || currentTab;
  $$('#tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === currentTab)));
  $('#modalTitle').textContent = currentTab === 'keys' ? (S.lang === 'ar' ? 'المفاتيح والمزودون' : 'Keys & providers')
    : currentTab === 'models' ? (S.lang === 'ar' ? 'النماذج والترتيب' : 'Models & order')
    : currentTab === 'general' ? (S.lang === 'ar' ? 'الإعدادات العامة' : 'Settings')
    : (S.lang === 'ar' ? 'دليل البدء' : 'Getting started');
  renderTab();
  $('#backdrop').classList.add('open');
}
function closeModal() { $('#backdrop').classList.remove('open'); }

function renderTab() {
  const body = $('#modalBody');
  if (currentTab === 'keys') currentTab = 'general';   // keys live on the server now, no key UI
  if (currentTab === 'models') currentTab = 'general'; // providers are hidden from the UI
  if (currentTab === 'keys') {
    const today = S.usage[todayKey()] || {};
    const cu = cloudUrl();
    const cloudCard =
      '<div class="prov" style="border-color:var(--lav);background:linear-gradient(180deg,var(--lav-soft),transparent)">' +
        '<div class="prov-head">' +
          '<span class="logo" style="background:#25204D">B</span>' +
          '<span class="nm">Berki AI</span>' +
          '<span class="st ' + (cu ? 'on' : '') + '">' + (cu ? (S.lang === 'ar' ? 'مضبوط' : 'connected') : (S.lang === 'ar' ? 'غير مضبوط' : 'not set')) + '</span>' +
        '</div>' +
        '<div class="row">' +
          '<input type="text" id="cloudUrl" dir="ltr" placeholder="https://berki-cloud.YOURNAME.workers.dev" value="' + esc(S.cloudUrl || CLOUD_BASE || '') + '" spellcheck="false">' +
          '<button class="mini primary" data-savecloud="1">' + (S.lang === 'ar' ? 'حفظ' : 'Save') + '</button>' +
        '</div>' +
        '<div class="row">' +
          '<input type="password" id="cloudToken" dir="ltr" placeholder="' + (S.lang === 'ar' ? 'توكن الوصول (اختياري)' : 'access token (optional)') + '" value="' + esc(S.cloudToken || '') + '">' +
          '<button class="mini" data-testcloud="1">' + (S.lang === 'ar' ? 'اختبر' : 'Test') + '</button>' +
        '</div>' +
        '<p class="hint">' + (S.lang === 'ar'
          ? 'هاي هي السحابة: المفاتيح محفوظة على سيرفر Berki AI، فالتطبيق بيشتغل بدون ما تحط مفتاح. الصق رابط الـ Worker وبس. وهي أول مزود بينجرّب قبل المفاتيح اليدوية.'
          : 'This is the cloud: keys live on the Berki AI server, so the app works with no key. Paste the Worker URL. Tried first, before any manual key.') + '</p>' +
      '</div>';
    body.innerHTML = cloudCard + PROVIDERS.filter(p => !p.cloud).map(p => {
      const key = S.keys[p.id] || '';
      const on = !!key.trim() && S.enabled[p.id] !== false;
      return '<div class="prov">' +
        '<div class="prov-head">' +
          '<span class="logo" style="background:' + p.color + '">' + p.letter + '</span>' +
          '<span class="nm">' + p.name + '</span>' +
          '<span class="st ' + (on ? 'on' : '') + '">' + (on ? (S.lang === 'ar' ? 'مفعل' : 'active') : (S.lang === 'ar' ? 'بدون مفتاح' : 'no key')) + '</span>' +
        '</div>' +
        '<div class="row">' +
          '<input type="password" id="key-' + p.id + '" placeholder="' + (S.lang === 'ar' ? 'الصق المفتاح هنا' : 'Paste the key') + '" value="' + esc(key) + '" autocomplete="off" spellcheck="false">' +
          '<button class="mini primary" data-savekey="' + p.id + '">' + (S.lang === 'ar' ? 'حفظ' : 'Save') + '</button>' +
        '</div>' +
        '<div class="row">' +
          '<button class="mini" data-testkey="' + p.id + '">' + (S.lang === 'ar' ? 'اختبر الاتصال' : 'Test') + '</button>' +
          (key ? '<button class="mini" data-togglekey="' + p.id + '">' + (S.enabled[p.id] === false ? (S.lang === 'ar' ? 'تفعيل' : 'Enable') : (S.lang === 'ar' ? 'إيقاف مؤقت' : 'Pause')) + '</button>' : '') +
          (key ? '<button class="mini danger" data-delkey="' + p.id + '">' + (S.lang === 'ar' ? 'حذف' : 'Remove') + '</button>' : '') +
          '<span class="hint" style="margin-inline-start:auto">' + (today[p.id] || 0) + (S.lang === 'ar' ? ' طلب اليوم' : ' today') + '</span>' +
        '</div>' +
        '<p class="hint">' + p.hint + ' <a href="' + p.keysUrl + '" target="_blank" rel="noopener">' + p.keysUrl.replace('https://', '') + '</a></p>' +
      '</div>';
    }).join('') +
    '<p class="hint">' + (S.lang === 'ar'
      ? 'المفاتيح بتتخزن في متصفحك إنت (localStorage) وبتنبعث بس للمزود صاحبها. أي حدا بيستخدم جهازك بيقدر يشوفها، فلا تشارك جهازك مع حدا.'
      : 'Keys are stored in this browser (localStorage) and sent only to their provider. Anyone using this device could read them.') + '</p>';
  }

  if (currentTab === 'models') {
    body.innerHTML = '<p class="hint">' + (S.lang === 'ar'
      ? 'الترتيب من فوق لتحت هو ترتيب التجربة. إذا فشل نموذج أو خلص حده، البوت بينتقل للي بعده لحاله.'
      : 'Top to bottom is the try order. If a model fails or hits its limit, the app moves to the next one.') + '</p>' +
      S.order.map((pid, i) => {
        const p = P[pid];
        return '<div class="prov"><div class="prov-head">' +
          '<span class="logo" style="background:' + p.color + '">' + p.letter + '</span>' +
          '<span class="nm">' + p.name + '</span>' +
          '<button class="mini" data-up="' + pid + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button>' +
          '<button class="mini" data-down="' + pid + '" ' + (i === S.order.length - 1 ? 'disabled' : '') + '>↓</button>' +
          '</div>' + modelsFor(pid).map(m => {
            const k = pid + '/' + m.id;
            const on = S.modelOn[k] !== false;
            return '<div class="switch" style="padding:6px 0"><div><div class="lbl">' + m.label + '</div><div class="desc">' + m.note + ' · ' + m.id + '</div></div>' +
              '<button class="toggle" aria-pressed="' + on + '" data-model="' + k + '" aria-label="' + m.label + '"></button></div>';
          }).join('') +
          '<div class="row" style="margin-top:8px">' +
            '<input type="text" id="addm-' + pid + '" placeholder="' + (S.lang === 'ar' ? 'أضف أي معرّف نموذج (اختياري)' : 'Add any model id (optional)') + '">' +
            '<button class="mini" data-addmodel="' + pid + '">' + (S.lang === 'ar' ? 'أضف' : 'Add') + '</button>' +
          '</div>' +
          ((S.custom && S.custom[pid] && S.custom[pid].length) ? S.custom[pid].map(m =>
            '<div class="switch" style="padding:6px 0"><div><div class="lbl">' + esc(m.label || m.id) + '</div><div class="desc">' + esc(m.id) + ' · ' + (S.lang === 'ar' ? 'مضاف منك' : 'added by you') + '</div></div>' +
            '<button class="mini danger" data-delmodel="' + pid + '|' + esc(m.id) + '">' + (S.lang === 'ar' ? 'حذف' : 'Remove') + '</button></div>').join('') : '') +
          '</div>';
      }).join('');
  }

  if (currentTab === 'general') {
    body.innerHTML =
      '<div class="field"><label>' + (S.lang === 'ar' ? 'لغة الواجهة' : 'Interface language') + '</label>' +
      '<select id="setLang"><option value="ar"' + (S.lang === 'ar' ? ' selected' : '') + '>العربية</option><option value="en"' + (S.lang === 'en' ? ' selected' : '') + '>English</option></select></div>' +
      '<div class="switch"><div><div class="lbl">' + (S.lang === 'ar' ? 'الوضع الليلي' : 'Dark mode') + '</div><div class="desc">' + (S.lang === 'ar' ? 'أريح للعين بالليل' : 'Easier at night') + '</div></div>' +
        '<button class="toggle" id="setTheme" aria-pressed="' + (S.theme === 'dark') + '"></button></div>' +
      '<div class="switch"><div><div class="lbl">' + (S.lang === 'ar' ? 'كتابة الرد حرف بحرف' : 'Stream the answer') + '</div><div class="desc">' + (S.lang === 'ar' ? 'طفيها إذا النت ضعيف' : 'Turn off on a slow connection') + '</div></div>' +
        '<button class="toggle" id="setStream" aria-pressed="' + S.stream + '"></button></div>' +
      '<div class="field"><label>' + (S.lang === 'ar' ? 'تعليمات دائمة للبوت (اختياري)' : 'Custom instructions (optional)') + '</label>' +
        '<textarea id="setSys" rows="3" placeholder="' + (S.lang === 'ar' ? 'مثال: احكي معي بالشامي وخليك مختصر' : 'e.g. Always answer briefly') + '">' + esc(S.sysPrompt) + '</textarea></div>' +
      '<div class="switch"><div><div class="lbl">' + (S.lang === 'ar' ? 'مخزن الأجوبة' : 'Answer cache') + '</div><div class="desc">' +
        (S.lang === 'ar'
          ? cacheStats().count + ' جواب · ' + cacheStats().kb + ' كب · وفّر ' + cacheStats().hits + ' طلب'
          : cacheStats().count + ' answers · ' + cacheStats().kb + ' KB · saved ' + cacheStats().hits + ' requests') +
        '</div></div><button class="mini" id="clearCache">' + (S.lang === 'ar' ? 'مسح' : 'Clear') + '</button></div>' +
      '<p class="hint">' + (S.lang === 'ar'
        ? 'كل سؤال تسأله أول مرة بينحفظ جوابه على جهازك. إذا رجعت سألته بنفس الصياغة، بيجاوبك من المخزن فوراً وبدون ما ياخد من رصيد أي مزود.'
        : 'The first time you ask something, the answer is saved on your device. Ask it again the same way and it answers from the cache instantly, using no provider quota.') + '</p>' +
      '<button class="mini danger" id="wipe" style="align-self:flex-start">' + (S.lang === 'ar' ? 'حذف كل المحادثات والمفاتيح' : 'Delete all chats and keys') + '</button>';
  }

  if (currentTab === 'help') {
    const steps = S.lang === 'ar' ? [
      ['1', 'جيب مفتاح Google', 'افتح aistudio.google.com، سجّل بحساب جوجل، اضغط <b>Get API key</b> وانسخ المفتاح. مجاني بدون كرت.', 'https://aistudio.google.com/apikey'],
      ['2', 'جيب مفتاح Groq', 'افتح console.groq.com، اعمل حساب، وروح على <b>API Keys</b> واعمل مفتاح جديد. أسرع استجابة بالمجان.', 'https://console.groq.com/keys'],
      ['3', 'جيب مفتاح OpenRouter', 'افتح openrouter.ai، اعمل مفتاح من <b>Keys</b>. فيه نماذج مجانية كتير بنفس المفتاح.', 'https://openrouter.ai/keys'],
      ['4', 'الصقهم هون', 'روح لتبويب «المفاتيح»، الصق كل مفتاح بمكانه واضغط حفظ، وبعدها «اختبر الاتصال».', null]
    ] : [
      ['1', 'Get a Google key', 'Open aistudio.google.com, sign in, hit <b>Get API key</b> and copy it. Free, no card.', 'https://aistudio.google.com/apikey'],
      ['2', 'Get a Groq key', 'Open console.groq.com, create an account, then <b>API Keys</b> → new key. Fastest free responses.', 'https://console.groq.com/keys'],
      ['3', 'Get an OpenRouter key', 'Open openrouter.ai and create a key under <b>Keys</b>. Many free models behind one key.', 'https://openrouter.ai/keys'],
      ['4', 'Paste them here', 'Open the Keys tab, paste each key, save, then Test.', null]
    ];
    body.innerHTML = steps.map(([n, title, text, url]) =>
      '<div class="prov"><div class="prov-head"><span class="logo" style="background:var(--indigo)">' + n + '</span><span class="nm">' + title + '</span></div>' +
      '<p class="hint">' + text + '</p>' +
      (url ? '<a class="mini" style="align-self:flex-start;text-decoration:none" href="' + url + '" target="_blank" rel="noopener">' + url.replace('https://', '') + '</a>' : '') +
      '</div>').join('') +
      '<p class="hint">' + (S.lang === 'ar'
        ? 'ملاحظة صريحة: ما في شي «مجاني للأبد» مضمون. الشركات بتغيّر حدودها بدون إشعار، ولهذا البوت بيبدّل المزود لحاله لما واحد يفشل. الحدود المجانية الحالية بتشوفها بصفحة كل مزود.'
        : 'Honest note: nothing free is guaranteed forever. Providers change limits without notice, which is why this app fails over automatically. Check each provider page for current limits.') + '</p>';
  }
}

async function testCloud() {
  const url = (($('#cloudUrl') && $('#cloudUrl').value) || cloudUrl() || '').trim().replace(/\/+$/, '');
  if (!url) { toast(S.lang === 'ar' ? 'حط رابط السحابة أول' : 'Paste the cloud URL first'); return; }
  toast(S.lang === 'ar' ? 'عم نختبر السحابة...' : 'Testing cloud...');
  try {
    const r = await fetch(url + '/health', { headers: S.cloudToken ? { 'x-berki-token': S.cloudToken } : {} });
    const j = await r.json();
    if (!r.ok || !j.ok) {
      const counts = j && j.providers ? Object.entries(j.providers).filter(([, n]) => n > 0).length : 0;
      toast(S.lang === 'ar'
        ? 'السحابة موجودة بس ما في مفاتيح محفوظة عليها بعد (' + counts + ')'
        : 'Cloud reachable but no provider keys stored yet (' + counts + ')', 5000);
      return;
    }
    const live = Object.entries(j.providers).filter(([, n]) => n > 0).map(([k, n]) => k + '×' + n).join(', ');
    toast((S.lang === 'ar' ? 'السحابة شغالة ✅ ' : 'Cloud OK ✅ ') + live, 5000);
  } catch (e) {
    toast((S.lang === 'ar' ? 'ما وصلنا للسحابة: ' : 'Cloud unreachable: ') + e.message, 5000);
  }
}

async function testProvider(pid) {
  if (pid === 'cloud') return testCloud();
  const p = P[pid];
  const key = (S.keys[pid] || '').trim();
  if (!key) { toast(S.lang === 'ar' ? 'حط المفتاح أول' : 'Save a key first'); return; }
  const model = p.models[0].id;
  toast(S.lang === 'ar' ? 'عم نختبر ' + p.name + '...' : 'Testing ' + p.name + '...');
  try {
    if (pid === 'google') {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'ping' }] }], generationConfig: { maxOutputTokens: 1 } })
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    } else {
      const base = P[pid].base;
      const r = await fetch(base + '/chat/completions', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 })
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
    }
    toast(S.lang === 'ar' ? 'المفتاح شغال ✅' : 'Key works ✅');
  } catch (e) {
    toast((S.lang === 'ar' ? 'المفتاح ما اشتغل: ' : 'Key failed: ') + e.message, 4200);
  }
}

/* ---------- events ---------- */
function autoGrow() {
  const el = $('#input');
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 180) + 'px';
}
const ICON_CHAT = '<svg viewBox="0 0 24 24"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.9 8.9 0 0 1-3.8-.9L3 21l1.9-4.9A8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z"/></svg>';
const ICON_PIN = '<svg viewBox="0 0 24 24"><path d="M9 4h6l-1 6 4 4H6l4-4-1-6Z"/><path d="M12 14v6"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 24 24"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" stroke="none"/></svg>';
const ICON_UP = '<svg viewBox="0 0 24 24"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';
const ICON_WAVE = '<svg viewBox="0 0 24 24"><path d="M5 10v4M9 6v12M13 8v8M17 11v2"/></svg>';
function setSendState() {
  const btn = $('#send');
  const busy = !!CURRENT;
  const has = !!($('#input').value.trim() || PENDING_IMG);
  btn.disabled = !busy && !has;
  btn.classList.toggle('stop', busy);
  btn.innerHTML = busy ? ICON_STOP : (has ? ICON_UP : ICON_WAVE);
  btn.setAttribute('aria-label', busy ? (S.lang === 'ar' ? 'إيقاف' : 'Stop') : (S.lang === 'ar' ? 'إرسال' : 'Send'));
}
function closeDrawers() { $('#side').classList.remove('open'); $('#hist').classList.remove('open'); $('#scrim').classList.remove('open'); }

function wire() {
  $('#input').addEventListener('input', () => { autoGrow(); setSendState(); });
  $('#input').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#composer').requestSubmit(); }
  });
  $('#composer').addEventListener('submit', async e => {
    e.preventDefault();
    if (CURRENT) { CURRENT.ctrl.abort(); setTimeout(setSendState, 60); return; }
    let text = $('#input').value;
    if (ATTACHED) { text = 'هذا محتوى الملف «' + ATTACHED.name + '»:\n```\n' + ATTACHED.text.slice(0, 12000) + '\n```\n\n' + text; clearFile(); }
    const img = PENDING_IMG;
    clearImg();
    await send(text, img);
    setSendState();
  });

  $$('.card').forEach(c => c.addEventListener('click', () => {
    $('#input').value = c.dataset.prompt; autoGrow(); setSendState(); $('#input').focus();
  }));
  $$('[data-modal]').forEach(b => b.addEventListener('click', () => openModal(b.dataset.modal)));
  $$('[data-view="home"]').forEach(b => b.addEventListener('click', () => { S.activeId = null; save(); renderAll(); closeDrawers(); }));
  $('#btnNew').addEventListener('click', () => { newChat(); closeDrawers(); });
  $('#btnNew2').addEventListener('click', () => { newChat(); closeDrawers(); });
  $('#navChats').addEventListener('click', () => {
    if (window.innerWidth <= 1020) { $('#hist').classList.add('open'); $('#scrim').classList.add('open'); }
    else { $('#search').focus(); }
  });
  $('#navLang').addEventListener('click', () => { S.lang = S.lang === 'ar' ? 'en' : 'ar'; save(); renderAll(); if ($('#backdrop').classList.contains('open')) renderTab(); });
  $('#navTheme').addEventListener('click', () => { S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); applyLang(); });
  $('#chipDeep').addEventListener('click', () => { S.deep = !S.deep; save(); $('#chipDeep').setAttribute('aria-pressed', String(S.deep)); });
  $('#chipShort').addEventListener('click', () => { S.short = !S.short; save(); $('#chipShort').setAttribute('aria-pressed', String(S.short)); });

  const openSheet = () => { $('#sheetWrap').hidden = false; };
  const closeSheet = () => { $('#sheetWrap').hidden = true; };
  $('#chipPlus').addEventListener('click', openSheet);
  $('#sheetWrap').addEventListener('click', e => { if (e.target.id === 'sheetWrap') closeSheet(); });
  $('#sheetCamera').addEventListener('click', () => { closeSheet(); $('#cameraInput').click(); });
  $('#sheetAddons').addEventListener('click', () => { closeSheet(); toast(S.lang === 'ar' ? 'قريباً' : 'Coming soon'); });
  $('#chipDeep').addEventListener('click', closeSheet);
  $('#chipFile').addEventListener('click', closeSheet);
  $('#chipMic').addEventListener('click', startDictation);
  $('#btnNewTop').addEventListener('click', () => { newChat(); });
  $('#cameraInput').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      PENDING_IMG = await shrinkImage(f, 1024, 0.72);
      $('#imgThumb').src = PENDING_IMG; $('#imgChip').hidden = false; setSendState();
    } catch (err) { toast(S.lang === 'ar' ? 'ما قدرنا نقرا الصورة' : 'Could not read the image'); }
  });

  $('#chipImg').addEventListener('click', () => $('#imageInput').click());
  $('#imageInput').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (!/^image\//.test(f.type)) { toast(S.lang === 'ar' ? 'هاي مو صورة' : 'That is not an image'); return; }
    try {
      const dataUrl = await shrinkImage(f, 1024, 0.72);
      PENDING_IMG = dataUrl;
      $('#imgThumb').src = dataUrl;
      $('#imgChip').hidden = false;
      setSendState();
    } catch (err) { toast(S.lang === 'ar' ? 'ما قدرنا نقرا الصورة' : 'Could not read the image'); }
  });
  $('#imgClear').addEventListener('click', () => { clearImg(); setSendState(); });


  $('#btnCall').addEventListener('click', openCall);
  $('#callClose').addEventListener('click', closeCall);

  $('#chipFile').addEventListener('click', () => $('#fileInput').click());
  $('#fileInput').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) { toast(S.lang === 'ar' ? 'الملف كبير، خلّيه أقل من 2 ميغا' : 'File too big, keep it under 2 MB'); return; }
    const text = await f.text();
    ATTACHED = { name: f.name, text };
    $('#fileName').textContent = f.name;
    $('#fileChip').hidden = false;
    e.target.value = '';
  });
  $('#fileClear').addEventListener('click', clearFile);

  $('#search').addEventListener('input', renderHist);
  $$('.seg button').forEach(b => b.addEventListener('click', () => {
    $$('.seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    renderHist();
  }));
  $('#histList').addEventListener('click', e => {
    const pin = e.target.closest('[data-pin]'), del = e.target.closest('[data-del]'), item = e.target.closest('[data-id]');
    if (pin) { e.stopPropagation(); const c = S.chats.find(x => x.id === pin.dataset.pin); if (c) { c.pinned = !c.pinned; save(); renderHist(); } return; }
    if (del) { e.stopPropagation(); const id = del.dataset.del; if (confirm(S.lang === 'ar' ? 'تحذف هاي المحادثة؟' : 'Delete this chat?')) { S.chats = S.chats.filter(x => x.id !== id); if (S.activeId === id) S.activeId = null; save(); renderAll(); } return; }
    if (item) { S.activeId = item.dataset.id; save(); renderAll(); closeDrawers(); }
  });
  $('#chat').addEventListener('click', e => {
    const copyBtn = e.target.closest('.copy');
    if (copyBtn) { const code = copyBtn.parentElement.querySelector('code'); copy(code.textContent, copyBtn); return; }
    const cp = e.target.closest('[data-copy]');
    if (cp) { const c = activeChat(); const m = c && c.msgs[+cp.dataset.copy]; if (m) copy(m.text, cp); return; }
    const rg = e.target.closest('[data-regen]');
    if (rg && !CURRENT) {
      const c = activeChat(); if (!c) return;
      const i = +rg.dataset.regen;
      c.msgs.splice(i, 1);
      const bot = { role: 'assistant', text: '', model: '', pid: '', pending: true };
      c.msgs.push(bot); save(); renderChat(); setSendState();
      runTurn(c, bot).then(setSendState);
    }
  });
  const bcc = $('#btnCopyChat'); if (bcc) bcc.addEventListener('click', () => {
    const c = activeChat(); if (!c || !c.msgs.length) { toast(S.lang === 'ar' ? 'ما في محادثة لنسخها' : 'Nothing to copy'); return; }
    copy(c.msgs.map(m => (m.role === 'user' ? 'أنا: ' : 'Berki AI: ') + m.text).join('\n\n'), null);
  });
  $('#btnMore').addEventListener('click', () => {
    const c = activeChat();
    if (!c) { toast(S.lang === 'ar' ? 'افتح محادثة أول' : 'Open a chat first'); return; }
    if (confirm(S.lang === 'ar' ? 'تحذف المحادثة الحالية؟' : 'Delete the current chat?')) {
      S.chats = S.chats.filter(x => x.id !== c.id); S.activeId = null; save(); renderAll();
    }
  });

  $('#openSide').addEventListener('click', () => { $('#side').classList.add('open'); $('#scrim').classList.add('open'); });
  $('#closeSide').addEventListener('click', closeDrawers);
  $('#openHist').addEventListener('click', () => { $('#hist').classList.add('open'); $('#scrim').classList.add('open'); });
  $('#closeHist').addEventListener('click', closeDrawers);
  $('#scrim').addEventListener('click', closeDrawers);

  $('#modalClose').addEventListener('click', closeModal);
  $('#backdrop').addEventListener('click', e => { if (e.target === $('#backdrop')) closeModal(); });
  $$('#tabs button').forEach(b => b.addEventListener('click', () => { currentTab = b.dataset.tab; openModal(currentTab); }));

  $('#modalBody').addEventListener('click', e => {
    const sc = e.target.closest('[data-savecloud]');
    if (sc) {
      S.cloudUrl = ($('#cloudUrl').value || '').trim().replace(/\/+$/, '');
      S.cloudToken = ($('#cloudToken').value || '').trim();
      save(); renderAll(); renderTab();
      toast(S.lang === 'ar' ? 'انحفظ ✅' : 'Saved ✅'); return;
    }
    const tc = e.target.closest('[data-testcloud]');
    if (tc) { testCloud(); return; }
    const save1 = e.target.closest('[data-savekey]');
    if (save1) {
      const pid = save1.dataset.savekey, v = ($('#key-' + pid).value || '').trim();
      if (!v) { toast(S.lang === 'ar' ? 'المفتاح فاضي' : 'Key is empty'); return; }
      S.keys[pid] = v; S.enabled[pid] = true; save(); renderAll(); renderTab();
      toast(S.lang === 'ar' ? 'انحفظ ✅' : 'Saved ✅'); return;
    }
    const del = e.target.closest('[data-delkey]');
    if (del) { delete S.keys[del.dataset.delkey]; delete S.enabled[del.dataset.delkey]; save(); renderAll(); renderTab(); return; }
    const tg = e.target.closest('[data-togglekey]');
    if (tg) { const pid = tg.dataset.togglekey; S.enabled[pid] = S.enabled[pid] === false; save(); renderAll(); renderTab(); return; }
    const test = e.target.closest('[data-testkey]');
    if (test) { testProvider(test.dataset.testkey); return; }
    const up = e.target.closest('[data-up]');
    if (up) { const i = S.order.indexOf(up.dataset.up); if (i > 0) { [S.order[i - 1], S.order[i]] = [S.order[i], S.order[i - 1]]; save(); renderMeter(); renderTab(); } return; }
    const dn = e.target.closest('[data-down]');
    if (dn) { const i = S.order.indexOf(dn.dataset.down); if (i > -1 && i < S.order.length - 1) { [S.order[i + 1], S.order[i]] = [S.order[i], S.order[i + 1]]; save(); renderMeter(); renderTab(); } return; }
    const addm = e.target.closest('[data-addmodel]');
    if (addm) {
      const pid = addm.dataset.addmodel;
      const inp = $('#addm-' + pid);
      const id = (inp && inp.value || '').trim();
      if (!id) { toast(S.lang === 'ar' ? 'اكتب معرّف النموذج' : 'Type a model id'); return; }
      S.custom = S.custom || {}; S.custom[pid] = S.custom[pid] || [];
      if (!S.custom[pid].some(m => m.id === id)) S.custom[pid].push({ id: id, label: id });
      save(); renderMeter(); renderTab(); toast(S.lang === 'ar' ? 'انضاف ✅' : 'Added ✅');
      return;
    }
    const delm = e.target.closest('[data-delmodel]');
    if (delm) {
      const parts = delm.dataset.delmodel.split('|');
      const pid = parts[0], id = parts.slice(1).join('|');
      if (S.custom && S.custom[pid]) S.custom[pid] = S.custom[pid].filter(m => m.id !== id);
      save(); renderMeter(); renderTab(); return;
    }
    const mod = e.target.closest('[data-model]');
    if (mod) { const k = mod.dataset.model; S.modelOn[k] = !(S.modelOn[k] !== false); save(); renderMeter(); renderTab(); return; }
    if (e.target.id === 'clearCache') {
      S.cache = {}; save(); renderTab();
      toast(S.lang === 'ar' ? 'انمسح المخزن' : 'Cache cleared'); return;
    }
    if (e.target.id === 'wipe') {
      if (confirm(S.lang === 'ar' ? 'هذا بيمسح كل شي: المحادثات والمفاتيح. متأكد؟' : 'This deletes all chats and keys. Sure?')) {
        localStorage.removeItem(STORE); S = structuredClone(defaults); save(); renderAll(); renderTab(); closeModal();
      }
    }
  });
  $('#modalBody').addEventListener('change', e => {
    if (e.target.id === 'setLang') { S.lang = e.target.value; save(); renderAll(); renderTab(); }
    if (e.target.id === 'setSys') { S.sysPrompt = e.target.value; save(); }
  });
  $('#modalBody').addEventListener('input', e => {
    if (e.target.id === 'setSys') { S.sysPrompt = e.target.value; save(); }
  });
  $('#modalBody').addEventListener('click', e => {
    if (e.target.id === 'setTheme') { S.theme = S.theme === 'dark' ? 'light' : 'dark'; save(); applyLang(); renderTab(); }
    if (e.target.id === 'setStream') { S.stream = !S.stream; save(); renderTab(); }
  });

  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'n') { e.preventDefault(); newChat(); }
    if (e.key === 'Escape') { closeModal(); closeDrawers(); }
  });
}

let ATTACHED = null;
let PENDING_IMG = null;
function clearFile() { ATTACHED = null; $('#fileChip').hidden = true; $('#fileName').textContent = ''; }
function clearImg() { PENDING_IMG = null; $('#imgChip').hidden = true; $('#imgThumb').removeAttribute('src'); }

/* downscale in the browser so the request stays small and the free quota lasts */
function shrinkImage(file, maxSide, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
    img.src = url;
  });
}

/* ---------- dictation (device speech-to-text, no service) ---------- */
function startDictation() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) { toast(S.lang === 'ar' ? 'الإملاء مش مدعوم على هذا الجهاز' : 'Dictation is not supported here'); return; }
  const rec = new SR();
  rec.lang = S.lang === 'ar' ? 'ar-SA' : 'en-US';
  rec.interimResults = true;
  rec.continuous = false;
  const box = $('#input');
  const before = box.value;
  rec.onresult = ev => {
    let txt = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) txt += ev.results[i][0].transcript;
    box.value = (before ? before + ' ' : '') + txt;
    autoGrow(); setSendState();
  };
  rec.onerror = () => toast(S.lang === 'ar' ? 'ما سمعتك، جرّب مرة ثانية' : 'Did not catch that, try again');
  rec.onend = () => { $('#chipMic').setAttribute('aria-pressed', 'false'); };
  $('#chipMic').setAttribute('aria-pressed', 'true');
  try { rec.start(); } catch (e) { }
}

/* ---------- video call (Jitsi, free, no account needed to join) ---------- */
let CALL_ROOM = '';
function openCall() {
  if (!CALL_ROOM) CALL_ROOM = 'berki-' + Math.random().toString(36).slice(2, 9);
  const stage = $('#callStage');
  stage.innerHTML = '';
  const frame = document.createElement('iframe');
  frame.src = 'https://meet.jit.si/' + CALL_ROOM + '#config.prejoinPageEnabled=false&config.startWithAudioMuted=false&config.startWithVideoMuted=false&interfaceConfig.SHOW_JITSI_WATERMARK=false';
  frame.allow = 'camera; microphone; fullscreen; display-capture; autoplay';
  frame.setAttribute('allowfullscreen', 'true');
  stage.appendChild(frame);
  $('#callOverlay').hidden = false;
  document.body.style.overflow = 'hidden';
}
function closeCall() {
  $('#callOverlay').hidden = true;
  $('#callStage').innerHTML = '';
  document.body.style.overflow = '';
}
function copy(text, btn) {
  const done = () => {
    if (btn) { const old = btn.textContent; btn.textContent = '✓'; setTimeout(() => btn.textContent = old, 1200); }
    toast(S.lang === 'ar' ? 'انتسخ' : 'Copied');
  };
  if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done).catch(() => fallback());
  else fallback();
  function fallback() {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch (err) { toast(S.lang === 'ar' ? 'ما زبط النسخ' : 'Copy failed'); }
    ta.remove();
  }
}

/* ---------- boot ---------- */
load();
document.body.dataset.theme = S.theme;
applyLang();
$('#chipDeep').setAttribute('aria-pressed', String(S.deep));
$('#chipShort').setAttribute('aria-pressed', String(S.short));
wire();
renderAll();
setSendState();

/* delegated: dynamically created openers (empty-state button) */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-modal]');
  if (b && !b.closest('#tabs') && !$('#backdrop').classList.contains('open')) openModal(b.dataset.modal);
});

/* ---------- install (PWA) ---------- */
let DEFERRED = null;
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function showInstall() { const b = $('#installBtn'); if (b) b.hidden = false; }
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); DEFERRED = e; showInstall(); });
window.addEventListener('appinstalled', () => {
  DEFERRED = null;
  const b = $('#installBtn'); if (b) b.hidden = true;
  toast(S.lang === 'ar' ? 'انثبت التطبيق ✅' : 'App installed ✅');
});
if (isIOS() && !isStandalone()) showInstall();

document.addEventListener('click', async e => {
  if (!e.target.closest('#installBtn')) return;
  if (DEFERRED) {
    DEFERRED.prompt();
    try { await DEFERRED.userChoice; } catch (err) { }
    DEFERRED = null;
    const b = $('#installBtn'); if (b) b.hidden = true;
    return;
  }
  toast(isIOS()
    ? (S.lang === 'ar' ? 'من سفاري: زر المشاركة ⤴ ثم «إضافة إلى الشاشة الرئيسية»' : 'Safari: Share ⤴ then "Add to Home Screen"')
    : (S.lang === 'ar' ? 'من قائمة المتصفح: «تثبيت التطبيق» أو «تثبيت Berki AI»' : 'Browser menu → Install app'), 6500);
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => { }); });
}
if (new URLSearchParams(location.search).get('new') === '1') newChat();
