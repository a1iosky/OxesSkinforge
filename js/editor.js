// Belge (tek gerçek kaynak: d.px pikselleri), geri alma, seçim, araçlar ve çizim.
// Seçim: d.sel = tuval boyunda maske ya da null. Taşınan/boyutlanan parça: d.yuzen; altındaki tuval d.yuzen.taban'da durur,
// tuval her zaman sonucu gösterir. Bu yüzden "uygulama" adımı yoktur: kaydetme, 3D ve geri alma hep doğru resmi görür.
const editorEl = $('#editor-container'), tuval = $('#skinCanvas'), tctx = tuval.getContext('2d', { willReadFrequently: true });
const ust = $('#overlay'), uctx = ust.getContext('2d');
let d = null;                       // açık belge
let arac = 'brush', simetri = false;
const firca = { brush: { size: 1, shape: 'square' }, eraser: { size: 1, shape: 'square' } };
const yayilma = { fill: 'contiguous', 'magic-select': 'contiguous' };
const SECIM = new Set(['select', 'free-select', 'magic-select']);

// ---------------------------------------------------------------- belge ve geçmiş
let belgeNo = 0;
function belgeYap(w, h, px, ek = {}) {
    const b = { id: ++belgeNo, w, h, px: px || new Uint8ClampedArray(w * h * 4), sel: null, yuzen: null, z: 0, x: 0, y: 0, ince: false, ad: '', yol: null, gecmis: [], adim: -1, kayitAdim: null, ...ek };
    b.gecmis = [anlik(b)]; b.adim = 0; b.kayitAdim = ek.kirli ? null : b.gecmis[0];
    delete b.kirli;
    return b;
}
const anlik = b => ({ px: b.px.slice(), sel: b.sel, yuzen: b.yuzen });
const kirliMi = b => b.gecmis[b.adim].px !== b.kayitAdim?.px;

/** Biten işlemi geçmişe yazar. Resim değişmediyse (yalnız seçim) aynı piksel dizisi paylaşılır, dosya kirli sayılmaz. */
function kaydetAdim() {
    const onceki = d.gecmis[d.adim], ayni = esit(onceki.px, d.px);
    if (ayni && onceki.sel === d.sel && onceki.yuzen === d.yuzen) return;
    d.gecmis.length = d.adim + 1;
    d.gecmis.push({ px: ayni ? onceki.px : d.px.slice(), sel: d.sel, yuzen: d.yuzen });
    const sinir = Math.max(20, Math.min(300, Math.floor(256e6 / d.px.length)));
    if (d.gecmis.length > sinir) d.gecmis.splice(0, d.gecmis.length - sinir);
    d.adim = d.gecmis.length - 1;
    if (!ayni) window.dispatchEvent(new Event('degisti'));
    durumYaz();
}
function esit(a, b) {
    if (a.length !== b.length) return false;
    const x = new Uint32Array(a.buffer, a.byteOffset, a.length >> 2), y = new Uint32Array(b.buffer, b.byteOffset, b.length >> 2);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
}
function adimaGit(n) {
    if (!d || islem || n < 0 || n >= d.gecmis.length) return;
    const g = d.gecmis[d.adim = n];
    d.px.set(g.px); d.sel = g.sel; d.yuzen = g.yuzen; sonNokta = null;
    ciz(); durumYaz();
    window.dispatchEvent(new Event('degisti'));
}
const geriAl = () => d && adimaGit(d.adim - 1), ileriAl = () => d && adimaGit(d.adim + 1);

// ---------------------------------------------------------------- görüntü
let ucBoyutKirli = false, ustKirli = false;
function ciz() {
    if (!d) return;
    tctx.putImageData(new ImageData(d.px, d.w, d.h), 0, 0);
    ucBoyutKirli = ustKirli = true;
}
function yerlestir() {
    if (!d) return;
    const w = $('#canvas-wrapper');
    w.style.width = d.w * d.z + 'px'; w.style.height = d.h * d.z + 'px';
    w.style.transform = `translate(${Math.round(d.x)}px, ${Math.round(d.y)}px)`;
    const b = d.z * (d.z >= 6 ? 2 : 8);
    tuval.style.backgroundSize = `${b}px ${b}px`;
    ustKirli = true; durumYaz();
}
function sigdir() {
    if (!d) return;
    const W = editorEl.clientWidth, H = editorEl.clientHeight - 26, z = Math.min((W - 40) / d.w, (H - 40) / d.h);
    d.z = z >= 1 ? Math.floor(z) : Math.max(.1, z);
    d.x = Math.round((W - d.w * d.z) / 2); d.y = Math.round((H - d.h * d.z) / 2);
    yerlestir();
}
function yakinlas(yon, cx, cy) {
    const eski = d.z;
    let z = eski * (yon > 0 ? 1.2 : 1 / 1.2);
    if (z >= 1.5) z = yon > 0 ? Math.max(Math.floor(eski) + 1, Math.round(z)) : Math.min(Math.ceil(eski) - 1, Math.round(z));
    z = Math.max(.1, Math.min(80, z));
    d.x = cx - (cx - d.x) * z / eski; d.y = cy - (cy - d.y) * z / eski; d.z = z;
    yerlestir();
}

