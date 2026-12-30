// Arayüz yazıları. HTML'de data-i="anahtar" (yazı) ve data-t="anahtar" (ipucu).
const DILLER = {
    tr: {
        newFile: 'Yeni Dosya', openFile: 'Dosya Aç', recent: 'Son açılanlar', drop: 'PNG dosyasını pencereye sürükleyip bırakabilirsin', newTab: 'Yeni dosya', settings: 'Ayarlar',
        palette: 'Hazır Palet', paletteTip: 'Sol tık: seç · Sağ tık: paletten sil', recentColors: 'Son renkler', picker: 'Renk Seçici', opacity: 'Opaklık', addPreset: 'Palete ekle', hex: 'Renk kodu',
        toolSettings: 'Araç Ayarları', size: 'Boyut', shape: 'Şekil', square: 'Kare', circle: 'Yuvarlak', fillType: 'Yayılma', contiguous: 'Bitişik', all: 'Tümü',
        t_brush: 'Fırça', t_eraser: 'Silgi', t_fill: 'Doldurma', t_picker: 'Damlalık', t_select: 'Kutu Seçim', 't_free-select': 'Serbest Seçim', 't_magic-select': 'Renk Seçimi',
        i_brush: 'Shift + tık: son noktadan düz çizgi. Alt + tık: renk al. Ctrl + tekerlek: boyut.', i_fill: 'Aynı renkli alanı boyar.', i_picker: 'Tıkladığın pikselin rengini alır.',
        i_select: 'Sürükle: alan seç.', 'i_free-select': 'Etrafını çiz. Çizgi kapanınca içi de seçilir.', 'i_magic-select': 'Tıkladığın renkteki pikselleri seçer.',
        i_sel: 'Shift: ekle · Alt: çıkar. İçinden tut: taşı, Ctrl ile kopyasını taşı. Köşeden tut: boyutlandır. Ok tuşları: 1 piksel kaydır.',
        selActive: 'Seçim açık: sadece seçili yer boyanır. Bırakmak için Esc.', flipH: 'Yatay çevir', flipV: 'Dikey çevir', rotate: 'Döndür', erase: 'Sil',
        symmetry: 'Simetri: sağa boyayınca sola da boyar', mirror: 'Aynala: skini (seçim varsa seçimi) ters çevir', undo: 'Geri al', redo: 'İleri al', clear: 'Tuvali temizle', save: 'Kaydet', fit: 'Ekrana sığdır',
        d3: '3D görünümü aç / kapat', model: 'Kol tipi: klasik / ince', classic: 'Klasik', slim: 'İnce', paint3d: 'Model üstünde boya', paint: 'Boya', bigger: 'Büyüt', layer: 'Katman', l_both: 'İkisi', l_inner: 'İç', l_outer: 'Dış', anim: 'Hareket', a_none: 'Dur', a_walk: 'Yürü', a_run: 'Koş', full: 'Tam ekran', exitFull: 'Tam ekrandan çık',
        no3d: '3D sadece skin ölçülerinde çalışır (64×64, 64×32, 128×128).', paint3dHint: 'Modele tıkla: boya · Boşluktan ya da sağ tıkla sürükle: döndür',
        newCanvas: 'Yeni Tuval', width: 'Genişlik', height: 'Yükseklik', create: 'Oluştur', cancel: 'Vazgeç', skinSize: 'Skin',
        g_general: 'Genel', g_display: 'Görünüm', g_keys: 'Kısayollar', g_info: 'Bilgi', lang: 'Dil', discord: "Discord'da göster", confirmClear: 'Tuvali temizlerken sor', theme: 'Tema', th_dark: 'Koyu', th_midnight: 'Gece Mavisi', th_slate: 'Kömür Grisi', th_warm: 'Sıcak Koyu',
        grid: 'Izgara', gr_off: 'Kapalı', gr_white: 'Beyaz', gr_black: 'Siyah', gr_gray: 'Gri', gr_grid: 'Mavi', parts: 'Skin bölge çizgileri', partsShort: 'Bölgeler', gridTip: 'Piksel ızgarasını aç / kapat', checker: 'Kareli zemin', checkerTip: 'Boş yerlerdeki kareli zemini aç / kapat', reset: 'Varsayılana dön', close: 'Kapat', keyHint: 'Değiştirmek için tuşa tıkla, yeni tuşa bas. Backspace: kaldır.', keyPress: 'Tuşa bas…',
        about: 'OxeSNetwork için Minecraft skin ve doku düzenleyici.', fixedKeys: 'Sabit tuşlar',
        fixedList: 'Ctrl+Z / Ctrl+Y: geri / ileri al\nCtrl+C / X / V: kopyala / kes / yapıştır\nCtrl+A: hepsini seç · Esc: seçimi bırak · Delete: sil\nCtrl+S: kaydet · Ctrl+Shift+S: farklı kaydet\nCtrl+N / O / W: yeni / aç / kapat\nCtrl+Shift+T: kapanan sekmeyi geri aç\nTekerlek: yakınlaş · Orta tuş veya Boşluk: kaydır',
        hsTitle: 'Renk ve Görünüm', hue: 'Renk', vib: 'Canlılık', dark: 'Karanlık', alpha: 'Saydamlık', hsAll: 'Bütün tuvale uygulanır', hsSel: 'Sadece seçili yere uygulanır', hsReset: 'Sıfırla', apply: 'Uygula',
        k_brush: 'Fırça', k_eraser: 'Silgi', k_fill: 'Doldurma', k_picker: 'Damlalık', k_select: 'Kutu seçim', k_free: 'Serbest seçim', k_magic: 'Renk seçimi', k_symmetry: 'Simetri', k_mirror: 'Aynala', k_adjust: 'Renk ve görünüm', k_grid: 'Izgara', k_parts: 'Bölge çizgileri', k_view3d: '3D görünüm', k_fit: 'Ekrana sığdır', k_settings: 'Ayarlar',
        head: 'Kafa', body: 'Gövde', rightArm: 'Sağ kol', leftArm: 'Sol kol', rightLeg: 'Sağ bacak', leftLeg: 'Sol bacak', outer: 'dış', top: 'üst', bottom: 'alt', right: 'sağ', left: 'sol', front: 'ön', back: 'arka',
        saved: 'Kaydedildi', saveFail: 'Kaydedilemedi', openFail: 'Bu dosya açılamadı', tooBig: 'Resim çok büyük (en fazla 2048×2048)', emptyPixel: 'Burada renk yok, saydam', skinOnly: 'Bu özellik sadece skin ölçülerinde çalışır', symOn: 'Simetri açık', symOff: 'Simetri kapalı', copied: 'Kopyalandı', nothingPaste: 'Yapıştırılacak resim yok', restored: 'Kapanmadan önce kaydetmediğin çizimler geri geldi', fileGone: 'Dosya artık yerinde değil', keyTaken: 'Bu tuş başka bir işte kullanılıyordu, oradan kaldırıldı',
        clearAsk: 'Bütün tuval silinsin mi?', clearYes: 'Temizle', project: 'Proje', updated: 'Yeni sürüm',
        dlgSave: 'Skini Kaydet', dlgUnsaved: 'Kaydedilmemiş Değişiklikler', dlgUnsavedMsg: '"{ad}" dosyasında kaydetmediğin değişiklikler var.\nKapatmadan önce kaydetmek ister misin?', dlgYes: 'Kaydet', dlgNo: 'Kaydetme'
    },
    en: {
        newFile: 'New File', openFile: 'Open File', recent: 'Recent files', drop: 'You can drag and drop a PNG onto the window', newTab: 'New file', settings: 'Settings',
        palette: 'Palette', paletteTip: 'Left click: pick · Right click: remove', recentColors: 'Recent colors', picker: 'Color Picker', opacity: 'Opacity', addPreset: 'Add to palette', hex: 'Color code',
        toolSettings: 'Tool Settings', size: 'Size', shape: 'Shape', square: 'Square', circle: 'Circle', fillType: 'Spread', contiguous: 'Connected', all: 'All',
        t_brush: 'Brush', t_eraser: 'Eraser', t_fill: 'Fill', t_picker: 'Eyedropper', t_select: 'Box Select', 't_free-select': 'Free Select', 't_magic-select': 'Color Select',
        i_brush: 'Shift + click: straight line from the last point. Alt + click: pick color. Ctrl + wheel: size.', i_fill: 'Fills the area of the same color.', i_picker: 'Takes the color of the pixel you click.',
        i_select: 'Drag to select an area.', 'i_free-select': 'Draw around it. When the line closes, the inside is selected too.', 'i_magic-select': 'Selects pixels of the color you click.',
        i_sel: 'Shift: add · Alt: subtract. Drag inside: move, with Ctrl move a copy. Drag a corner: resize. Arrow keys: nudge 1 pixel.',
        selActive: 'Selection is on: only the selected area is painted. Esc to drop it.', flipH: 'Flip horizontally', flipV: 'Flip vertically', rotate: 'Rotate', erase: 'Delete',
        symmetry: 'Symmetry: paints the other side too', mirror: 'Mirror the skin (or the selection)', undo: 'Undo', redo: 'Redo', clear: 'Clear canvas', save: 'Save', fit: 'Fit to screen',
        d3: 'Show / hide 3D view', model: 'Arm type: classic / slim', classic: 'Classic', slim: 'Slim', paint3d: 'Paint on the model', paint: 'Paint', bigger: 'Enlarge', layer: 'Layer', l_both: 'Both', l_inner: 'Inner', l_outer: 'Outer', anim: 'Motion', a_none: 'Still', a_walk: 'Walk', a_run: 'Run', full: 'Full screen', exitFull: 'Exit full screen',
        no3d: '3D works only with skin sizes (64×64, 64×32, 128×128).', paint3dHint: 'Click the model: paint · Drag empty space or right button: rotate',
        newCanvas: 'New Canvas', width: 'Width', height: 'Height', create: 'Create', cancel: 'Cancel', skinSize: 'Skin',
        g_general: 'General', g_display: 'Display', g_keys: 'Shortcuts', g_info: 'Info', lang: 'Language', discord: 'Show on Discord', confirmClear: 'Ask before clearing the canvas', theme: 'Theme', th_dark: 'Dark', th_midnight: 'Midnight', th_slate: 'Slate', th_warm: 'Warm Dark',
        grid: 'Grid', gr_off: 'Off', gr_white: 'White', gr_black: 'Black', gr_gray: 'Gray', gr_grid: 'Blue', parts: 'Skin part outlines', partsShort: 'Parts', gridTip: 'Pixel grid on / off', checker: 'Checkered', checkerTip: 'Checkered background on / off', reset: 'Reset to defaults', close: 'Close', keyHint: 'Click a key to change it, then press the new one. Backspace: remove.', keyPress: 'Press a key…',
        about: 'Minecraft skin and texture editor for OxeSNetwork.', fixedKeys: 'Fixed keys',
        fixedList: 'Ctrl+Z / Ctrl+Y: undo / redo\nCtrl+C / X / V: copy / cut / paste\nCtrl+A: select all · Esc: drop selection · Delete: erase\nCtrl+S: save · Ctrl+Shift+S: save as\nCtrl+N / O / W: new / open / close\nCtrl+Shift+T: reopen closed tab\nWheel: zoom · Middle button or Space: pan',
        hsTitle: 'Color & Appearance', hue: 'Color', vib: 'Vibrance', dark: 'Darkness', alpha: 'Transparency', hsAll: 'Applies to the whole canvas', hsSel: 'Applies to the selection only', hsReset: 'Reset', apply: 'Apply',
        k_brush: 'Brush', k_eraser: 'Eraser', k_fill: 'Fill', k_picker: 'Eyedropper', k_select: 'Box select', k_free: 'Free select', k_magic: 'Color select', k_symmetry: 'Symmetry', k_mirror: 'Mirror', k_adjust: 'Color & appearance', k_grid: 'Grid', k_parts: 'Part outlines', k_view3d: '3D view', k_fit: 'Fit to screen', k_settings: 'Settings',
        head: 'Head', body: 'Body', rightArm: 'Right arm', leftArm: 'Left arm', rightLeg: 'Right leg', leftLeg: 'Left leg', outer: 'outer', top: 'top', bottom: 'bottom', right: 'right', left: 'left', front: 'front', back: 'back',
        saved: 'Saved', saveFail: 'Could not save', openFail: 'Could not open this file', tooBig: 'Image is too big (2048×2048 at most)', emptyPixel: 'No color here, transparent', skinOnly: 'This works only with skin sizes', symOn: 'Symmetry on', symOff: 'Symmetry off', copied: 'Copied', nothingPaste: 'No image to paste', restored: 'Your unsaved drawings were restored', fileGone: 'The file is no longer there', keyTaken: 'That key was used elsewhere and has been removed there',
        clearAsk: 'Clear the whole canvas?', clearYes: 'Clear', project: 'Project', updated: 'New version',
        dlgSave: 'Save Skin', dlgUnsaved: 'Unsaved Changes', dlgUnsavedMsg: '"{ad}" has unsaved changes.\nDo you want to save before closing?', dlgYes: 'Save', dlgNo: "Don't Save"
    }
};
// Güncellemeden sonra bir kez gösterilen notlar
const YENILIKLER = {
    '1.1.0': {
        tr: ['Seçim araçları (M, Q, W) baştan yazıldı', 'Model üstünde 3D boyama', 'Simetri, açılıp kapanan ızgara ve bölge çizgileri', 'Son açılanlar ve kaydedilmeyeni kurtarma'],
        en: ['Selection tools (M, Q, W) rewritten', 'Paint directly on the 3D model', 'Symmetry, grid and part outlines', 'Recent files and unsaved work recovery']
    }
};
