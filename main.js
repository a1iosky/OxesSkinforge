// Arayüz: sekmeler, dosyalar, renk paneli, araç çubuğu, kısayollar. Çizim js/editor.js, 3D js/uc.js.
const belgeler = [], kapananlar = [];
const fs = require('fs'), yol = require('path');

// ---------------------------------------------------------------- sekmeler
function sekmeleriCiz() {
    const ana = document.createElement('button');
    ana.className = 'home-tab-btn' + (d ? '' : ' active'); ana.title = 'OxeS SkinForge';
    const r = new Image(); r.src = 'icons/oxes_logo.png'; r.alt = ''; ana.append(r); ana.onclick = () => sekmeAc(null);
    $('#tabs-list').replaceChildren(ana, ...belgeler.map(b => {
        const s = document.createElement('div'), a = document.createElement('span'), x = document.createElement('button');
        s.className = 'tab' + (b === d ? ' active' : ''); s.title = b.yol || b.ad;
        a.className = 'tab-name'; a.textContent = b.ad + (kirliMi(b) ? ' *' : '');
        x.className = 'close-tab'; x.textContent = '×'; x.title = 'Ctrl+W';
        x.onclick = e => { e.stopPropagation(); sekmeKapat(b); };
        s.onclick = () => sekmeAc(b);
        s.onmousedown = e => { if (e.button === 1) e.preventDefault(); };
        s.onauxclick = e => { if (e.button === 1) sekmeKapat(b); };
        s.append(a, x);
        return s;
    }));
    $('#tabs-list .tab.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function sekmeAc(b) {
    renkAyariKapat(false); bitir(); ucBitir();
    d = b; fareP = sonNokta = null;
    document.body.classList.toggle('evde', !b);
    if (b) {
        tuval.width = b.w; tuval.height = b.h;
        ciz();
        if (b.z) yerlestir(); else sigdir();
        modelYaz();
    } else { sonAcilanlariCiz(); ucTamEkran(false); }
    ucYenile(); sekmeleriCiz(); aracPaneli(); durumYaz(); ustCiz();
    ipcRenderer.send('discord-presence-update', b ? { details: ayar.lang === 'en' ? 'Editing pixels' : 'Piksel düzenleniyor', state: `${b.w}×${b.h}` } : { details: ayar.lang === 'en' ? 'On the home screen' : 'Ana ekranda', state: 'OxesSkinforge' });
}
function belgeEkle(b) { belgeler.push(b); sekmeAc(b); return b; }
function yeniBelge(w, h) {
    let n = 1;
    while (belgeler.some(b => b.ad === `${ceviri('project')} ${n}`)) n++;
    return belgeEkle(belgeYap(w, h, null, { ad: `${ceviri('project')} ${n}` }));
}
/** false: kullanıcı vazgeçti */
async function sekmeKapat(b) {
    if (!b || !belgeler.includes(b)) return true;
    if (b === d) renkAyariKapat(false);
    if (kirliMi(b)) {
        sekmeAc(b);
        const c = await ipcRenderer.invoke('show-unsaved-warning', { baslik: ceviri('dlgUnsaved'), mesaj: ceviri('dlgUnsavedMsg').replace('{ad}', () => b.ad), dugmeler: [ceviri('dlgYes'), ceviri('dlgNo'), ceviri('cancel')] });
        if (c === 2 || (c === 0 && !await kaydet(false, b))) return false;
    }
    const i = belgeler.indexOf(b);
    if (i < 0) return true;
    belgeler.splice(i, 1);
    kapananlar.push(b); if (kapananlar.length > 10) kapananlar.shift();
    if (b === d) sekmeAc(belgeler[i] || belgeler[i - 1] || null); else sekmeleriCiz();
    kurtarmaYaz();
    return true;
}
function sonKapananiAc() { const b = kapananlar.pop(); if (b) belgeEkle(b); }

// ---------------------------------------------------------------- dosyalar
async function resimOku(url) {
    const r = new Image(); r.src = url; await r.decode();
    if (r.width > 2048 || r.height > 2048) throw new Error('büyük');
    const c = document.createElement('canvas'); c.width = r.width; c.height = r.height;
    const x = c.getContext('2d'); x.drawImage(r, 0, 0);
    return { w: c.width, h: c.height, px: x.getImageData(0, 0, c.width, c.height).data };
}
const TUR = { '.png': 'png', '.jpg': 'jpeg', '.jpeg': 'jpeg', '.webp': 'webp', '.bmp': 'bmp', '.gif': 'gif' };
async function dosyaAc(p) {
    const acik = belgeler.find(b => b.yol === p);
    if (acik) return sekmeAc(acik);
    const uz = yol.extname(p).toLowerCase();
    if (!fs.existsSync(p)) { sonlar(l => l.filter(s => s.yol !== p)); sonAcilanlariCiz(); return bildir(ceviri('fileGone')); }
    let r;
    try { r = await resimOku(`data:image/${TUR[uz] || 'png'};base64,` + fs.readFileSync(p, 'base64')); }
    catch (e) { return bildir(ceviri(e.message === 'büyük' ? 'tooBig' : 'openFail')); }
    // png olmayan dosyanın üstüne png yazılmaz, kaydederken yer sorulur
    const b = belgeEkle(belgeYap(r.w, r.h, r.px, { ad: yol.basename(p), yol: uz === '.png' ? p : null, ince: Skin.inceMi(r.px, r.w, r.h) }));
    if (b.yol) sonaEkle(b);
}
async function dosyaSec() { for (const p of await ipcRenderer.invoke('open-file-dialog', ceviri('openFile')) || []) await dosyaAc(p); }
function belgeUrl(b) {
    const c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
    c.getContext('2d').putImageData(new ImageData(b.gecmis[b.adim].px, b.w, b.h), 0, 0);
    return c.toDataURL('image/png');
}
async function kaydet(farkli, b = d) {
    if (!b) return false;
    if (b === d) { renkAyariKapat(true); bitir(); }
    let p = b.yol;
    if (farkli || !p) {
        p = await ipcRenderer.invoke('save-file-dialog', { baslik: ceviri('dlgSave'), ad: b.yol || b.ad.replace(/\.\w+$/, '') + '.png' });
        if (!p) return false;
        if (!/\.png$/i.test(p)) p += '.png';
    }
    const adim = b.gecmis[b.adim];
    if (!await ipcRenderer.invoke('save-file-data', p, belgeUrl(b))) { bildir(ceviri('saveFail')); return false; }
    b.yol = p; b.ad = yol.basename(p); b.kayitAdim = adim;
    sonaEkle(b); sekmeleriCiz(); kurtarmaYaz(); bildir(ceviri('saved'));
    return true;
}

// son açılanlar
const sonlar = f => { const l = f ? f(oku('oxes_son', [])) : oku('oxes_son', []); if (f) yaz('oxes_son', l); return l; };
function sonaEkle(b) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), k = document.createElement('canvas');
    k.width = b.w; k.height = b.h; k.getContext('2d').putImageData(new ImageData(b.gecmis[b.adim].px, b.w, b.h), 0, 0);
    c.width = c.height = 48; x.imageSmoothingEnabled = false;
    if (Skin.harita(b.w, b.h, b.ince)) { const s = b.w / 64; x.drawImage(k, 8 * s, 8 * s, 8 * s, 8 * s, 0, 0, 48, 48); x.drawImage(k, 40 * s, 8 * s, 8 * s, 8 * s, 0, 0, 48, 48); }
    else { const o = 48 / Math.max(b.w, b.h); x.drawImage(k, (48 - b.w * o) / 2, (48 - b.h * o) / 2, b.w * o, b.h * o); }
    sonlar(l => [{ yol: b.yol, ad: b.ad, resim: c.toDataURL() }, ...l.filter(s => s.yol !== b.yol)].slice(0, 6));
}
function sonAcilanlariCiz() {
    const l = sonlar();
    $('#recent').classList.toggle('hidden', !l.length);
    $('#recent-list').replaceChildren(...l.map(s => {
        const b = document.createElement('button'), r = new Image(), a = document.createElement('span');
        r.src = s.resim; r.alt = ''; a.textContent = s.ad; b.title = s.yol; b.className = 'recent-item'; b.append(r, a); b.onclick = () => dosyaAc(s.yol);
        return b;
    }));
}