const IZGARA = { white: 'rgba(255,255,255,.55)', black: 'rgba(0,0,0,.6)', gray: 'rgba(52,57,70,.6)', grid: 'rgba(70,170,255,.55)' };
let karinca = 0, fareP = null;
function ustCiz() {
    const o = devicePixelRatio || 1, W = editorEl.clientWidth, H = editorEl.clientHeight;
    if (ust.width !== Math.round(W * o) || ust.height !== Math.round(H * o)) { ust.width = Math.round(W * o); ust.height = Math.round(H * o); }
    uctx.setTransform(1, 0, 0, 1, 0, 0); uctx.clearRect(0, 0, ust.width, ust.height);
    if (!d) return;
    uctx.setTransform(o, 0, 0, o, 0, 0);
    const X = x => Math.round(Math.round(d.x) + x * d.z) + .5, Y = y => Math.round(Math.round(d.y) + y * d.z) + .5;
    uctx.lineWidth = 1; uctx.setLineDash([]);
    const x0 = Math.max(0, Math.floor(-d.x / d.z)), x1 = Math.min(d.w, Math.ceil((W - d.x) / d.z)), y0 = Math.max(0, Math.floor(-d.y / d.z)), y1 = Math.min(d.h, Math.ceil((H - d.y) / d.z));
    if (ayar.grid !== 'off' && d.z >= 5 && x1 > x0 && y1 > y0) {
        uctx.strokeStyle = IZGARA[ayar.grid]; uctx.beginPath();
        for (let x = x0; x <= x1; x++) { uctx.moveTo(X(x), Y(y0)); uctx.lineTo(X(x), Y(y1)); }
        for (let y = y0; y <= y1; y++) { uctx.moveTo(X(x0), Y(y)); uctx.lineTo(X(x1), Y(y)); }
        uctx.stroke();
    }
    const h = Skin.harita(d.w, d.h, d.ince);
    if (ayar.parts && h && d.z * d.w >= 256) for (const a of h.alanlar) {
        uctx.strokeStyle = a.dis ? 'rgba(255,170,60,.95)' : 'rgba(65,166,246,.95)';
        uctx.strokeRect(X(a.x), Y(a.y), a.w * d.z, a.h * d.z);
    }
    // fırça izi
    if (fareP && (arac === 'brush' || arac === 'eraser') && !kaydir) {
        const izle = p => {
            uctx.fillStyle = arac === 'brush' ? `rgba(${renk.join()},${Math.max(.35, opaklik * .7)})` : 'rgba(255,255,255,.45)';
            const P = new Path2D();
            for (const [x, y] of p) if (x >= 0 && y >= 0 && x < d.w && y < d.h && (!d.sel || d.sel[y * d.w + x])) P.rect(X(x) - .5, Y(y) - .5, X(x + 1) - X(x), Y(y + 1) - Y(y));
            uctx.fill(P);
        };
        const p = damga(fareP.x, fareP.y, firca[arac]);
        izle(p);
        if (simetri && h) izle(p.filter(([x, y]) => x >= 0 && y >= 0 && x < d.w && y < d.h).map(([x, y]) => h.ayna[y * d.w + x]).filter(i => i >= 0).map(i => [i % d.w, i / d.w | 0]));
        const q = firca[arac].size, k = q >> 1;
        uctx.strokeStyle = 'rgba(0,0,0,.8)'; uctx.strokeRect(X(fareP.x - k) - 1, Y(fareP.y - k) - 1, q * d.z + 2, q * d.z + 2);
        uctx.strokeStyle = 'rgba(255,255,255,.9)'; uctx.strokeRect(X(fareP.x - k), Y(fareP.y - k), q * d.z, q * d.z);
    }
    // seçim
    const m = islem?.tur === 'cizgi' ? islem.maske : d.sel;
    if (m) {
        const P = new Path2D(), W2 = d.w;
        const var_ = (x, y) => x >= 0 && y >= 0 && x < W2 && y < d.h && m[y * W2 + x];
        for (let y = 0; y < d.h; y++) for (let x = 0; x < W2; x++) {
            if (!m[y * W2 + x]) continue;
            if (!var_(x, y - 1)) { P.moveTo(X(x), Y(y)); P.lineTo(X(x + 1), Y(y)); }
            if (!var_(x, y + 1)) { P.moveTo(X(x), Y(y + 1)); P.lineTo(X(x + 1), Y(y + 1)); }
            if (!var_(x - 1, y)) { P.moveTo(X(x), Y(y)); P.lineTo(X(x), Y(y + 1)); }
            if (!var_(x + 1, y)) { P.moveTo(X(x + 1), Y(y)); P.lineTo(X(x + 1), Y(y + 1)); }
        }
        uctx.strokeStyle = '#000'; uctx.stroke(P);
        uctx.strokeStyle = '#fff'; uctx.setLineDash([5, 5]); uctx.lineDashOffset = -karinca; uctx.stroke(P); uctx.setLineDash([]);
        const k = !islem && SECIM.has(arac) && tutamaclar();
        if (k) for (const [, x, y] of k) { uctx.fillStyle = '#fff'; uctx.strokeStyle = '#1268b3'; uctx.fillRect(x - 3.5, y - 3.5, 7, 7); uctx.strokeRect(x - 3.5, y - 3.5, 7, 7); }
    }
}
let sonKare = 0;
function kare(t) {
    if (d) {
        if (ucBoyutKirli) { ucBoyutKirli = false; window.dispatchEvent(new Event('uc-boyut')); }
        if ((d.sel || islem?.tur === 'cizgi') && t - sonKare > 60) { sonKare = t; karinca = (karinca + 1) % 10; ustKirli = true; }
        if (ustKirli) { ustKirli = false; ustCiz(); }
    }
    requestAnimationFrame(kare);
}
requestAnimationFrame(kare);

