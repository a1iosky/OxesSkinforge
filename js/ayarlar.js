const { ipcRenderer, clipboard, nativeImage, webUtils } = require('electron');
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const AYAR_YERI = 'oxes_skinforge_ayar_v3';
const AYAR_ILK = {
    lang: 'tr', theme: 'dark', discord: true, confirmClear: true, grid: 'gray', parts: true, checker: true, view3d: true,
    keys: { brush: 'B', eraser: 'E', fill: 'G', picker: 'V', select: 'M', free: 'Q', magic: 'W', symmetry: 'S', mirror: '', adjust: 'Ctrl+U', grid: 'H', parts: 'J', view3d: 'T', fit: 'F', settings: '' }
};
const oku = (k, y) => { try { return JSON.parse(localStorage.getItem(k)) ?? y; } catch { return y; } };
const yaz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

const kayitli = oku(AYAR_YERI, {});
const ayar = { ...AYAR_ILK, ...kayitli, keys: { ...AYAR_ILK.keys, ...(kayitli.keys || {}) } };
const ceviri = k => (DILLER[ayar.lang] || DILLER.tr)[k] ?? DILLER.tr[k] ?? k;

function ayarUygula() {
    yaz(AYAR_YERI, ayar);
    document.documentElement.lang = ayar.lang;
    document.body.dataset.tema = ayar.theme;
    document.body.classList.toggle('duz-zemin', !ayar.checker);
    const tus = { 'tool-brush': 'brush', 'tool-eraser': 'eraser', 'tool-fill': 'fill', 'tool-picker': 'picker', 'tool-select': 'select', 'tool-free-select': 'free', 'tool-magic-select': 'magic', 'tool-symmetry': 'symmetry', 'tool-mirror': 'mirror', 'btn-toggle-3d': 'view3d', 'btn-fit': 'fit', 'btn-top-settings': 'settings' }, gor = { grid: 'grid', parts: 'parts' };
    const sabit = { 'btn-undo': 'Ctrl+Z', 'btn-redo': 'Ctrl+Y', 'btn-save': 'Ctrl+S', 'btn-add-tab': 'Ctrl+N' };
    for (const e of $$('[data-i]')) e.textContent = ceviri(e.dataset.i);
    for (const e of $$('[data-t]')) {
        const k = sabit[e.id] || ayar.keys[tus[e.id] || gor[e.dataset.gorunum]];
        e.title = ceviri(e.dataset.t) + (k ? ` (${k})` : '');
        e.setAttribute('aria-label', ceviri(e.dataset.t));
    }
    for (const e of $$('[data-gorunum]')) { const acik = e.dataset.gorunum === 'grid' ? ayar.grid !== 'off' : ayar[e.dataset.gorunum]; e.classList.toggle('active', acik); e.setAttribute('aria-pressed', acik); }
    ipcRenderer.send('discord-presence-enabled', ayar.discord);
    window.dispatchEvent(new Event('ayar'));
}

// ---- pencereler ----
const pencereAc = id => $('#' + id).classList.remove('hidden');
const pencereKapat = id => $('#' + id).classList.add('hidden');
const pencereAcik = () => !!document.querySelector('.modal-overlay:not(.hidden)');