// kaydedilmeyen çizimler: uygulama düzgün kapanmazsa sonraki açılışta geri gelir
let kurtarmaSaati;
function kurtarmaYaz() {
    clearTimeout(kurtarmaSaati);
    kurtarmaSaati = setTimeout(() => {
        const l = belgeler.filter(kirliMi).map(b => ({ ad: b.ad, yol: b.yol, ince: b.ince, resim: belgeUrl(b) }));
        if (l.length) yaz('oxes_kurtarma', l); else localStorage.removeItem('oxes_kurtarma');
    }, 600);
}
async function kurtar() {
    const l = oku('oxes_kurtarma', []);
    for (const k of l) try { const r = await resimOku(k.resim); belgeEkle(belgeYap(r.w, r.h, r.px, { ad: k.ad, yol: k.yol, ince: k.ince, kirli: true })); } catch { }
    if (l.length) bildir(ceviri('restored'));
}
window.addEventListener('degisti', () => { sekmeleriCiz(); kurtarmaYaz(); });

ipcRenderer.on('request-app-close', async () => {
    for (const b of belgeler.filter(kirliMi)) if (!await sekmeKapat(b)) return;
    clearTimeout(kurtarmaSaati); localStorage.removeItem('oxes_kurtarma');
    ipcRenderer.send('confirm-app-close');
});
ipcRenderer.on('open-files', async (_e, l) => { for (const p of l) await dosyaAc(p); });