// ---------------------------------------------------------------- renk
let renk = [255, 0, 0], opaklik = 1;
/** Kaynak rengi hedefin üstüne koyar (saydamlık karışımı). */
function ustune(px, i, r, g, b, a) {
    if (a >= 255 || px[i + 3] === 0) { px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a; return; }
    if (a <= 0) return;
    const as = a / 255, ad = px[i + 3] / 255, ao = as + ad * (1 - as);
    px[i] = (r * as + px[i] * ad * (1 - as)) / ao; px[i + 1] = (g * as + px[i + 1] * ad * (1 - as)) / ao; px[i + 2] = (b * as + px[i + 2] * ad * (1 - as)) / ao; px[i + 3] = ao * 255;
}

// ---------------------------------------------------------------- fırça
function damga(cx, cy, f) {
    const n = f.size, k = n >> 1, p = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        if (f.shape === 'circle' && n > 2) { const dx = x - (n - 1) / 2, dy = y - (n - 1) / 2; if (dx * dx + dy * dy > n * n / 4) continue; }
        p.push([cx - k + x, cy - k + y]);
    }
    return p;
}
function cizgi(x0, y0, x1, y1, f) {
    const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    for (let e = dx - dy; ;) {
        f(x0, y0);
        if (x0 === x1 && y0 === y1) return;
        const e2 = 2 * e;
        if (e2 > -dy) { e -= dy; x0 += sx; }
        if (e2 < dx) { e += dx; y0 += sy; }
    }
}
/** Bir fırça hareketi boyunca her piksel bir kez boyanır; yarı saydam renk üst üste binip koyulaşmaz. */
function boyaBasla(silgi) { seciminUstuneYaz(); return { tur: 'boya', silgi, boyandi: new Uint8Array(d.w * d.h) }; }
function boyaNokta(is, x, y, alan) {
    const h = simetri && Skin.harita(d.w, d.h, d.ince);
    const tek = i => {
        if (is.boyandi[i] || (d.sel && !d.sel[i])) return;
        is.boyandi[i] = 1;
        if (is.silgi) d.px.fill(0, i * 4, i * 4 + 4); else ustune(d.px, i * 4, ...renk, Math.round(opaklik * 255));
    };
    for (const [px, py] of damga(x, y, firca[is.silgi ? 'eraser' : 'brush'])) {
        if (px < 0 || py < 0 || px >= d.w || py >= d.h) continue;
        if (alan && (px < alan.x || py < alan.y || px >= alan.x + alan.w || py >= alan.y + alan.h)) continue;
        const i = py * d.w + px;
        tek(i);
        if (h && h.ayna[i] >= 0) tek(h.ayna[i]);
    }
}
/** Boyamaya başlanınca yüzen parça olduğu yere yapışır, seçim kalır. */
function seciminUstuneYaz() { d.yuzen = null; }

