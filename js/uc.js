// 3D önizleme ve modelin üstünde boyama.
let gosterici = null, ucKatman = 'both', ucHareket = 'none', ucBoya = false, ucTam = false;
const ucKutu = $('#model-3d-container');
const ucOlur = () => !!d && !!Skin.harita(d.w, d.h, d.ince);

function ucKur() {
    if (gosterici) return true;
    try {
        gosterici = new skinview3d.SkinViewer({ width: 280, height: 320, zoom: .85 });
    } catch (e) { console.warn('3D açılamadı:', e.message); return false; }
    const k = gosterici.controls;
    k.mouseButtons = { LEFT: 0, MIDDLE: 1, RIGHT: 0 };   // sağ tuş da döndürür
    gosterici.canvas.addEventListener('contextmenu', e => e.preventDefault());
    ucKutu.prepend(gosterici.canvas);
    new ResizeObserver(ucBoyutla).observe(ucKutu);
    ucKatmanSec(ucKatman); ucHareketSec(ucHareket);
    return true;
}
function ucBoyutla() {
    const w = ucKutu.clientWidth, h = ucKutu.clientHeight;
    if (gosterici && w > 20 && h > 20) gosterici.setSize(w, h);
}
function ucYenile() {
    const goster = !!d && ayar.view3d, olur = ucOlur();
    $('#btn-toggle-3d').classList.toggle('active', ayar.view3d);
    $('#uc-ayar').classList.toggle('hidden', !goster || !olur);
    $('#uc-yok').classList.toggle('hidden', !goster || olur);
    ucKutu.classList.toggle('hidden', !goster || !olur);
    if (ucTam && (!goster || !olur)) ucTamEkran(false);
    if (!goster || !olur || !ucKur()) { if (gosterici) gosterici.renderPaused = true; return; }
    gosterici.renderPaused = false;
    gosterici.loadSkin(ucDoku(), { model: d.ince ? 'slim' : 'default' });
}
/** Boş iç katman oyunda siyahtır; çizilen yer seçilsin diye önizlemede gri gösterilir. */
const ucTuval = document.createElement('canvas');
function ucDoku() {
    ucTuval.width = d.w; ucTuval.height = d.h;
    const x = ucTuval.getContext('2d');
    for (const a of Skin.harita(d.w, d.h, d.ince).alanlar) if (!a.dis) { x.fillStyle = (AYDINLIK[a.yuz] || '#6b7284'); x.fillRect(a.x, a.y, a.w, a.h); }
    x.drawImage(tuval, 0, 0);
    return ucTuval;
}
const AYDINLIK = { front: '#7b8296', back: '#7b8296', top: '#8b92a6', bottom: '#5c6375' };
window.addEventListener('uc-boyut', ucYenile);

function ucKatmanSec(k) {
    ucKatman = k;
    const s = gosterici?.playerObject.skin;
    if (s) { s.setInnerLayerVisible(k !== 'outer'); s.setOuterLayerVisible(k !== 'inner'); }
    for (const b of $$('[data-katman]')) b.classList.toggle('active', b.dataset.katman === k);
}
function ucHareketSec(h) {
    ucHareket = h;
    if (gosterici) {
        gosterici.playerObject.resetJoints?.();
        gosterici.animation = h === 'walk' ? new skinview3d.WalkingAnimation() : h === 'run' ? new skinview3d.RunningAnimation() : null;
        if (h === 'walk') gosterici.animation.speed = .7;
    }
    for (const b of $$('[data-hareket]')) b.classList.toggle('active', b.dataset.hareket === h);
}
function ucBoyaSec(v) {
    ucBoya = v;
    $('#btn-paint-3d').classList.toggle('active', v);
    $('#uc-ipucu').classList.toggle('hidden', !v);
    if (v && ucHareket !== 'none') ucHareketSec('none');   // kıpırdayan modeli boyamak zor
}
function ucTamEkran(v) {
    ucTam = v && ayar.view3d && ucOlur();
    document.body.style.setProperty('--cubuk-boy', $('#bottom-toolbar').offsetHeight + 'px');
    ucKutu.classList.toggle('fullscreen', ucTam);
    $('#btn-fullscreen-3d').classList.toggle('active', ucTam);
    ucBoyutla();
}
function modelDegistir() { if (d) { d.ince = !d.ince; ciz(); modelYaz(); } }
function modelYaz() { $('#model-ad').textContent = ceviri(d?.ince ? 'slim' : 'classic'); }