window.addEventListener('dragover', e => { e.preventDefault(); document.body.classList.toggle('birak', [...e.dataTransfer.types].includes('Files')); });
window.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('birak'); });
window.addEventListener('drop', async e => {
    e.preventDefault(); document.body.classList.remove('birak');
    for (const p of [...e.dataTransfer.files].map(f => webUtils.getPathForFile(f))) if (p) await dosyaAc(p);
});

// ---------------------------------------------------------------- renk paneli
const PALET_ILK = ['#000000', '#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86'];
let palet = oku('oxes_palet', PALET_ILK), sonRenkler = oku('oxes_son_renk', []), hsv = [0, 1, 1];
const hex = r => '#' + r.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
const hexRenk = s => { let m = s.trim().replace(/^#/, ''); if (/^[\da-f]{3}$/i.test(m)) m = [...m].map(c => c + c).join(''); return /^[\da-f]{6}$/i.test(m) ? [0, 2, 4].map(i => parseInt(m.slice(i, i + 2), 16)) : null; };
function hsvRgb(h, s, v) { const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return [f(5), f(3), f(1)]; }
function rgbHsv([r, g, b]) { const [h] = rgbHsl(r, g, b), v = Math.max(r, g, b) / 255, m = Math.min(r, g, b) / 255; return [h, v ? (v - m) / v : 0, v]; }

function renkSec(r) {
    renk = r.map(Math.round);
    const [h, s, v] = rgbHsv(renk);
    hsv = [s ? h : hsv[0], v ? s : hsv[1], v];          // gri ve siyahta renk tonu kaybolmasın
    renkCiz();
}
function hsvSec(h, s, v) { hsv = [h, s, v]; renk = hsvRgb(h, s, v); renkCiz(); }
function opaklikSec(o) { opaklik = Math.max(0, Math.min(1, o)); $('#opacity-slider').value = Math.round(opaklik * 100); $('#opacity-val').textContent = Math.round(opaklik * 100) + '%'; renkCiz(); }
function renkCiz() {
    const [h, s, v] = hsv, k = hex(renk);
    $('#colorArea').style.setProperty('--ton', hex(hsvRgb(h, 1, 1)));
    $('#area-mark').style.cssText = `left:${s * 100}%;top:${(1 - v) * 100}%`;
    $('#strip-mark').style.left = h / 360 * 100 + '%';
    $('#color-fill').style.background = `rgba(${renk.join()},${opaklik})`;
    if (document.activeElement !== $('#hex-input')) $('#hex-input').value = k;
    for (const e of $$('.color-swatch')) e.classList.toggle('active', e.dataset.renk === k);
    ustKirli = true;
}
function renkKullanildi() {
    const k = hex(renk);
    if (sonRenkler[0] === k) return;
    sonRenkler = [k, ...sonRenkler.filter(r => r !== k)].slice(0, 10); yaz('oxes_son_renk', sonRenkler); paletCiz();
}
function paletCiz() {
    const kare_ = (k, sil) => {
        const b = document.createElement('button');
        b.className = 'color-swatch'; b.style.background = k; b.dataset.renk = k; b.title = k; b.onclick = () => renkSec(hexRenk(k));
        if (sil) b.oncontextmenu = e => { e.preventDefault(); palet = palet.filter(r => r !== k); yaz('oxes_palet', palet); paletCiz(); };
        return b;
    };
    $('#color-palette').replaceChildren(...palet.map(k => kare_(k, true)));
    $('#recent-colors').replaceChildren(...sonRenkler.map(k => kare_(k)));
    $('#recent-colors-box').classList.toggle('hidden', !sonRenkler.length);
    renkCiz();
}
function surukle(el, f) {
    const g = e => { const r = el.getBoundingClientRect(); f(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))); };
    el.addEventListener('pointerdown', e => { if (e.button) return; el.setPointerCapture(e.pointerId); g(e); });
    el.addEventListener('pointermove', e => { if (el.hasPointerCapture(e.pointerId)) g(e); });
}
surukle($('#colorArea'), (x, y) => hsvSec(hsv[0], x, 1 - y));
surukle($('#colorStrip'), x => hsvSec(Math.min(359.9, x * 360), hsv[1], hsv[2]));
$('#opacity-slider').oninput = e => opaklikSec(e.target.value / 100);
$('#hex-input').oninput = e => { const r = hexRenk(e.target.value); if (r) renkSec(r); };
$('#hex-input').onblur = () => $('#hex-input').value = hex(renk);
$('#hex-input').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
$('#addPresetBtn').onclick = () => { const k = hex(renk); if (!palet.includes(k)) { palet.push(k); yaz('oxes_palet', palet); paletCiz(); } };