function benzer(x, y, tip, alan) {
    const m = new Uint8Array(d.w * d.h), p = new Uint32Array(d.px.buffer, d.px.byteOffset, d.w * d.h), bas = y * d.w + x;
    const bos = d.px[bas * 4 + 3] === 0, uyar = i => bos ? d.px[i * 4 + 3] === 0 : p[i] === p[bas];   // saydamların gizli rengi önemsiz
    if (tip === 'global') { for (let i = 0; i < m.length; i++) if (uyar(i)) m[i] = 1; return m; }
    const yigin = [bas]; m[bas] = 1;
    while (yigin.length) {
        const i = yigin.pop(), cx = i % d.w, cy = i / d.w | 0;
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx < 0 || ny < 0 || nx >= d.w || ny >= d.h) continue;
            if (alan && (nx < alan.x || ny < alan.y || nx >= alan.x + alan.w || ny >= alan.y + alan.h)) continue;
            const j = ny * d.w + nx;
            if (!m[j] && uyar(j)) { m[j] = 1; yigin.push(j); }
        }
    }
    return m;
}
function doldur(x, y, alan) {
    if (d.sel && !d.sel[y * d.w + x]) return;
    seciminUstuneYaz();
    const m = benzer(x, y, yayilma.fill, alan), h = simetri && Skin.harita(d.w, d.h, d.ince), a = Math.round(opaklik * 255);
    if (h) for (let i = 0, n = m.slice(); i < n.length; i++) if (n[i] && h.ayna[i] >= 0) m[h.ayna[i]] = 1;
    for (let i = 0; i < m.length; i++) if (m[i] && (!d.sel || d.sel[i])) { d.px[i * 4] = renk[0]; d.px[i * 4 + 1] = renk[1]; d.px[i * 4 + 2] = renk[2]; d.px[i * 4 + 3] = a; }
    ciz(); kaydetAdim(); renkKullanildi();
}
function renkAl(x, y) {
    const i = (y * d.w + x) * 4;
    if (!d.px[i + 3]) { bildir(ceviri('emptyPixel')); return false; }
    opaklikSec(d.px[i + 3] / 255); renkSec([d.px[i], d.px[i + 1], d.px[i + 2]]);
    return true;
}