/** Ekran noktasındaki skin pikseli. zorla: 'inner' | 'outer' ise yalnız o katman (saydam olsa da). */
function ucPiksel(e, zorla) {
    const v = gosterici, r = v.canvas.getBoundingClientRect(), kam = v.camera, V3 = kam.position.constructor;
    const nx = (e.clientX - r.left) / r.width * 2 - 1, ny = 1 - (e.clientY - r.top) / r.height * 2;
    v.playerObject.updateWorldMatrix(true, true); kam.updateMatrixWorld();
    const yakin = new V3(nx, ny, -1).unproject(kam), uzak = new V3(nx, ny, 1).unproject(kam), vurus = [];
    for (const p of v.playerObject.skin.getBodyParts()) for (const kat of ['inner', 'outer']) {
        if (zorla ? zorla !== kat : ucKatman !== 'both' && ucKatman !== kat) continue;
        p[kat + 'Layer'].traverse(m => {
            if (!m.isMesh) return;
            const ters = m.matrixWorld.clone().invert(), a = yakin.clone().applyMatrix4(ters), b = uzak.clone().applyMatrix4(ters).sub(a);
            const { position: P, uv: U } = m.geometry.attributes, I = m.geometry.index;
            for (let i = 0; i < I.count; i += 3) {
                const [x, y, z] = [0, 1, 2].map(k => I.getX(i + k)), A = new V3().fromBufferAttribute(P, x), e1 = new V3().fromBufferAttribute(P, y).sub(A), e2 = new V3().fromBufferAttribute(P, z).sub(A);
                const h = b.clone().cross(e2), det = e1.dot(h);
                if (Math.abs(det) < 1e-9) continue;
                const s = a.clone().sub(A), u = s.dot(h) / det, q = s.clone().cross(e1), w = b.dot(q) / det, t = e2.dot(q) / det;
                if (u < 0 || w < 0 || u + w > 1 || t < 0) continue;
                const k = 1 - u - w, tu = U.getX(x) * k + U.getX(y) * u + U.getX(z) * w, tv = U.getY(x) * k + U.getY(y) * u + U.getY(z) * w;
                vurus.push({ t, kat, tu, tv, on: det > 0 });
            }
        });
    }
    vurus.sort((a, b) => a.t - b.t);
    for (const h of vurus) {
        const n = ucPikselYeri(h);
        if (!n) continue;
        if (!zorla && ucKatman === 'both' && h.kat === 'outer' && !d.px[(n.y * d.w + n.x) * 4 + 3]) continue;   // boş dış katmanın altı boyanır
        if (zorla && !h.on) continue;
        return { ...n, kat: h.kat };
    }
    return null;
}
/** Doku koordinatı -> tuval pikseli. 64x32 skinlerde sol kol/bacak sağın aynasıdır. */
function ucPikselYeri({ tu, tv }) {
    const W = d.w;
    let x = kis(Math.floor(tu * W), W), y = kis(Math.floor((1 - tv) * W), W);
    if (y >= d.h) {
        const j = Skin.harita(W, W, false).ayna[y * W + x];
        if (j < 0) return null;
        x = j % W; y = j / W | 0;
        if (y >= d.h) return null;
    }
    return { x, y, alan: Skin.harita(d.w, d.h, d.ince).alan(x, y) };
}

let ucIs = null;
ucKutu.addEventListener('pointerdown', e => {
    if (!ucBoya || e.button !== 0 || e.target !== gosterici?.canvas || renkAyari || islem || !['brush', 'eraser', 'fill', 'picker'].includes(arac)) return;
    const p = ucPiksel(e);
    if (!p) return;                                    // boşluk: model döner
    e.stopPropagation(); e.preventDefault();
    if (arac === 'picker' || e.altKey) { if (renkAl(p.x, p.y) && arac === 'picker') aracSec('brush'); return; }
    if (arac === 'fill') return doldur(p.x, p.y, p.alan);
    ucKutu.setPointerCapture(e.pointerId);
    islem = boyaBasla(arac === 'eraser');
    ucIs = { son: p, kat: p.kat };
    boyaNokta(islem, p.x, p.y, p.alan); ciz();
}, true);
ucKutu.addEventListener('pointermove', e => {
    if (!d || !gosterici || !ucBoya || (!ucIs && e.buttons)) return;
    const p = ucPiksel(e, ucIs?.kat);
    fareP = p && { ...p, ic: true }; ustKirli = true; durumYaz();
    gosterici.canvas.style.cursor = p ? 'crosshair' : 'grab';
    if (!ucIs) return;
    e.stopPropagation();
    if (!p) { ucIs.son = null; return; }
    const s = ucIs.son?.alan === p.alan ? ucIs.son : p;
    cizgi(s.x, s.y, p.x, p.y, (x, y) => boyaNokta(islem, x, y, p.alan));
    ucIs.son = p; ciz();
}, true);
const ucBitir = () => { if (!ucIs) return; const silgi = islem.silgi; ucIs = islem = null; sonNokta = null; kaydetAdim(); if (!silgi) renkKullanildi(); };
ucKutu.addEventListener('pointerup', ucBitir, true);
ucKutu.addEventListener('pointercancel', ucBitir, true);
ucKutu.addEventListener('pointerleave', () => { if (!ucIs && ucBoya) { fareP = null; ustKirli = true; durumYaz(); } });