// ---------------------------------------------------------------- araçlar
function aracSec(a) {
    if (islem) return;
    arac = a; sonNokta = null;
    for (const b of $$('[data-arac]')) b.classList.toggle('active', b.dataset.arac === a);
    aracPaneli(); ustKirli = true;
}
function boyutSec(a, n) { firca[a].size = Math.max(1, Math.min(32, Math.round(n))); aracPaneli(); ustKirli = true; }
function aracPaneli() {
    $('#tool-name').textContent = ceviri('t_' + arac);
    for (const e of $$('[data-panel]')) e.classList.toggle('hidden', !e.dataset.panel.split(' ').includes(arac));
    const f = firca[arac];
    if (f) {
        $('#size-slider').value = f.size; $('#size-val').textContent = f.size + ' px';
        for (const b of $$('[data-shape]')) b.classList.toggle('active', b.dataset.shape === f.shape);
    }
    for (const b of $$('[data-fill]')) b.classList.toggle('active', b.dataset.fill === yayilma[arac]);
    $('#tool-info').textContent = arac === 'eraser' ? '' : ceviri('i_' + arac);
    $('#sel-info').textContent = SECIM.has(arac) ? ceviri('i_sel') : d?.sel ? ceviri('selActive') : '';
    $('#sel-actions').classList.toggle('hidden', !SECIM.has(arac) || !d?.sel);
    $('#tool-symmetry').classList.toggle('active', simetri);
}
function simetriDegistir() {
    if (d && !simetri && !Skin.harita(d.w, d.h, d.ince)) return bildir(ceviri('skinOnly'));
    simetri = !simetri; aracPaneli(); bildir(ceviri(simetri ? 'symOn' : 'symOff'));
}
function temizleSor() {
    if (!d) return;
    if (ayar.confirmClear) pencereAc('clear-modal'); else temizle();
}
function gorunumDegistir(k) {
    if (k === 'grid') { if (ayar.grid === 'off') ayar.grid = oku('oxes_izgara', 'gray'); else { yaz('oxes_izgara', ayar.grid); ayar.grid = 'off'; } }
    else ayar[k] = !ayar[k];
    ayarUygula(); ucYenile();
}