// ---------------------------------------------------------------- seçim
function sinir(m, w = d.w, h = d.h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < m.length; i++) if (m[i]) { const x = i % w, y = i / w | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
/** Yeni maskeyi seçime uygular: yeni / ekle / çıkar. */
function secimBirlestir(m, kip) {
    d.yuzen = null;
    if (kip !== 'yeni' && d.sel) { const e = d.sel; m = m.map((v, i) => kip === 'ekle' ? (v | e[i]) : (e[i] && !v ? 1 : 0)); }
    else if (kip === 'cikar') m = null;
    d.sel = m && m.some(v => v) ? m : null;
    ustKirli = true; kaydetAdim(); aracPaneli();
}
function secimBirak() { if (d && (d.sel || d.yuzen)) { d.sel = d.yuzen = null; ustKirli = true; kaydetAdim(); aracPaneli(); } }
function hepsiniSec() { if (d) { if (!SECIM.has(arac)) aracSec('select'); secimBirlestir(new Uint8Array(d.w * d.h).fill(1), 'yeni'); } }

/** Seçili pikselleri kaldırıp taşınabilir parçaya çevirir. kopya: altta kalan durur. */
function kaldir(kopya) {
    if (d.yuzen) { if (kopya) d.yuzen = { ...d.yuzen, taban: d.px.slice() }; return true; }
    const s = d.sel && sinir(d.sel);
    if (!s) return false;
    const px = new Uint8ClampedArray(s.w * s.h * 4), m = new Uint8Array(s.w * s.h), taban = d.px.slice();
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const i = (s.y + y) * d.w + s.x + x, j = y * s.w + x;
        if (!d.sel[i]) continue;
        m[j] = 1; px.set(d.px.subarray(i * 4, i * 4 + 4), j * 4);
        if (!kopya) taban.fill(0, i * 4, i * 4 + 4);
    }
    d.yuzen = { taban, px, m, nw: s.w, nh: s.h, x: s.x, y: s.y, w: s.w, h: s.h };
    return true;
}
/** Yüzen parçayı yeni yerine koyup tuvali ve seçimi yeniden kurar. */
function yuzdur(f) {
    d.yuzen = f; d.px.set(f.taban);
    const sel = new Uint8Array(d.w * d.h);
    for (let y = Math.max(0, f.y); y < Math.min(d.h, f.y + f.h); y++) for (let x = Math.max(0, f.x); x < Math.min(d.w, f.x + f.w); x++) {
        const j = Math.floor((y - f.y + .5) * f.nh / f.h) * f.nw + Math.floor((x - f.x + .5) * f.nw / f.w);
        if (!f.m[j]) continue;
        const i = y * d.w + x; sel[i] = 1;
        ustune(d.px, i * 4, f.px[j * 4], f.px[j * 4 + 1], f.px[j * 4 + 2], f.px[j * 4 + 3]);
    }
    d.sel = sel; ciz();
}
const secimKaydir = (dx, dy) => { if (kaldir()) { yuzdur({ ...d.yuzen, x: d.yuzen.x + dx, y: d.yuzen.y + dy }); kaydetAdim(); } };
/** Yatay / dikey çevir, 90° döndür. */
function secimDondur(tip) {
    if (!d || !kaldir()) return;
    const f = d.yuzen, don = tip === 'don', nw = don ? f.nh : f.nw, nh = don ? f.nw : f.nh, px = new Uint8ClampedArray(f.px.length), m = new Uint8Array(f.m.length);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        const [ex, ey] = don ? [y, f.nh - 1 - x] : tip === 'yatay' ? [f.nw - 1 - x, y] : [x, f.nh - 1 - y], j = ey * f.nw + ex, i = y * nw + x;
        m[i] = f.m[j]; px.set(f.px.subarray(j * 4, j * 4 + 4), i * 4);
    }
    const w = don ? f.h : f.w, h = don ? f.w : f.h;
    yuzdur({ ...f, px, m, nw, nh, w, h, x: Math.round(f.x + (f.w - w) / 2), y: Math.round(f.y + (f.h - h) / 2) });
    kaydetAdim();
}
function secimSil() {
    if (!d?.sel) return;
    if (d.yuzen) d.px.set(d.yuzen.taban); else for (let i = 0; i < d.sel.length; i++) if (d.sel[i]) d.px.fill(0, i * 4, i * 4 + 4);
    d.yuzen = d.sel = null; ciz(); kaydetAdim(); aracPaneli();
}

let pano = null;
function kopyala(kes) {
    if (!d) return;
    const m = d.sel || new Uint8Array(d.w * d.h).fill(1), s = sinir(m), px = new Uint8ClampedArray(s.w * s.h * 4), pm = new Uint8Array(s.w * s.h);
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) { const i = (s.y + y) * d.w + s.x + x, j = y * s.w + x; if (m[i]) { pm[j] = 1; px.set(d.px.subarray(i * 4, i * 4 + 4), j * 4); } }
    const c = document.createElement('canvas'); c.width = s.w; c.height = s.h; c.getContext('2d').putImageData(new ImageData(px, s.w, s.h), 0, 0);
    const url = c.toDataURL();
    clipboard.writeImage(nativeImage.createFromDataURL(url));
    pano = { px, m: pm, ...s, iz: panoIzi() };
    if (kes && d.sel) secimSil(); else bildir(ceviri('copied'));
}
const panoIzi = () => { const i = clipboard.readImage(); return i.isEmpty() ? '' : i.toDataURL(); };
/** Kendi kopyamız kopyalandığı yere, dışarıdan gelen resim ekranın ortasına düşer. */
async function yapistir() {
    if (!d) return;
    let p = pano;
    const iz = panoIzi();
    if (iz && iz !== pano?.iz) {
        try { const r = await resimOku(iz); p = { ...r, m: new Uint8Array(r.w * r.h).fill(1) }; } catch { return bildir(ceviri('openFail')); }
        p.x = Math.round((d.w - p.w) / 2); p.y = Math.round((d.h - p.h) / 2);
        for (const [e, b] of [['x', 'w'], ['y', 'h']]) if (p[b] > d[b]) p[e] = 0;
    }
    if (!p) return bildir(ceviri('nothingPaste'));
    if (!SECIM.has(arac)) aracSec('select');
    const x = Math.max(0, Math.min(p.x, d.w - Math.min(p.w, d.w))), y = Math.max(0, Math.min(p.y, d.h - Math.min(p.h, d.h)));
    yuzdur({ taban: d.px.slice(), px: p.px, m: p.m, nw: p.w, nh: p.h, x, y, w: p.w, h: p.h });
    kaydetAdim(); aracPaneli();
}