function tusYazisi(e) {
    if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'Dead'].includes(e.key)) return null;
    let k = e.key === ' ' ? 'Space' : e.key.length === 1 ? e.key.toLocaleUpperCase('en') : e.key;
    if (/^Key[A-Z]$/.test(e.code) && !/^[A-Z]$/.test(k)) k = e.code.slice(3);   // Türkçe klavyede ı/i, ş gibi harfler
    return (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + k;
}
const SABIT_TUS = new Set(['Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+C', 'Ctrl+X', 'Ctrl+V', 'Ctrl+A', 'Ctrl+S', 'Ctrl+Shift+S', 'Ctrl+N', 'Ctrl+O', 'Ctrl+W', 'Ctrl+Shift+T', 'Space', 'Escape', 'Delete', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

let tusBekleyen = null;
function tuslariCiz() {
    const l = $('#gs-shortcuts-list');
    l.replaceChildren(...Object.keys(AYAR_ILK.keys).map(k => {
        const s = document.createElement('div'), a = document.createElement('span'), b = document.createElement('button');
        s.className = 'gs-row'; a.textContent = ceviri('k_' + k);
        b.className = 'gs-key-btn' + (tusBekleyen === k ? ' recording' : ''); b.dataset.k = k;
        b.textContent = tusBekleyen === k ? ceviri('keyPress') : ayar.keys[k] || '—';
        b.onclick = () => { tusBekleyen = tusBekleyen === k ? null : k; tuslariCiz(); };
        s.append(a, b);
        return s;
    }));
}
window.addEventListener('keydown', e => {
    if (!tusBekleyen) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const k = tusBekleyen;
    if (e.key === 'Escape') tusBekleyen = null;
    else if (e.key === 'Backspace') { ayar.keys[k] = ''; tusBekleyen = null; }
    else {
        const y = tusYazisi(e);
        if (!y || SABIT_TUS.has(y)) return;
        for (const o in ayar.keys) if (o !== k && ayar.keys[o] === y) { ayar.keys[o] = ''; bildir(ceviri('keyTaken')); }
        ayar.keys[k] = y; tusBekleyen = null;
    }
    ayarUygula(); tuslariCiz();
}, true);

function ayarDoldur() {
    $('#gs-lang').value = ayar.lang; $('#gs-theme').value = ayar.theme; $('#gs-grid').value = ayar.grid;
    $('#gs-discord').checked = ayar.discord; $('#gs-clear').checked = ayar.confirmClear; $('#gs-parts').checked = ayar.parts;
    tuslariCiz();
}
function ayarlariAc() { tusBekleyen = null; ayarDoldur(); pencereAc('global-settings-modal'); }

function ayarBagla() {
    const bag = (id, ad, oz) => $('#' + id).addEventListener('change', e => { ayar[ad] = e.target[oz]; ayarUygula(); ayarDoldur(); });
    bag('gs-lang', 'lang', 'value'); bag('gs-theme', 'theme', 'value'); bag('gs-grid', 'grid', 'value');
    bag('gs-discord', 'discord', 'checked'); bag('gs-clear', 'confirmClear', 'checked'); bag('gs-parts', 'parts', 'checked');
    $('#btn-top-settings').onclick = ayarlariAc;
    $('#gs-reset-btn').onclick = () => { Object.assign(ayar, structuredClone(AYAR_ILK), { lang: ayar.lang }); ayarUygula(); ayarDoldur(); };
    for (const t of $$('.gs-tab')) t.onclick = () => {
        for (const e of $$('.gs-tab')) e.classList.toggle('active', e === t);
        for (const e of $$('.gs-page')) e.classList.toggle('active', e.dataset.page === t.dataset.tab);
        tusBekleyen = null; tuslariCiz();
    };
    for (const m of $$('.modal-overlay')) {
        for (const b of m.querySelectorAll('[data-kapat]')) b.onclick = () => { tusBekleyen = null; m.classList.add('hidden'); };
        m.addEventListener('mousedown', e => { if (e.target === m) { tusBekleyen = null; m.classList.add('hidden'); } });
    }
}

let bildirimSaati;
function bildir(yazi, basliklar) {
    const t = $('#toast');
    t.replaceChildren();
    const b = document.createElement('div'); b.textContent = yazi; b.className = basliklar ? 'toast-title' : ''; t.append(b);
    if (basliklar) { const u = document.createElement('ul'); for (const m of basliklar) { const l = document.createElement('li'); l.textContent = m; u.append(l); } t.append(u); }
    t.classList.remove('hidden');
    clearTimeout(bildirimSaati);
    bildirimSaati = setTimeout(() => t.classList.add('hidden'), basliklar ? 9000 : 2200);
}