function durumYaz() {
    $('#btn-undo').disabled = !d || d.adim < 1;
    $('#btn-redo').disabled = !d || d.adim >= d.gecmis.length - 1;
    if (!d) return;
    const p = fareP?.ic && fareP.x < d.w && fareP.y < d.h ? fareP : null, a = p && Skin.harita(d.w, d.h, d.ince)?.alan(p.x, p.y), i = p && (p.y * d.w + p.x) * 4;
    $('#st-pos').textContent = p ? `${p.x}, ${p.y}` : '';
    $('#st-color').textContent = p && d.px[i + 3] ? hex([...d.px.subarray(i, i + 3)]) + (d.px[i + 3] < 255 ? ` ${Math.round(d.px[i + 3] / 2.55)}%` : '') : '';
    $('#st-part').textContent = a ? `${ceviri(a.parca)}${a.dis ? ` (${ceviri('outer')})` : ''} · ${ceviri(a.yuz)}` : '';
    $('#st-size').textContent = `${d.w}×${d.h}`;
    $('#st-zoom').textContent = Math.round(d.z * 100) + '%';
}

// ---------------------------------------------------------------- düğmeler
const EYLEM = {
    brush: () => aracSec('brush'), eraser: () => aracSec('eraser'), fill: () => aracSec('fill'), picker: () => aracSec('picker'),
    select: () => aracSec('select'), free: () => aracSec('free-select'), magic: () => aracSec('magic-select'),
    symmetry: simetriDegistir, mirror: aynala, adjust: renkAyariAc, grid: () => gorunumDegistir('grid'), parts: () => gorunumDegistir('parts'), view3d: () => gorunumDegistir('view3d'), fit: sigdir, settings: ayarlariAc
};
/** Renk penceresi açıkken başka iş yapılırsa önizleme geri alınır. */
const yap = f => () => { renkAyariKapat(false); f(); };
for (const b of $$('[data-arac]')) b.onclick = yap(() => aracSec(b.dataset.arac));
const TIK = {
    'btn-add-tab': () => pencereAc('new-canvas-modal'), 'btn-home-new': () => pencereAc('new-canvas-modal'), 'btn-home-open': dosyaSec,
    'tool-symmetry': simetriDegistir, 'tool-mirror': yap(aynala), 'tool-adjust': renkAyariAc, 'btn-undo': yap(geriAl), 'btn-redo': yap(ileriAl), 'btn-clear': yap(temizleSor), 'btn-save': () => kaydet(false), 'btn-fit': sigdir,
    'btn-toggle-3d': () => gorunumDegistir('view3d'), 'btn-toggle-model': modelDegistir, 'btn-paint-3d': () => ucBoyaSec(!ucBoya), 'btn-fullscreen-3d': () => ucTamEkran(!ucTam), 'btn-close-fullscreen-3d': () => ucTamEkran(false),
    'sel-flip-h': () => secimDondur('yatay'), 'sel-flip-v': () => secimDondur('dikey'), 'sel-rotate': () => secimDondur('don'), 'sel-delete': secimSil,
    'clear-yes': () => { pencereKapat('clear-modal'); temizle(); }, 'create-canvas-btn': tuvalOlustur, 'hs-apply-btn': () => renkAyariKapat(true), 'hs-reset-btn': renkAyariSifirla, 'hs-close-btn': () => renkAyariKapat(false)
};
for (const b of $$('[data-gorunum]')) b.onclick = () => { gorunumDegistir(b.dataset.gorunum); b.blur(); };
for (const k in TIK) $('#' + k).onclick = TIK[k];
for (const b of $$('[data-shape]')) b.onclick = () => { firca[arac].shape = b.dataset.shape; aracPaneli(); };
for (const b of $$('[data-fill]')) b.onclick = () => { yayilma[arac] = b.dataset.fill; aracPaneli(); };
for (const b of $$('[data-katman]')) b.onclick = () => ucKatmanSec(b.dataset.katman);
for (const b of $$('[data-hareket]')) b.onclick = () => ucHareketSec(b.dataset.hareket);
$('#size-slider').oninput = e => boyutSec(arac, +e.target.value);
for (const k of HS) $(`#hs-${k}`).oninput = renkAyariCiz;
for (const e of $$('input[type=range]')) e.addEventListener('pointerup', () => e.blur());