function aynala() {
    if (!d) return;
    if (d.sel) return secimDondur('yatay');
    const h = Skin.harita(d.w, d.h, d.ince), y = d.px.slice();
    for (let i = 0; i < d.w * d.h; i++) {
        const j = h ? h.ayna[i] : (i / d.w | 0) * d.w + d.w - 1 - i % d.w;
        if (j >= 0) y.set(d.px.subarray(i * 4, i * 4 + 4), j * 4);
    }
    d.px.set(y); ciz(); kaydetAdim();
}
function temizle() { if (d) { d.px.fill(0); d.sel = d.yuzen = null; ciz(); kaydetAdim(); aracPaneli(); } }

// ---------------------------------------------------------------- tutamaçlar (boyutlandırma)
const TUT = [['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['w', 0, .5], ['e', 1, .5], ['sw', 0, 1], ['s', .5, 1], ['se', 1, 1]];
const kutu = () => d.yuzen || (d.sel && sinir(d.sel));
function tutamaclar() {
    const s = kutu();
    if (!s || (s.w === d.w && s.h === d.h && !d.yuzen)) return null;
    return TUT.map(([ad, u, v]) => [ad, Math.round(d.x + (s.x + s.w * u) * d.z), Math.round(d.y + (s.y + s.h * v) * d.z)]);
}
const tutamacta = (mx, my) => tutamaclar()?.find(([, x, y]) => Math.abs(mx - x) <= 6 && Math.abs(my - y) <= 6)?.[0];
const IMLEC = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', n: 'ns-resize', s: 'ns-resize', e: 'ew-resize', w: 'ew-resize' };

// ---------------------------------------------------------------- fare
let islem = null, kaydir = null, sonNokta = null, boslukBasili = false;
function nokta(e) {
    const r = editorEl.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, x = Math.floor((mx - Math.round(d.x)) / d.z), y = Math.floor((my - Math.round(d.y)) / d.z);
    return { mx, my, x, y, ic: x >= 0 && y >= 0 && x < d.w && y < d.h };
}
const kis = (v, n) => Math.max(0, Math.min(n - 1, v));

editorEl.addEventListener('pointerdown', e => {
    if (!d || islem || kaydir || e.target.closest('#home-screen, #status-bar')) return;
    document.activeElement?.blur?.();
    const p = nokta(e);
    if (e.button === 1 || (e.button === 0 && boslukBasili)) { e.preventDefault(); kaydir = { mx: e.clientX, my: e.clientY, x: d.x, y: d.y }; editorEl.setPointerCapture(e.pointerId); imlec(p); return; }
    if (e.button !== 0 || renkAyari) return;
    editorEl.setPointerCapture(e.pointerId);
    if (SECIM.has(arac)) return secimBasla(e, p);
    if (!p.ic && arac !== 'brush' && arac !== 'eraser') return;
    if (arac === 'picker' || (arac === 'brush' && e.altKey)) { if (p.ic && renkAl(p.x, p.y) && arac === 'picker') aracSec('brush'); return; }
    if (arac === 'fill') return doldur(p.x, p.y);
    islem = boyaBasla(arac === 'eraser');
    const b = e.shiftKey && sonNokta ? sonNokta : p;
    cizgi(b.x, b.y, p.x, p.y, (x, y) => boyaNokta(islem, x, y));
    islem.x = p.x; islem.y = p.y; ciz();
});
function secimBasla(e, p) {
    const kip = e.shiftKey ? 'ekle' : e.altKey ? 'cikar' : 'yeni';
    if (kip === 'yeni' && d.sel) {
        const t = tutamacta(p.mx, p.my);
        if (t) { kaldir(); islem = { tur: 'boyut', t, f: d.yuzen, p }; return; }
        if (p.ic && d.sel[p.y * d.w + p.x]) { islem = { tur: 'tasi', kopya: e.ctrlKey || e.metaKey, p }; imlec(p); return; }
    }
    if (arac === 'magic-select') { if (p.ic) secimBirlestir(benzer(p.x, p.y, yayilma['magic-select']), kip); else if (kip === 'yeni') secimBirak(); return; }
    islem = { tur: 'cizgi', kip, p, son: p, oynadi: false, maske: new Uint8Array(d.w * d.h), iz: [[p.x, p.y]] };
    if (arac === 'free-select' && p.ic) islem.maske[p.y * d.w + p.x] = 1;
}
editorEl.addEventListener('pointermove', e => {
    if (!d) return;
    const olaylar = islem?.tur === 'boya' ? e.getCoalescedEvents?.() || [e] : [e];
    for (const o of olaylar.length ? olaylar : [e]) hareket(o);
});
function hareket(e) {
    const p = nokta(e);
    fareP = p; ustKirli = true; durumYaz();
    if (kaydir) { d.x = kaydir.x + e.clientX - kaydir.mx; d.y = kaydir.y + e.clientY - kaydir.my; yerlestir(); return; }
    if (!islem) return imlec(p);
    const i = islem;
    if (i.tur === 'boya') {
        if (p.x === i.x && p.y === i.y) return;
        cizgi(i.x, i.y, p.x, p.y, (x, y) => boyaNokta(i, x, y)); i.x = p.x; i.y = p.y; ciz();
    } else if (i.tur === 'cizgi') {
        if (p.x === i.son.x && p.y === i.son.y) return;
        i.oynadi = true;
        if (arac === 'select') {
            i.maske.fill(0);
            const ax = Math.min(i.p.x, p.x), bx = Math.max(i.p.x, p.x), ay = Math.min(i.p.y, p.y), by = Math.max(i.p.y, p.y);
            for (let y = Math.max(0, ay); y <= Math.min(d.h - 1, by); y++) for (let x = Math.max(0, ax); x <= Math.min(d.w - 1, bx); x++) i.maske[y * d.w + x] = 1;
        } else cizgi(i.son.x, i.son.y, p.x, p.y, (x, y) => { x = kis(x, d.w); y = kis(y, d.h); i.iz.push([x, y]); i.maske[y * d.w + x] = 1; });
        i.son = p;
    } else if (i.tur === 'tasi') {
        const dx = p.x - i.p.x, dy = p.y - i.p.y;
        if (!i.f) { if (!dx && !dy) return; kaldir(i.kopya); i.f = d.yuzen; }
        yuzdur({ ...i.f, x: i.f.x + dx, y: i.f.y + dy });
    } else if (i.tur === 'boyut') {
        const f = i.f, dx = p.x - i.p.x, dy = p.y - i.p.y;
        let { x, y, w, h } = f;
        if (i.t.includes('w')) { const k = Math.min(dx, w - 1); x += k; w -= k; }
        if (i.t.includes('e')) w = Math.max(1, w + dx);
        if (i.t.includes('n')) { const k = Math.min(dy, h - 1); y += k; h -= k; }
        if (i.t.includes('s')) h = Math.max(1, h + dy);
        yuzdur({ ...f, x, y, w, h });
    }
}
function bitir() {
    if (kaydir) { kaydir = null; if (fareP) imlec(fareP); return; }
    const i = islem;
    if (!i) return;
    islem = null;
    if (i.tur === 'boya') { sonNokta = { x: i.x, y: i.y }; kaydetAdim(); if (!i.silgi) renkKullanildi(); }
    else if (i.tur === 'cizgi') {
        if (!i.oynadi && (arac === 'select' || d.sel) && i.kip === 'yeni') secimBirak();      // boşa tık: seçimi bırak
        else { if (arac === 'free-select') icDoldur(i); secimBirlestir(i.maske, i.kip); }
    } else kaydetAdim();
    if (fareP) imlec(fareP);
    ustKirli = true;
}
editorEl.addEventListener('pointerup', bitir);
editorEl.addEventListener('pointercancel', bitir);
editorEl.addEventListener('pointerleave', () => { if (!islem) { fareP = null; ustKirli = true; durumYaz(); } });
editorEl.addEventListener('auxclick', e => e.preventDefault());

/** Serbest çizgi: uçlar birbirine yakınsa kapatılır; çizginin çevrelediği her piksel seçilir. */
function icDoldur(i) {
    const a = i.iz[0], b = i.iz.at(-1), m = i.maske, w = d.w, h = d.h;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= Math.max(3, i.iz.length * .12)) cizgi(b[0], b[1], a[0], a[1], (x, y) => m[kis(y, h) * w + kis(x, w)] = 1);
    // dışarıdan sızılabilen yerler dışarısı, kalanı içerisi (kenar boşluklu ızgarada)
    const W = w + 2, H = h + 2, dis = new Uint8Array(W * H), y = [0];
    dis[0] = 1;
    while (y.length) {
        const k = y.pop(), cx = k % W, cy = k / W | 0;
        for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]]) {
            if (nx < 0 || ny < 0 || nx >= W || ny >= H || dis[ny * W + nx]) continue;
            if (nx > 0 && ny > 0 && nx <= w && ny <= h && m[(ny - 1) * w + nx - 1]) continue;
            dis[ny * W + nx] = 1; y.push(ny * W + nx);
        }
    }
    for (let j = 0; j < m.length; j++) if (!dis[((j / w | 0) + 1) * W + j % w + 1]) m[j] = 1;
}
function imlec(p) {
    let c = 'crosshair';
    if (kaydir) c = 'grabbing'; else if (boslukBasili) c = 'grab';
    else if (islem?.tur === 'tasi') c = 'move';
    else if (SECIM.has(arac) && d.sel) { const t = tutamacta(p.mx, p.my); if (t) c = IMLEC[t]; else if (p.ic && d.sel[p.y * d.w + p.x]) c = 'move'; }
    editorEl.style.cursor = d ? c : '';
}
editorEl.addEventListener('wheel', e => {
    if (!d) return;
    e.preventDefault();
    const p = nokta(e);
    if (e.ctrlKey && firca[arac]) return boyutSec(arac, firca[arac].size + (e.deltaY < 0 ? 1 : -1));
    if (!islem && !kaydir && e.deltaY) { yakinlas(e.deltaY < 0 ? 1 : -1, p.mx, p.my); fareP = nokta(e); }
}, { passive: false });

