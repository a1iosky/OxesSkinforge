// Skin haritası: hangi piksel hangi parçanın hangi yüzü. Bölge çizgileri, ayna, simetri ve 3D boyama buradan okur.
const Skin = (() => {
    // ad, x, y, en, boy, derinlik, dış katman mı, aynadaki eşi
    const kutular = ince => {
        const k = ince ? 3 : 4;
        return [
            ['head', 0, 0, 8, 8, 8, 0, 0], ['head', 32, 0, 8, 8, 8, 1, 1],
            ['body', 16, 16, 8, 12, 4, 0, 2], ['body', 16, 32, 8, 12, 4, 1, 3],
            ['rightArm', 40, 16, k, 12, 4, 0, 6], ['rightArm', 40, 32, k, 12, 4, 1, 7],
            ['leftArm', 32, 48, k, 12, 4, 0, 4], ['leftArm', 48, 48, k, 12, 4, 1, 5],
            ['rightLeg', 0, 16, 4, 12, 4, 0, 10], ['rightLeg', 0, 32, 4, 12, 4, 1, 11],
            ['leftLeg', 16, 48, 4, 12, 4, 0, 8], ['leftLeg', 0, 48, 4, 12, 4, 1, 9]
        ];
    };
    const yuzler = ([, x, y, w, h, d]) => ({
        top: [x + d, y, w, d], bottom: [x + d + w, y, w, d], right: [x, y + d, d, h],
        front: [x + d, y + d, w, h], left: [x + d + w, y + d, d, h], back: [x + 2 * d + w, y + d, w, h]
    });
    const ESKI = new Set([0, 1, 2, 4, 8]);   // 64x32 eski skinlerdeki kutular

    const bellek = new Map();
    /** Ölçü skin değilse null. */
    function harita(w, h, ince) {
        const tam = w >= 64 && w % 64 === 0 && h === w, eski = w >= 64 && w % 64 === 0 && h * 2 === w;
        if (!tam && !eski) return null;
        const anahtar = `${w}x${h}${ince ? 's' : 'c'}`;
        if (bellek.has(anahtar)) return bellek.get(anahtar);
        const s = w / 64, K = kutular(ince && tam), alanlar = [], sahip = new Int16Array(w * h).fill(-1), ayna = new Int32Array(w * h).fill(-1);
        K.forEach((k, i) => {
            if (eski && !ESKI.has(i)) return;
            const es = yuzler(K[eski ? i : k[7]]), F = yuzler(k);
            for (const f in F) {
                const [x, y, fw, fh] = F[f].map(v => v * s), hedef = es[f === 'right' ? 'left' : f === 'left' ? 'right' : f].map(v => v * s);
                const no = alanlar.push({ parca: k[0], dis: !!k[6], yuz: f, x, y, w: fw, h: fh }) - 1;
                for (let j = 0; j < fh; j++) for (let i2 = 0; i2 < fw; i2++) {
                    const p = (y + j) * w + x + i2;
                    sahip[p] = no;
                    ayna[p] = (hedef[1] + j) * w + hedef[0] + fw - 1 - i2;
                }
            }
        });
        const o = { alanlar, sahip, ayna, eski, alan: (x, y) => x < 0 || y < 0 || x >= w || y >= h ? null : alanlar[sahip[y * w + x]] || null };
        bellek.set(anahtar, o);
        return o;
    }

    /** İnce kollu mu: klasik kolun ince modelde boş kalan sütunu tamamen saydamsa ince. */
    function inceMi(px, w, h) {
        if (h !== w || w < 64 || w % 64) return false;
        const s = w / 64;
        const bos = (x0, y0, ww, hh) => { for (let y = y0 * s; y < (y0 + hh) * s; y++) for (let x = x0 * s; x < (x0 + ww) * s; x++) if (px[(y * w + x) * 4 + 3]) return false; return true; };
        // boş ya da yarım çizim ince sayılmasın: kolun önü baştan sona dolu olmalı
        for (let y = 20 * s; y < 32 * s; y++) for (let x = 44 * s; x < 47 * s; x++) if (!px[(y * w + x) * 4 + 3]) return false;
        return bos(54, 20, 2, 12) && bos(50, 16, 2, 4);
    }
    return { harita, inceMi };
})();