for (const b of $$('[data-olcu]')) b.onclick = () => { [$('#canvas-width-input').value, $('#canvas-height-input').value] = b.dataset.olcu.split('x'); };
for (const b of $$('[data-adim]')) b.onclick = () => { const e = $('#' + b.dataset.hedef); e.value = Math.max(1, Math.min(1024, (+e.value || 0) + +b.dataset.adim)); };
function tuvalOlustur() {
    const [w, h] = ['width', 'height'].map(k => Math.max(1, Math.min(1024, Math.round(+$(`#canvas-${k}-input`).value) || 64)));
    pencereKapat('new-canvas-modal'); yeniBelge(w, h);
}

// renk penceresi sürüklenir
{
    const k = $('#hue-sat-card'), b = $('#hs-drag-header');
    b.onpointerdown = e => { if (e.target.closest('button')) return; const r = k.getBoundingClientRect(); b.setPointerCapture(e.pointerId); b.dataset.s = [e.clientX - r.left, e.clientY - r.top]; };
    b.onpointermove = e => { if (!b.hasPointerCapture(e.pointerId)) return; const [x, y] = b.dataset.s.split(','); k.style.left = Math.max(0, Math.min(innerWidth - k.offsetWidth, e.clientX - x)) + 'px'; k.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - y)) + 'px'; };
}
// yan panellerin üst/alt sınırı
for (const s of $$('.sidebar-v-splitter')) {
    const alt = s.nextElementSibling, k = 'oxes_bolme_' + s.dataset.yan, h = oku(k, 0);
    if (h) alt.style.height = h + 'px';
    s.onpointerdown = e => { s.setPointerCapture(e.pointerId); s.classList.add('dragging'); };
    s.onpointermove = e => { if (!s.hasPointerCapture(e.pointerId)) return; const r = s.parentElement.getBoundingClientRect(); alt.style.height = Math.max(120, Math.min(r.height - 110, r.bottom - e.clientY - 4)) + 'px'; };
    s.onpointerup = () => { s.classList.remove('dragging'); yaz(k, alt.offsetHeight); };
    s.ondblclick = () => { alt.style.height = ''; localStorage.removeItem(k); };
}