// ---------------------------------------------------------------- renk penceresi (Ctrl+U): canlı önizleme, seçim varsa yalnız seçime
let renkAyari = null;
function rgbHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, k = mx - mn;
    if (!k) return [0, 0, l];
    return [(mx === r ? (g - b) / k + (g < b ? 6 : 0) : mx === g ? (b - r) / k + 2 : (r - g) / k + 4) * 60, l > .5 ? k / (2 - mx - mn) : k / (mx + mn), l];
}
function hslRgb(h, s, l) {
    const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
    return [f(0), f(8), f(4)];
}
function renkAyariAc() {
    if (!d || islem || renkAyari) return;
    renkAyari = { px: d.px.slice(), yuzen: d.yuzen }; d.yuzen = null;
    renkAyariSifirla();
    $('#hs-scope').textContent = ceviri(d.sel ? 'hsSel' : 'hsAll');
    $('#hue-sat-card').classList.remove('hidden');
}
const HS = ['hue', 'vib', 'dark', 'alpha'];
function renkAyariSifirla() { for (const k of HS) $(`#hs-${k}`).value = 0; renkAyariCiz(); }
function renkAyariCiz() {
    const [H, V, K, A] = HS.map(k => +$(`#hs-${k}`).value);
    HS.forEach((k, i) => $(`#hs-${k}-val`).textContent = ([H, V, K, A][i] > 0 ? '+' : '') + [H, V, K, A][i] + (i ? '%' : '°'));
    const o = renkAyari.px, px = d.px;
    px.set(o);
    if (H || V || K || A) for (let i = 0; i < o.length; i += 4) {
        if (!o[i + 3] || (d.sel && !d.sel[i >> 2])) continue;
        let [h, s, l] = rgbHsl(o[i], o[i + 1], o[i + 2]);
        h = (h + H + 360) % 360; s = Math.min(1, s * (1 + V / 100)); l = K > 0 ? l * (1 - K / 100) : l + (1 - l) * -K / 100;
        const [r, g, b] = H || V || K ? hslRgb(h, s, l) : [o[i], o[i + 1], o[i + 2]];
        px[i] = r; px[i + 1] = g; px[i + 2] = b;
        px[i + 3] = A > 0 ? o[i + 3] * (1 - A / 100) : o[i + 3] + (255 - o[i + 3]) * -A / 100;
    }
    ciz();
}
function renkAyariKapat(uygula) {
    if (!renkAyari) return;
    if (!uygula || esit(d.px, renkAyari.px)) { d.px.set(renkAyari.px); d.yuzen = renkAyari.yuzen; }
    renkAyari = null; ciz(); kaydetAdim();
    $('#hue-sat-card').classList.add('hidden');
}