// ---------------------------------------------------------------- klavye
const SABIT = {
    'Ctrl+Z': geriAl, 'Ctrl+Y': ileriAl, 'Ctrl+Shift+Z': ileriAl, 'Ctrl+C': () => kopyala(false), 'Ctrl+X': () => kopyala(true), 'Ctrl+V': yapistir, 'Ctrl+A': hepsiniSec,
    'Ctrl+S': () => kaydet(false), 'Ctrl+Shift+S': () => kaydet(true), 'Ctrl+N': () => pencereAc('new-canvas-modal'), 'Ctrl+O': dosyaSec, 'Ctrl+W': () => sekmeKapat(d), 'Ctrl+Shift+T': sonKapananiAc,
    Delete: secimSil, Backspace: secimSil,
    ArrowLeft: () => d?.sel && secimKaydir(-1, 0), ArrowRight: () => d?.sel && secimKaydir(1, 0), ArrowUp: () => d?.sel && secimKaydir(0, -1), ArrowDown: () => d?.sel && secimKaydir(0, 1)
};
const EVDE = new Set(['Ctrl+N', 'Ctrl+O', 'Ctrl+Shift+T']);
window.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        if (pencereAcik()) return $$('.modal-overlay').forEach(m => m.classList.add('hidden'));
        if (renkAyari) return renkAyariKapat(false);
        if (ucTam) return ucTamEkran(false);
        if (e.target.blur) e.target.blur();
        return islem ? undefined : secimBirak();
    }
    if (e.key === 'Enter') {
        if (!$('#new-canvas-modal').classList.contains('hidden')) { e.preventDefault(); return tuvalOlustur(); }
        if (!$('#clear-modal').classList.contains('hidden')) { e.preventDefault(); return TIK['clear-yes'](); }
        if (renkAyari) { e.preventDefault(); return renkAyariKapat(true); }
    }
    const t = tusYazisi(e);
    if (t === 'Ctrl+R' || t === 'Ctrl+Shift+R' || t === 'F5') return e.preventDefault();       // sayfa yenilenirse çizim gider
    if (!t || pencereAcik() || e.target.matches('input:not([type=range]):not([type=checkbox]), select, textarea')) return;
    if (t === 'Space') { e.preventDefault(); if (d && !boslukBasili) { boslukBasili = true; if (fareP) imlec(fareP); } return; }
    const is = SABIT[t] || EYLEM[Object.keys(ayar.keys).find(k => ayar.keys[k] === t)];
    if (!is) return;
    e.preventDefault();
    if (islem || renkAyari || (!d && !EVDE.has(t) && is !== ayarlariAc) || (e.repeat && !/^Arrow|Ctrl\+[ZY]/.test(t))) return;
    is();
});
window.addEventListener('keyup', e => { if (e.code === 'Space') { boslukBasili = false; if (fareP && d) imlec(fareP); } });
window.addEventListener('blur', () => { boslukBasili = false; });
new ResizeObserver(() => { ustKirli = true; if (ucTam) ucTamEkran(true); }).observe(editorEl);

// ---------------------------------------------------------------- başlangıç
window.addEventListener('ayar', () => { aracPaneli(); modelYaz(); durumYaz(); ustKirli = true; });
(async () => {
    const surum = String(ipcRenderer.sendSync('get-app-version'));
    $('#app-version').textContent = 'v' + surum;
    ayarBagla(); paletCiz(); opaklikSec(1); ayarUygula(); aracSec('brush'); ucKatmanSec('both'); ucHareketSec('none');
    sekmeAc(null);
    await kurtar();
    for (const p of await ipcRenderer.invoke('start-files') || []) await dosyaAc(p);
    const notlar = YENILIKLER[surum];
    if (notlar && oku('oxes_surum', '') !== surum) bildir(`${ceviri('updated')} ${surum}`, notlar[ayar.lang]);
    yaz('oxes_surum', surum);
})();
