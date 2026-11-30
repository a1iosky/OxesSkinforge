const { ipcRenderer } = require('electron');
const path = require('path');

const canvas = document.getElementById('skinCanvas');
const pixelCursor = document.getElementById('pixel-cursor');
const ctx = canvas.getContext('2d');
const previewCanvas = document.getElementById('previewCanvas');
const previewCtx = previewCanvas.getContext('2d');
const wrapper = document.getElementById('canvas-wrapper');
const editorContainer = document.getElementById('editor-container');
const paletteContainer = document.getElementById('color-palette');
const currentColorDisplay = document.getElementById('currentColorDisplay');

const opacitySlider = document.getElementById('opacity-slider');
let currentOpacity = 1.0;
if(opacitySlider) {
    opacitySlider.style.setProperty('--thumb-size', '16px');
    opacitySlider.addEventListener('input', (e) => {
        currentOpacity = e.target.value / 100;
        updateColorDisplay();
    });
}

const settingsBrushSize = document.getElementById('brush-size-slider');
const settingsEraserSize = document.getElementById('eraser-size-slider');
const valBrushSize = document.getElementById('brush-size-val');
const valEraserSize = document.getElementById('eraser-size-val');

function updateSliderThumb(slider, value) {
    const thumbSize = 12 + (value / 32) * 18;
    slider.style.setProperty('--thumb-size', `${thumbSize}px`);
}

let tabs = [{ id: 'home', name: '<img src="./icons/oxes_logo.png" alt="Ana Menü" style="height: 28px; display: block; image-rendering: pixelated;">', isHome: true }];
let activeTabId = 'home';
let tabCounter = 1;

let isDrawing = false, isPanning = false;
let currentColorHex = '#ff0000'; 
let currentTool = 'brush'; 
let brushSettings = { size: 1, shape: 'square' };
let eraserSettings = { size: 1, shape: 'square' };
let fillSettings = { type: 'contiguous' };
let isSlimModel = false; 

let zoomLevel = 16, panX = 0, panY = 0;
let history = [], historyStep = -1;
let startPanX = 0, startPanY = 0, initialPanX = 0, initialPanY = 0;
let lastX = null, lastY = null;


ctx.imageSmoothingEnabled = false; previewCtx.imageSmoothingEnabled = false;

const colorArea = document.getElementById('colorArea');
const colorStrip = document.getElementById('colorStrip');
const areaCtx = colorArea.getContext('2d', { willReadFrequently: true });
const stripCtx = colorStrip.getContext('2d', { willReadFrequently: true });

let currentHue = 0; 
let pickerX = colorArea.width; 
let pickerY = 0; 

function drawColorStrip() {
    const gradient = stripCtx.createLinearGradient(0, 0, colorStrip.width, 0);
    gradient.addColorStop(0, 'rgba(255, 0, 0, 1)');
    gradient.addColorStop(0.17, 'rgba(255, 255, 0, 1)');
    gradient.addColorStop(0.34, 'rgba(0, 255, 0, 1)');
    gradient.addColorStop(0.51, 'rgba(0, 255, 255, 1)');
    gradient.addColorStop(0.68, 'rgba(0, 0, 255, 1)');
    gradient.addColorStop(0.85, 'rgba(255, 0, 255, 1)');
    gradient.addColorStop(1, 'rgba(255, 0, 0, 1)');
    stripCtx.fillStyle = gradient;
    stripCtx.fillRect(0, 0, colorStrip.width, colorStrip.height);
}

function drawColorArea() {
    areaCtx.fillStyle = `hsl(${currentHue}, 100%, 50%)`;
    areaCtx.fillRect(0, 0, colorArea.width, colorArea.height);

    const whiteGrad = areaCtx.createLinearGradient(0, 0, colorArea.width, 0);
    whiteGrad.addColorStop(0, 'rgba(255,255,255,1)');
    whiteGrad.addColorStop(1, 'rgba(255,255,255,0)');
    areaCtx.fillStyle = whiteGrad;
    areaCtx.fillRect(0, 0, colorArea.width, colorArea.height);

    const blackGrad = areaCtx.createLinearGradient(0, 0, 0, colorArea.height);
    blackGrad.addColorStop(0, 'rgba(0,0,0,0)');
    blackGrad.addColorStop(1, 'rgba(0,0,0,1)');
    areaCtx.fillStyle = blackGrad;
    areaCtx.fillRect(0, 0, colorArea.width, colorArea.height);
    
    areaCtx.beginPath(); areaCtx.arc(pickerX, pickerY, 4, 0, Math.PI * 2); areaCtx.strokeStyle = 'white'; areaCtx.lineWidth = 2; areaCtx.stroke();
    areaCtx.beginPath(); areaCtx.arc(pickerX, pickerY, 3, 0, Math.PI * 2); areaCtx.strokeStyle = 'black'; areaCtx.lineWidth = 1; areaCtx.stroke();
}

function updateColorFromXY() {
    let px = Math.max(0, Math.min(pickerX, colorArea.width - 1));
    let py = Math.max(0, Math.min(pickerY, colorArea.height - 1));
    const imageData = areaCtx.getImageData(px, py, 1, 1).data;
    const hex = "#" + (1 << 24 | imageData[0] << 16 | imageData[1] << 8 | imageData[2]).toString(16).slice(1);
    setColor(hex);
}

let isDraggingArea = false, isDraggingStrip = false;
colorStrip.addEventListener('mousedown', (e) => { isDraggingStrip = true; handleStrip(e); });
colorArea.addEventListener('mousedown', (e) => { isDraggingArea = true; handleArea(e); });
window.addEventListener('mouseup', () => { isDraggingStrip = false; isDraggingArea = false; });
window.addEventListener('mousemove', (e) => { if (isDraggingStrip) handleStrip(e); if (isDraggingArea) handleArea(e); });

function handleStrip(e) {
    const rect = colorStrip.getBoundingClientRect();
    let x = Math.max(0, Math.min(e.clientX - rect.left, colorStrip.width));
    currentHue = (x / colorStrip.width) * 360;
    drawColorArea(); updateColorFromXY();
}
function handleArea(e) {
    const rect = colorArea.getBoundingClientRect();
    pickerX = Math.max(0, Math.min(e.clientX - rect.left, colorArea.width));
    pickerY = Math.max(0, Math.min(e.clientY - rect.top, colorArea.height));
    drawColorArea(); updateColorFromXY();
}

drawColorStrip(); drawColorArea();

function createNewTab(w = 64, h = 64, name = null, initialImage = null, filePath = null) {
    const id = Date.now();
    const fitZoom = Math.min((window.innerWidth - 650) / w, (window.innerHeight - 200) / h); 
    const newTab = { id: id, name: name || `Proje ${tabCounter++}`, width: w, height: h, zoomLevel: fitZoom < 1 ? fitZoom * 0.9 : (w > 64 ? 8 : 16), panX: 0, panY: 0, history: [], historyStep: -1, canvasData: null, isHome: false, filePath: filePath, isSaved: true };
    const tempC = document.createElement('canvas'); tempC.width = w; tempC.height = h;
    const tempCtx = tempC.getContext('2d'); if (initialImage) { tempCtx.drawImage(initialImage, 0, 0); }
    newTab.canvasData = tempC.toDataURL(); newTab.history.push(newTab.canvasData); newTab.historyStep = 0;
    tabs.push(newTab); switchTab(id);
}

function switchTab(id) {
    const currentTab = tabs.find(t => t.id === activeTabId);
    if (activeTabId && activeTabId !== 'home') {
        if (currentTab) { currentTab.canvasData = canvas.toDataURL(); currentTab.zoomLevel = zoomLevel; currentTab.panX = panX; currentTab.panY = panY; currentTab.history = [...history]; currentTab.historyStep = historyStep; }
    }
    activeTabId = id; const tab = tabs.find(t => t.id === id); if(!tab) return;
    
    const leftSide = document.getElementById('left-sidebar');
    const rightSide = document.getElementById('right-sidebar');
    const bottomTool = document.getElementById('bottom-toolbar');
    
    if (tab.isHome) {
        document.getElementById('home-screen').classList.remove('hidden');
        document.getElementById('canvas-wrapper').style.display = 'none';
        leftSide.style.display = 'none';
        rightSide.style.display = 'none';
        bottomTool.style.display = 'none';
    } else {
        document.getElementById('home-screen').classList.add('hidden');
        document.getElementById('canvas-wrapper').style.display = 'block';
        leftSide.style.display = 'flex';
        rightSide.style.display = 'flex';
        bottomTool.style.display = 'flex';
        
        canvas.width = tab.width; canvas.height = tab.height; previewCanvas.width = tab.width; previewCanvas.height = tab.height;
        zoomLevel = tab.zoomLevel; panX = tab.panX; panY = tab.panY; history = [...tab.history]; historyStep = tab.historyStep;
        const img = new Image(); img.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); applyZoom(); update3DModel(); }; img.src = tab.canvasData;
    }
    renderTabs();
}

async function closeTab(id, e) {
    if(e) e.stopPropagation(); if (id === 'home') return; 
    const tab = tabs.find(t => t.id === id); if (!tab) return;
    if (!tab.isSaved) {
        if (activeTabId !== id) switchTab(id); 
        const response = await ipcRenderer.invoke('show-unsaved-warning', tab.name);
        if (response === 2) return; 
        if (response === 0) { const saved = await saveActiveTab(); if (!saved) return; }
    }
    const idx = tabs.findIndex(t => t.id === id); tabs.splice(idx, 1);
    if (activeTabId === id) { const nextId = tabs[Math.max(0, idx - 1)].id; activeTabId = null; switchTab(nextId); } else { renderTabs(); }
}

function renderTabs() {
    const list = document.getElementById('tabs-list'); list.innerHTML = '';
    tabs.forEach(tab => {
        const div = document.createElement('div');
        div.className = tab.isHome ? `home-tab-btn ${tab.id === activeTabId ? 'active' : ''}` : `tab ${tab.id === activeTabId ? 'active' : ''}`;
        div.onclick = () => switchTab(tab.id);
        
        const span = document.createElement('span'); 
        
        if(tab.isHome) {
            span.innerHTML = tab.name; 
        } else {
            span.className = 'tab-name';
            span.innerText = tab.isSaved ? tab.name : tab.name + ' *';
        }
        div.appendChild(span);
        
        if(!tab.isHome) { const closeBtn = document.createElement('span'); closeBtn.className = 'close-tab'; closeBtn.innerText = '×'; closeBtn.onclick = (e) => closeTab(tab.id, e); div.appendChild(closeBtn); }
        list.appendChild(div);
    });
}

ipcRenderer.on('request-app-close', async () => {
    for (let i = 0; i < tabs.length; i++) {
        const tab = tabs[i];
        if (!tab.isHome && !tab.isSaved) {
            switchTab(tab.id);
            const response = await ipcRenderer.invoke('show-unsaved-warning', tab.name);
            if (response === 2) return; 
            if (response === 0) { const saved = await saveActiveTab(); if (!saved) return; }
        }
    }
    ipcRenderer.send('confirm-app-close');
});

async function saveActiveTab() {
    if (activeTabId === 'home') return false; const tab = tabs.find(t => t.id === activeTabId); if (!tab) return false;
    let targetPath = tab.filePath;
    if (!targetPath) { targetPath = await ipcRenderer.invoke('save-file-dialog', tab.name); if (!targetPath) return false; }
    const success = await ipcRenderer.invoke('save-file-data', targetPath, canvas.toDataURL());
    if (success) { tab.filePath = targetPath; tab.name = path.basename(targetPath); tab.isSaved = true; renderTabs(); return true; }
    return false;
}

document.getElementById('btn-add-tab').addEventListener('click', () => { document.getElementById('new-canvas-modal').classList.remove('hidden'); });
document.getElementById('create-canvas-btn').addEventListener('click', () => {
    const w = parseInt(document.getElementById('canvas-width-input').value) || 64; const h = parseInt(document.getElementById('canvas-height-input').value) || 64;
    createNewTab(w, h); document.getElementById('new-canvas-modal').classList.add('hidden');
});

document.getElementById('btn-home-new').addEventListener('click', () => { document.getElementById('new-canvas-modal').classList.remove('hidden'); });
document.getElementById('btn-home-open').addEventListener('click', () => { document.getElementById('home-file-input').click(); });
document.getElementById('home-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = (event) => { const img = new Image(); img.onload = () => { createNewTab(img.width, img.height, file.name, img, file.path); e.target.value = ''; }; img.src = event.target.result; };
    reader.readAsDataURL(file);
});

function updateSettingsMenu() {
    document.querySelectorAll('.tool-settings').forEach(el => el.classList.remove('active-settings'));
    const activePanel = document.getElementById(`settings-${currentTool}`); if (activePanel) activePanel.classList.add('active-settings');
}

if(settingsBrushSize) {
    settingsBrushSize.addEventListener('input', (e) => { 
        brushSettings.size = parseInt(e.target.value); 
        valBrushSize.innerText = brushSettings.size + 'px'; 
        updateSliderThumb(e.target, brushSettings.size);
    });
    updateSliderThumb(settingsBrushSize, brushSettings.size); 
}
if(settingsEraserSize) {
    settingsEraserSize.addEventListener('input', (e) => { 
        eraserSettings.size = parseInt(e.target.value); 
        valEraserSize.innerText = eraserSettings.size + 'px'; 
        updateSliderThumb(e.target, eraserSettings.size); 
    });
    updateSliderThumb(settingsEraserSize, eraserSettings.size); 
}

document.querySelectorAll('.shape-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        const targetBtn = e.target.closest('.shape-btn');
        const tool = targetBtn.dataset.tool; const shape = targetBtn.dataset.shape;
        document.querySelectorAll(`.shape-btn[data-tool="${tool}"]`).forEach(b => b.classList.remove('active')); targetBtn.classList.add('active');
        if(tool === 'brush') brushSettings.shape = shape; if(tool === 'eraser') eraserSettings.shape = shape;
    });
});
document.querySelectorAll('.fill-btn').forEach(btn => { btn.addEventListener('click', (e) => { document.querySelectorAll('.fill-btn').forEach(b => b.classList.remove('active')); e.target.classList.add('active'); fillSettings.type = e.target.dataset.fill; }); });

function saveState() { 
    if(activeTabId === 'home') return;
    historyStep++; history.length = historyStep; history.push(canvas.toDataURL()); 
    if(activeTabId) { const t = tabs.find(x => x.id === activeTabId); if(t) { t.history = [...history]; t.historyStep = historyStep; t.canvasData = canvas.toDataURL(); t.isSaved = false; renderTabs(); } }
    update3DModel(); 
}
function undo() { if (historyStep > 0) { historyStep--; loadState(history[historyStep]); } }
function redo() { if (historyStep < history.length - 1) { historyStep++; loadState(history[historyStep]); } }
function loadState(dataURL) { const img = new Image(); img.onload = () => { ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0); update3DModel(); }; img.src = dataURL; }

if(document.getElementById('btn-import-image')) document.getElementById('btn-import-image').addEventListener('click', () => document.getElementById('file-import-input').click());
if(document.getElementById('file-import-input')) document.getElementById('file-import-input').addEventListener('change', (e) => {
    const file = e.target.files[0]; if (!file) return; const reader = new FileReader();
    reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
            document.getElementById('file-import-input').value = ''; 
        }; img.src = event.target.result;
    }; reader.readAsDataURL(file);
});

window.addEventListener('paste', (e) => {
    if (activeTabId === 'home') return; const items = (e.clipboardData || e.originalEvent.clipboardData).items;
    for (let index in items) {
        const item = items[index];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
            const blob = item.getAsFile(); const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                }; img.src = event.target.result;
            }; reader.readAsDataURL(blob);
        }
    }
});

function runMirrorAction() {
        if (canvas.width !== 64 || canvas.height !== 64) { alert("Sadece 64x64 Minecraft skinleri tam aynalanabilir!"); return; }
        const tempC = document.createElement('canvas'); tempC.width = 64; tempC.height = 64; 
        const tempX = tempC.getContext('2d'); tempX.imageSmoothingEnabled = false;
        
        function flip(srcX, srcY, fw, fh, dstX, dstY) { tempX.save(); tempX.translate(dstX + fw, dstY); tempX.scale(-1, 1); tempX.drawImage(canvas, srcX, srcY, fw, fh, 0, 0, fw, fh); tempX.restore(); }
        function flipBox(sx, sy, w, h, d, dx, dy) {
            flip(sx + d, sy, w, d, dx + d, dy); flip(sx + d + w, sy, w, d, dx + d + w, dy);
            flip(sx + d, sy + d, w, h, dx + d, dy + d); flip(sx + d + w + d, sy + d, w, h, dx + d + w + d, dy + d);
            flip(sx + d + w, sy + d, d, h, dx, dy + d); flip(sx, sy + d, d, h, dx + d + w, dy + d);
        }
        function flipSlimArm(sx, sy, dx, dy) {
            flip(sx + 4, sy, 3, 4, dx + 4, dy); flip(sx + 7, sy, 3, 4, dx + 7, dy); 
            flip(sx + 4, sy + 4, 3, 12, dx + 4, dy + 4); flip(sx + 11, sy + 4, 3, 12, dx + 11, dy + 4); 
            flip(sx + 7, sy + 4, 4, 12, dx, dy + 4); flip(sx, sy + 4, 4, 12, dx + 7, dy + 4); 
        }

        flipBox(0, 0, 8, 8, 8, 0, 0); flipBox(32, 0, 8, 8, 8, 32, 0);
        flipBox(16, 16, 8, 12, 4, 16, 16); flipBox(16, 32, 8, 12, 4, 16, 32);
        flipBox(0, 16, 4, 12, 4, 16, 48); flipBox(16, 48, 4, 12, 4, 0, 16);
        flipBox(0, 32, 4, 12, 4, 0, 48); flipBox(0, 48, 4, 12, 4, 0, 32);
        
        if (isSlimModel) {
            flipSlimArm(40, 16, 32, 48); flipSlimArm(32, 48, 40, 16); 
            flipSlimArm(40, 32, 48, 48); flipSlimArm(48, 48, 40, 32); 
        } else {
            flipBox(40, 16, 4, 12, 4, 32, 48); flipBox(32, 48, 4, 12, 4, 40, 16);
            flipBox(40, 32, 4, 12, 4, 48, 48); flipBox(48, 48, 4, 12, 4, 40, 32);
        }
        
        ctx.clearRect(0, 0, 64, 64); ctx.drawImage(tempC, 0, 0);
        saveState(); updatePreview({ clientX: undefined });
    }
if(document.getElementById('tool-mirror')) document.getElementById('tool-mirror').addEventListener('click', runMirrorAction);


const toolBtns = {
    brush: document.getElementById('tool-brush'),
    eraser: document.getElementById('tool-eraser'),
    fill: document.getElementById('tool-fill'),
    picker: document.getElementById('tool-picker'),
    select: document.getElementById('tool-select')
};

function setTool(toolName) {
    currentTool = toolName;
    Object.values(toolBtns).forEach(btn => btn.classList.remove('active'));
    if(toolBtns[toolName]) toolBtns[toolName].classList.add('active'); 
    wrapper.className = `tool-${toolName}`; updateSettingsMenu(); 
}
Object.keys(toolBtns).forEach(key => { if(document.getElementById(`tool-${key}`)) document.getElementById(`tool-${key}`).addEventListener('click', () => setTool(key)); });

window.addEventListener('keydown', (e) => {
    if(activeTabId === 'home') return;
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveActiveTab(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'v') { 
    }
    else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); redo(); }
    else if (e.key === 'Escape' && isFullscreen3D) { toggleFullscreen3D(true); }
    else if (e.key.toLowerCase() === 'b') setTool('brush');
    else if (e.key.toLowerCase() === 'e') setTool('eraser');
    else if (e.key.toLowerCase() === 'g') setTool('fill');
    else if (e.key.toLowerCase() === 'v') setTool('picker');
    else if (e.key.toLowerCase() === 'm') setTool('select');
    else if (e.key.toLowerCase() === 'm') setTool('select');
});

const defaultColors = ['#000000', '#1a1c2c', '#5d275d', '#b13e53', '#ef7d57', '#ffcd75', '#a7f070', '#38b764', '#257179', '#29366f', '#3b5dc9', '#41a6f6', '#73eff7', '#f4f4f4', '#94b0c2', '#566c86'];
function updateColorDisplay() {
    if (currentColorHex === 'transparent') { currentColorDisplay.classList.add('transparent-bg'); currentColorDisplay.style.backgroundColor = 'transparent'; } 
    else { 
        currentColorDisplay.classList.remove('transparent-bg'); 
        let a = Math.round(currentOpacity * 255).toString(16).padStart(2, '0');
        currentColorDisplay.style.backgroundColor = currentOpacity < 1 ? currentColorHex + a : currentColorHex; 
    }
}
function setColor(hex) { currentColorHex = hex; updateColorDisplay(); }
function createColorSwatch(color) { const swatch = document.createElement('div'); swatch.className = 'color-swatch'; swatch.style.backgroundColor = color; swatch.addEventListener('click', () => setColor(color)); return swatch; }
defaultColors.forEach(color => paletteContainer.appendChild(createColorSwatch(color)));
if(document.getElementById('addPresetBtn')) document.getElementById('addPresetBtn').addEventListener('click', () => paletteContainer.appendChild(createColorSwatch(currentColorHex)));

function applyZoom() {
    if(activeTabId === 'home') return;
    if (typeof panX !== 'number') window.panX = 0;
    if (typeof panY !== 'number') window.panY = 0;
    wrapper.style.transformOrigin = '0 0';
    wrapper.style.width = `${canvas.width * zoomLevel}px`;
    wrapper.style.height = `${canvas.height * zoomLevel}px`;
    wrapper.style.transform = `translate(${panX}px, ${panY}px)`;
    let bgSize = Math.max(Math.round(zoomLevel * 8), 4);
    canvas.style.backgroundSize = `${bgSize}px ${bgSize}px`;
    if (typeof SelectionManager !== 'undefined' && SelectionManager.renderBox) {
        SelectionManager.renderBox();
    }
}

editorContainer.addEventListener('wheel', (e) => {
    if (activeTabId === 'home') return;
    e.preventDefault();
    if (e.ctrlKey) {
        if (currentTool === 'brush') {
            if (e.deltaY < 0) brushSettings.size = Math.min(32, brushSettings.size + 1);
            else brushSettings.size = Math.max(1, brushSettings.size - 1);
            settingsBrushSize.value = brushSettings.size;
            valBrushSize.innerText = brushSettings.size + 'px';
            updateSliderThumb(settingsBrushSize, brushSettings.size);
        } else if (currentTool === 'eraser') {
            if (e.deltaY < 0) eraserSettings.size = Math.min(32, eraserSettings.size + 1);
            else eraserSettings.size = Math.max(1, eraserSettings.size - 1);
            settingsEraserSize.value = eraserSettings.size;
            valEraserSize.innerText = eraserSettings.size + 'px';
            updateSliderThumb(settingsEraserSize, eraserSettings.size);
        }
        updatePreview(e);
        return;
    }

    const oldZoom = zoomLevel;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const nextZoom = Math.max(0.25, Math.min(64, oldZoom * factor));
    if (nextZoom === oldZoom) return;

    const beforeRect = wrapper.getBoundingClientRect();
    const px = (e.clientX - beforeRect.left) / oldZoom;
    const py = (e.clientY - beforeRect.top) / oldZoom;

    zoomLevel = nextZoom;
    applyZoom();

    const afterRect = wrapper.getBoundingClientRect();
    const currentScreenX = afterRect.left + px * nextZoom;
    const currentScreenY = afterRect.top + py * nextZoom;

    panX = (typeof panX === 'number' ? panX : 0) + (e.clientX - currentScreenX);
    panY = (typeof panY === 'number' ? panY : 0) + (e.clientY - currentScreenY);
    applyZoom();

    if (typeof updatePreview === 'function') updatePreview(e);
}, { passive: false });

editorContainer.addEventListener('mousedown', (e) => {
    if(activeTabId === 'home') return;
    if (e.button === 1) { e.preventDefault(); isPanning = true; startPanX = e.clientX; startPanY = e.clientY; initialPanX = panX; initialPanY = panY; editorContainer.style.cursor = 'grabbing'; }
});

window.addEventListener('mousemove', (e) => {
    if(activeTabId === 'home') return;
    if (isPanning) { panX = Math.round(initialPanX + (e.clientX - startPanX)); panY = Math.round(initialPanY + (e.clientY - startPanY)); applyZoom(); return; }
    const coords = getPixelCoords(e);
    updatePreview(e);
    if (isDrawing && (currentTool === 'brush' || currentTool === 'eraser')) { drawLine(lastX, lastY, coords.x, coords.y); lastX = coords.x; lastY = coords.y; }
});

// HATA DÜZELTİLDİ: SEÇİM KUTUSUNUN RASTGELE YER SEÇME BUG'I GİDERİLDİ
window.addEventListener('mouseup', (e) => {
    if(activeTabId === 'home') return;
    if (e.button === 1) { isPanning = false; editorContainer.style.cursor = 'default'; return; }
    if (e.button !== 0) return;
    if (isDrawing) { isDrawing = false; saveState(); }
});

function getPixelCoords(e) { 
    const rect = canvas.getBoundingClientRect(); 
    let x = Math.floor((e.clientX - rect.left) / zoomLevel); 
    let y = Math.floor((e.clientY - rect.top) / zoomLevel); 
    // Sınırların dışına çıkmayı engeller!
    x = Math.max(0, Math.min(x, canvas.width - 1));
    y = Math.max(0, Math.min(y, canvas.height - 1));
    return { x, y }; 
}

function drawLine(x0, y0, x1, y1) { let dx = Math.abs(x1 - x0); let dy = Math.abs(y1 - y0); let sx = (x0 < x1) ? 1 : -1; let sy = (y0 < y1) ? 1 : -1; let err = dx - dy; while (true) { useTool(x0, y0); if (x0 === x1 && y0 === y1) break; let e2 = 2 * err; if (e2 > -dy) { err -= dy; x0 += sx; } if (e2 < dx) { err += dx; y0 += sy; } } }
function applyBrushShape(targetCtx, cx, cy, isPreview) {
    const isEraser = (currentTool === 'eraser') || (currentColorHex === 'transparent');
    const size = currentTool === 'eraser' ? eraserSettings.size : brushSettings.size;
    const shape = currentTool === 'eraser' ? eraserSettings.shape : brushSettings.shape;
    const offset = Math.floor(size / 2);
    
    targetCtx.globalAlpha = isEraser ? 1.0 : (isPreview ? currentOpacity * 0.5 : currentOpacity);
    targetCtx.fillStyle = isEraser ? 'rgba(255, 255, 255, 0.5)' : currentColorHex; 
    
    for (let x = 0; x < size; x++) {
        for (let y = 0; y < size; y++) {
            let draw = false;
            if (shape === 'square') { draw = true; } else if (shape === 'circle') { let dx = x - offset; let dy = y - offset; if (size % 2 === 0) { dx += 0.5; dy += 0.5; } if ((dx * dx + dy * dy) <= ((size/2) * (size/2))) draw = true; }
            if (draw) { const px = cx - offset + x; const py = cy - offset + y; if (!isPreview && isEraser) targetCtx.clearRect(px, py, 1, 1); else targetCtx.fillRect(px, py, 1, 1); }
        }
    }
    targetCtx.globalAlpha = 1.0; 
}
function hexToRgba(hex) { if (hex === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }; let bigint = parseInt(hex.substring(1), 16); return { r: (bigint >> 16) & 255, g: (bigint >> 8) & 255, b: bigint & 255, a: Math.round(currentOpacity * 255) }; }
function floodFill(startX, startY, hexColor, fillType) {
    const cw = canvas.width; const ch = canvas.height;
    const imgData = ctx.getImageData(0, 0, cw, ch); const data = imgData.data; const target = hexToRgba(hexColor);
    const startPos = (startY * cw + startX) * 4;
    const startR = data[startPos], startG = data[startPos + 1], startB = data[startPos + 2], startA = data[startPos + 3];
    if (startR === target.r && startG === target.g && startB === target.b && startA === target.a) return;
    if (fillType === 'global') { for (let i = 0; i < data.length; i += 4) { if (data[i] === startR && data[i+1] === startG && data[i+2] === startB && data[i+3] === startA) { data[i] = target.r; data[i+1] = target.g; data[i+2] = target.b; data[i+3] = target.a; } } } else {
        const stack = [[startX, startY]];
        while (stack.length) { const [x, y] = stack.pop(); if (x < 0 || x >= cw || y < 0 || y >= ch) continue; const pos = (y * cw + x) * 4; if (data[pos] === startR && data[pos + 1] === startG && data[pos + 2] === startB && data[pos + 3] === startA) { data[pos] = target.r; data[pos + 1] = target.g; data[pos + 2] = target.b; data[pos + 3] = target.a; stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); } }
    }
    ctx.putImageData(imgData, 0, 0);
}
function pickColor(x, y) { const pixel = ctx.getImageData(x, y, 1, 1).data; if (pixel[3] === 0) { setColor('transparent'); setTool('brush'); return; } const hex = "#" + ("000000" + ((1 << 24) + (pixel[0] << 16) + (pixel[1] << 8) + pixel[2]).toString(16)).slice(-6); setColor(hex); setTool('brush'); }
function useTool(x, y) { if (currentTool === 'brush' || currentTool === 'eraser') applyBrushShape(ctx, x, y, false); }
function updatePreview(e) {
    if(!e || e.clientX === undefined) return; const { x, y } = getPixelCoords(e); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    if (currentTool === 'brush' || currentTool === 'eraser') { applyBrushShape(previewCtx, x, y, true); }
}
wrapper.addEventListener('mousedown', (e) => {
    if(activeTabId === 'home') return;
    if (e.button !== 0) return; const { x, y } = getPixelCoords(e);
    if (currentTool === 'picker') { pickColor(x, y); return; } else if (currentTool === 'fill') { floodFill(x, y, currentColorHex, fillSettings.type); saveState(); return; } 
    isDrawing = true; lastX = x; lastY = y; useTool(x, y);
});

setTool('brush');

// --- 3D MİNECRAFT MODELİ ---
const btnToggle3d = document.getElementById('btn-toggle-3d');
const btnFullscreen3d = document.getElementById('btn-fullscreen-3d');
const model3dContainer = document.getElementById('model-3d-container');
const btnToggleAnimation = document.getElementById('btn-toggle-animation'); 
const btnToggleModel = document.getElementById('btn-toggle-model');
const btnCloseFullscreen3d = document.getElementById('btn-close-fullscreen-3d'); 

let skinViewer = null, isAnimating = false; 

function update3DModel() { if (skinViewer && !model3dContainer.classList.contains('invisible')) { skinViewer.loadSkin(canvas.toDataURL()); } }

if (btnToggle3d) {
    btnToggle3d.addEventListener('click', () => {
        model3dContainer.classList.toggle('invisible');
        if (!model3dContainer.classList.contains('invisible')) {
            if (!skinViewer) {
                skinViewer = new skinview3d.SkinViewer({ canvas: document.createElement("canvas"), width: 280, height: 380, skin: canvas.toDataURL(), enableControls: true });
                model3dContainer.appendChild(skinViewer.canvas);
                const control = skinview3d.createOrbitControls(skinViewer); control.enableRotate = true; control.enableZoom = true; control.enablePan = false;
                skinViewer.animation = null; 
            } else { update3DModel(); }
        }
    });
}

if (btnToggleModel) {
    btnToggleModel.addEventListener('click', (e) => {
        isSlimModel = !isSlimModel;
        if (skinViewer) {
            skinViewer.loadSkin(canvas.toDataURL(), { model: isSlimModel ? 'slim' : 'classic' });
        }
    });
}

let isFullscreen3D = false;
function toggleFullscreen3D(forceClose = false) {
    if (!skinViewer) return; 
    const isFull = model3dContainer.classList.contains('fullscreen');
    if (isFull || forceClose) { 
        model3dContainer.classList.remove('fullscreen'); 
        btnFullscreen3d.classList.remove('active'); 
        skinViewer.width = 280; 
        skinViewer.height = 380; 
        isFullscreen3D = false;
    } 
    else { 
        model3dContainer.classList.remove('invisible');
        model3dContainer.classList.add('fullscreen'); 
        btnFullscreen3d.classList.add('active'); 
        skinViewer.width = window.innerWidth; 
        skinViewer.height = window.innerHeight; 
        isFullscreen3D = true;
    }
}

if (btnFullscreen3d) {
    btnFullscreen3d.addEventListener('click', () => {
        if (model3dContainer.classList.contains('invisible')) {
            model3dContainer.classList.remove('invisible');
            if (!skinViewer) {
                skinViewer = new skinview3d.SkinViewer({ canvas: document.createElement("canvas"), width: 280, height: 380, skin: canvas.toDataURL(), enableControls: true });
                model3dContainer.appendChild(skinViewer.canvas);
                const control = skinview3d.createOrbitControls(skinViewer); 
                control.enableRotate = true; control.enableZoom = true; control.enablePan = false;
            }
        }
        toggleFullscreen3D();
    });
}

if (btnToggleAnimation) {
    btnToggleAnimation.addEventListener('click', () => {
        if (!skinViewer) return;
        isAnimating = !isAnimating; 
        const animIcon = document.getElementById('anim-icon'); 
        if (isAnimating) { 
            skinViewer.animation = new skinview3d.WalkingAnimation(); 
            animIcon.src = 'icons/pause.png'; 
        } 
        else { 
            skinViewer.animation = null; 
            animIcon.src = 'icons/play.png'; 
        }
    });
}

if (btnCloseFullscreen3d) {
    btnCloseFullscreen3d.addEventListener('click', () => {
        if (isFullscreen3D) {
            toggleFullscreen3D(true);
        }
    });
}

window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && isFullscreen3D) { toggleFullscreen3D(true); } });
window.addEventListener('resize', () => { if (skinViewer && model3dContainer.classList.contains('fullscreen')) { skinViewer.width = window.innerWidth; skinViewer.height = window.innerHeight; } });

// --- SİSTEMİ BAŞLAT ---
switchTab('home');
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const m = document.getElementById('new-canvas-modal'); if (m && !m.classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); m.classList.add('hidden'); } } }, true);



/* === V-SPLITTER HANDLER === */
(function initSidebarSplitters() {
    function bind() {
        document.querySelectorAll('.sidebar-v-splitter').forEach(splitter => {
            if (splitter.dataset.vSplitterBound === '1') return;
            splitter.dataset.vSplitterBound = '1';

            splitter.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return;
                const sidebar = splitter.closest('.sidebar') || splitter.parentElement;
                if (!sidebar) return;
                const topEl = sidebar.querySelector('.sidebar-top');
                if (!topEl) return;

                e.preventDefault();
                const startY = e.clientY;
                const startHeight = topEl.getBoundingClientRect().height;
                splitter.classList.add('dragging');
                document.body.style.cursor = 'row-resize';

                function onMove(ev) {
                    const maxH = Math.max(120, sidebar.getBoundingClientRect().height - 110);
                    const nextH = Math.max(70, Math.min(maxH, startHeight + (ev.clientY - startY)));
                    topEl.style.setProperty('flex', `0 0 ${Math.round(nextH)}px`, 'important');
                    topEl.style.setProperty('height', `${Math.round(nextH)}px`, 'important');
                }

                function onUp() {
                    splitter.classList.remove('dragging');
                    document.body.style.cursor = '';
                    window.removeEventListener('mousemove', onMove);
                    window.removeEventListener('mouseup', onUp);
                }

                window.addEventListener('mousemove', onMove);
                window.addEventListener('mouseup', onUp);
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bind);
    } else {
        bind();
    }
    setTimeout(bind, 100);
})();








/* === WORKING SIDEBAR RESIZE JS === */
(function () {
function initSplitters() {
    document.querySelectorAll('.sidebar-v-splitter').forEach((splitter) => {
        if (splitter.dataset.cleanSplitter === '1') return;
        splitter.dataset.cleanSplitter = '1';

        splitter.addEventListener('pointerdown', (e) => {
            if (e.button !== 0) return;
            const container = splitter.parentElement;
            if (!container) return;
            const topPanel = container.querySelector('.sidebar-top');
            if (!topPanel) return;

            e.preventDefault();
            e.stopPropagation();

            const originY = e.clientY;
            const originHeight = topPanel.getBoundingClientRect().height;
            const minHeight = 80;
            const maxHeight = Math.max(minHeight + 40, container.getBoundingClientRect().height - 120);

            topPanel.style.setProperty('box-sizing', 'border-box', 'important');
            topPanel.style.setProperty('flex', 'none', 'important');
            topPanel.style.setProperty('max-height', 'none', 'important');
            topPanel.style.setProperty('height', `${Math.round(originHeight)}px`, 'important');

            splitter.classList.add('dragging');
            document.body.style.cursor = 'row-resize';

            const onPointerMove = (ev) => {
                const diffY = ev.clientY - originY;
                const targetHeight = Math.max(minHeight, Math.min(maxHeight, Math.round(originHeight + diffY)));
                topPanel.style.setProperty('height', `${targetHeight}px`, 'important');
            };

            const onPointerUp = () => {
                splitter.classList.remove('dragging');
                document.body.style.cursor = '';
                window.removeEventListener('pointermove', onPointerMove);
                window.removeEventListener('pointerup', onPointerUp);
                window.removeEventListener('pointercancel', onPointerUp);
            };

            window.addEventListener('pointermove', onPointerMove);
            window.addEventListener('pointerup', onPointerUp);
            window.addEventListener('pointercancel', onPointerUp);
        });
    });
}

initSplitters();
document.addEventListener('DOMContentLoaded', initSplitters);
window.addEventListener('load', initSplitters);
})();
// === 7-ITEM UX & UI POLISH HOOKS ===
const closedTabsStack = [];

// 2) Kapatilan sekmeyi kaydetme ve Ctrl+Shift+T ile geri getirme
if (typeof closeTab === 'function' && !closeTab._wrappedForHistory) {
    const _origCloseTab = closeTab;
    closeTab = async function(id, e) {
        const target = tabs.find(t => t.id === id);
        let snapshot = null;
        if (target && !target.isHome) {
            if (activeTabId === id && typeof canvas !== 'undefined') {
                target.canvasData = canvas.toDataURL();
                target.zoomLevel = zoomLevel;
                target.panX = panX;
                target.panY = panY;
                target.history = [...history];
                target.historyStep = historyStep;
            }
            snapshot = {
                name: target.name,
                width: target.width,
                height: target.height,
                zoomLevel: target.zoomLevel,
                panX: target.panX,
                panY: target.panY,
                history: [...(target.history || [])],
                historyStep: target.historyStep,
                canvasData: target.canvasData,
                filePath: target.filePath,
                isSaved: target.isSaved
            };
        }
        const beforeCount = tabs.length;
        await _origCloseTab(id, e);
        if (snapshot && tabs.length < beforeCount) {
            closedTabsStack.push(snapshot);
        }
    };
    closeTab._wrappedForHistory = true;
}

function reopenClosedTab() {
    const snap = closedTabsStack.pop();
    if (!snap) return;
    const restoredId = Date.now() + Math.floor(Math.random() * 1000);
    const restoredTab = {
        id: restoredId,
        name: snap.name,
        width: snap.width,
        height: snap.height,
        zoomLevel: snap.zoomLevel,
        panX: snap.panX,
        panY: snap.panY,
        history: snap.history && snap.history.length ? [...snap.history] : (snap.canvasData ? [snap.canvasData] : []),
        historyStep: typeof snap.historyStep === 'number' && snap.historyStep >= 0 ? snap.historyStep : 0,
        canvasData: snap.canvasData,
        isHome: false,
        filePath: snap.filePath,
        isSaved: snap.isSaved
    };
    tabs.push(restoredTab);
    switchTab(restoredId);
}

// 4) Hazir palet veya damlalik ile alinan rengi renk seciciye yansitma
function syncColorPickerToHex(hex) {
    if (!hex || typeof hex !== 'string') return;
    const clean = hex.trim().replace(/^#/, '');
    if (!/^[0-9a-fA-F]{6}$/.test(clean) || typeof colorArea === 'undefined') return;
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d !== 0) {
        if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        else if (max === g) h = ((b - r) / d + 2) / 6;
        else h = ((r - g) / d + 4) / 6;
    }
    const s = max === 0 ? 0 : d / max;
    const v = max;

    currentHue = h * 360;
    pickerX = s * colorArea.width;
    pickerY = (1 - v) * colorArea.height;
    if (typeof drawColorStrip === 'function') drawColorStrip();
    if (typeof drawColorArea === 'function') drawColorArea();
}

if (typeof setColor === 'function' && !setColor._wrappedForPickerSync) {
    const _origSetColor = setColor;
    setColor = function(hex) {
        _origSetColor(hex);
        syncColorPickerToHex(hex);
    };
    setColor._wrappedForPickerSync = true;
}

// 6) M + Shift ile secim birlestirme (union) destegi
// 7) Guncelleme sonrasi sag ustte kart + ozel font ile ufak bildirim
function showUpdateFeaturesToast(versionLabel, features) {
    const el = document.getElementById('feature-update-toast');
    if (!el) return;
    const listItems = (features || []).map(item => `<li>${item}</li>`).join('');
    el.innerHTML = `
        <img src="assets/site-kartlar-font/kartlar/kart_camgobegi_sol.png" alt="OxeS Kart" class="feature-toast-card">
        <div class="feature-toast-body">
            <div class="feature-toast-title">GÜNCELLEME ${versionLabel || ''}</div>
            <ul class="feature-toast-list">${listItems}</ul>
        </div>
    `;
    el.classList.remove('hidden');
    clearTimeout(window.__featureToastTimer);
    window.__featureToastTimer = setTimeout(() => {
        el.classList.add('hidden');
    }, 8000);
}

window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === 'T' || e.key === 't')) {
        e.preventDefault();
        reopenClosedTab();
    } 
});

window.addEventListener('DOMContentLoaded', () => {
    if (typeof currentColorHex !== 'undefined') {
        syncColorPickerToHex(currentColorHex);
    }
    const lastShownVer = localStorage.getItem('oxes_last_toast_version');
    const currentVer = 'v1.0.7';
    if (lastShownVer !== currentVer) {
        localStorage.setItem('oxes_last_toast_version', currentVer);
        showUpdateFeaturesToast(currentVer, [
            'Orta tikla sekme kapatma ve Ctrl+Shift+T geri getirme',
            'Alt simgelerde ince hat, palet/damlalik renk senkronu',
            'Sade Yeni Tuval kutusu ve M+Shift secim destegi'
        ]);
    }
});

// === YENİ SEÇİM MEKANİZMASI ===
const SelectionManager = (() => {
    const state = {
        active: false,
        mode: null, // 'selecting' | 'moving' | 'resizing'
        resizeDir: null,
        resizeIndex: -1,
        startX: 0,
        startY: 0,
        anchorRect: null,
        rects: [], // [{ x, y, w, h, preRect, floatingCanvas }]
        activeIndex: -1,
        dragStartX: 0,
        dragStartY: 0,
        dragBaseRects: [],
        dashOffset: 0,
        rafId: null,
        overlayCanvas: null,
        overlayCtx: null
    };

    const CURSOR_MAP = {
        nw: 'nwse-resize',
        se: 'nwse-resize',
        ne: 'nesw-resize',
        sw: 'nesw-resize',
        n: 'ns-resize',
        s: 'ns-resize',
        e: 'ew-resize',
        w: 'ew-resize'
    };

    function ensureOverlayCanvas() {
        const box = document.getElementById('selection-box');
        if (box) box.style.display = 'none';

        if (!state.overlayCanvas && typeof wrapper !== 'undefined' && wrapper) {
            const oc = document.createElement('canvas');
            oc.id = 'selection-overlay';
            oc.style.position = 'absolute';
            oc.style.pointerEvents = 'none';
            oc.style.zIndex = '45';
            oc.style.background = 'transparent';
            wrapper.appendChild(oc);
            state.overlayCanvas = oc;
            state.overlayCtx = oc.getContext('2d');
        }
        return state.overlayCanvas;
    }

    function syncOverlayGeometry() {
        const oc = ensureOverlayCanvas();
        if (!oc || typeof canvas === 'undefined' || typeof wrapper === 'undefined' || !canvas || !wrapper) return null;
        const cRect = canvas.getBoundingClientRect();
        const wRect = wrapper.getBoundingClientRect();
        const left = Math.round(cRect.left - wRect.left);
        const top = Math.round(cRect.top - wRect.top);
        const width = Math.max(1, Math.round(cRect.width));
        const height = Math.max(1, Math.round(cRect.height));

        oc.style.left = `${left}px`;
        oc.style.top = `${top}px`;
        oc.style.width = `${width}px`;
        oc.style.height = `${height}px`;

        const dpr = window.devicePixelRatio || 1;
        const targetW = Math.max(1, Math.round(width * dpr));
        const targetH = Math.max(1, Math.round(height * dpr));
        if (oc.width !== targetW || oc.height !== targetH) {
            oc.width = targetW;
            oc.height = targetH;
        }
        return {
            width,
            height,
            dpr,
            sx: width / Math.max(1, canvas.width),
            sy: height / Math.max(1, canvas.height)
        };
    }

    function getPixelScale() {
        const cRect = canvas.getBoundingClientRect();
        return {
            sx: cRect.width / Math.max(1, canvas.width),
            sy: cRect.height / Math.max(1, canvas.height),
            cRect
        };
    }

    function normalizeRect(x0, y0, x1, y1) {
        const minX = Math.max(0, Math.min(x0, x1));
        const minY = Math.max(0, Math.min(y0, y1));
        const maxX = Math.min(canvas.width - 1, Math.max(x0, x1));
        const maxY = Math.min(canvas.height - 1, Math.max(y0, y1));
        return {
            x: minX,
            y: minY,
            w: Math.max(1, maxX - minX + 1),
            h: Math.max(1, maxY - minY + 1)
        };
    }

    function hasFloating() {
        return state.rects.some(item => !!item.floatingCanvas);
    }

    function drawOverlayFrame() {
        if (typeof previewCtx !== 'undefined' && typeof previewCanvas !== 'undefined' && previewCtx && previewCanvas) {
            previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
            for (const item of state.rects) {
                if (item.floatingCanvas) {
                    previewCtx.save();
                    previewCtx.imageSmoothingEnabled = false;
                    previewCtx.drawImage(
                        item.floatingCanvas,
                        0,
                        0,
                        item.floatingCanvas.width,
                        item.floatingCanvas.height,
                        item.x,
                        item.y,
                        item.w,
                        item.h
                    );
                    previewCtx.restore();
                }
            }
        }

        const geom = syncOverlayGeometry();
        if (!state.overlayCtx || !geom) return;
        const octx = state.overlayCtx;
        octx.setTransform(1, 0, 0, 1, 0, 0);
        octx.clearRect(0, 0, state.overlayCanvas.width, state.overlayCanvas.height);

        if (!state.rects.length || activeTabId === 'home') return;

        octx.setTransform(geom.dpr, 0, 0, geom.dpr, 0, 0);

        const drawSingleRectBox = (item, dashOffsetVal, strokeStyleVal) => {
            const rx = Math.round(item.x * geom.sx);
            const ry = Math.round(item.y * geom.sy);
            const rw = Math.max(1, Math.round(item.w * geom.sx));
            const rh = Math.max(1, Math.round(item.h * geom.sy));
            octx.save();
            octx.lineWidth = 1;
            octx.setLineDash([4, 4]);
            octx.lineDashOffset = dashOffsetVal;
            octx.strokeStyle = strokeStyleVal;
            octx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
            octx.restore();
        };

        const isDrawingNew = state.mode === 'selecting' && state.activeIndex >= 0 && state.rects[state.activeIndex];
        const mergedSource = isDrawingNew
            ? state.rects.filter((_, idx) => idx !== state.activeIndex)
            : state.rects;

        if (mergedSource.length) {
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const item of mergedSource) {
                const x0 = Math.floor(item.x);
                const y0 = Math.floor(item.y);
                const x1 = Math.ceil(item.x + item.w);
                const y1 = Math.ceil(item.y + item.h);
                if (x0 < minX) minX = x0;
                if (y0 < minY) minY = y0;
                if (x1 > maxX) maxX = x1;
                if (y1 > maxY) maxY = y1;
            }

            const mw = Math.max(1, maxX - minX + 2);
            const mh = Math.max(1, maxY - minY + 2);
            const mask = new Uint8Array(mw * mh);

            for (const item of mergedSource) {
                const x0 = Math.floor(item.x) - minX + 1;
                const y0 = Math.floor(item.y) - minY + 1;
                const x1 = Math.ceil(item.x + item.w) - minX + 1;
                const y1 = Math.ceil(item.y + item.h) - minY + 1;
                for (let py = y0; py < y1; py++) {
                    if (py < 0 || py >= mh) continue;
                    const rowOff = py * mw;
                    for (let px = x0; px < x1; px++) {
                        if (px < 0 || px >= mw) continue;
                        mask[rowOff + px] = 1;
                    }
                }
            }

            const drawSegments = (dashOffsetVal, strokeStyleVal) => {
                octx.save();
                octx.lineWidth = 1;
                octx.setLineDash([4, 4]);
                octx.lineDashOffset = dashOffsetVal;
                octx.strokeStyle = strokeStyleVal;
                octx.beginPath();

                for (let py = 1; py < mh - 1; py++) {
                    const rowOff = py * mw;
                    const worldY = minY + (py - 1);
                    const syTop = Math.round(worldY * geom.sy) + 0.5;
                    const syBot = Math.round((worldY + 1) * geom.sy) - 0.5;

                    for (let px = 1; px < mw - 1; px++) {
                        if (!mask[rowOff + px]) continue;
                        const worldX = minX + (px - 1);
                        const sxLeft = Math.round(worldX * geom.sx) + 0.5;
                        const sxRight = Math.round((worldX + 1) * geom.sx) - 0.5;

                        if (!mask[rowOff - mw + px]) {
                            octx.moveTo(sxLeft, syTop);
                            octx.lineTo(sxRight, syTop);
                        }
                        if (!mask[rowOff + mw + px]) {
                            octx.moveTo(sxLeft, syBot);
                            octx.lineTo(sxRight, syBot);
                        }
                        if (!mask[rowOff + px - 1]) {
                            octx.moveTo(sxLeft, syTop);
                            octx.lineTo(sxLeft, syBot);
                        }
                        if (!mask[rowOff + px + 1]) {
                            octx.moveTo(sxRight, syTop);
                            octx.lineTo(sxRight, syBot);
                        }
                    }
                }

                octx.stroke();
                octx.restore();
            };

            drawSegments(-state.dashOffset, 'rgba(255, 255, 255, 0.96)');
            drawSegments(-(state.dashOffset + 4), 'rgba(20, 20, 20, 0.90)');
        }

        if (isDrawingNew) {
            const activeItem = state.rects[state.activeIndex];
            drawSingleRectBox(activeItem, -state.dashOffset, 'rgba(255, 255, 255, 0.96)');
            drawSingleRectBox(activeItem, -(state.dashOffset + 4), 'rgba(20, 20, 20, 0.90)');
        }
    }

    function startMarchLoop() {
        if (state.rafId !== null) return;
        const step = () => {
            state.dashOffset = (state.dashOffset + 0.35) % 8;
            if (state.rects.length && activeTabId !== 'home') {
                drawOverlayFrame();
                state.rafId = requestAnimationFrame(step);
            } else {
                state.rafId = null;
                if (state.overlayCtx && state.overlayCanvas) {
                    state.overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
                    state.overlayCtx.clearRect(0, 0, state.overlayCanvas.width, state.overlayCanvas.height);
                }
            }
        };
        state.rafId = requestAnimationFrame(step);
    }

    function stopMarchLoop() {
        if (state.rafId !== null) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        if (state.overlayCtx && state.overlayCanvas) {
            state.overlayCtx.setTransform(1, 0, 0, 1, 0, 0);
            state.overlayCtx.clearRect(0, 0, state.overlayCanvas.width, state.overlayCanvas.height);
        }
    }

    function renderBox() {
        if (!state.rects.length || activeTabId === 'home') {
            stopMarchLoop();
            return;
        }
        drawOverlayFrame();
        startMarchLoop();
    }

    function liftAllSelectionsIfNeeded() {
        let liftedAny = false;
        for (const item of state.rects) {
            if (item.floatingCanvas) continue;
            item.preRect = { x: item.x, y: item.y, w: item.w, h: item.h };
            const fc = document.createElement('canvas');
            fc.width = Math.max(1, item.w);
            fc.height = Math.max(1, item.h);
            const fctx = fc.getContext('2d');
            fctx.imageSmoothingEnabled = false;
            fctx.drawImage(canvas, item.x, item.y, item.w, item.h, 0, 0, fc.width, fc.height);
            ctx.clearRect(item.x, item.y, item.w, item.h);
            item.floatingCanvas = fc;
            liftedAny = true;
        }
        if (liftedAny) drawOverlayFrame();
    }

    function commitSelection() {
        if (!hasFloating()) return;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        for (const item of state.rects) {
            if (!item.floatingCanvas) continue;
            ctx.drawImage(
                item.floatingCanvas,
                0,
                0,
                item.floatingCanvas.width,
                item.floatingCanvas.height,
                item.x,
                item.y,
                item.w,
                item.h
            );
            item.floatingCanvas = null;
            item.preRect = null;
        }
        ctx.restore();
        drawOverlayFrame();
        if (typeof saveState === 'function') saveState();
    }

    function revertFloatingMove() {
        if (!hasFloating()) return false;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        for (const item of state.rects) {
            if (!item.floatingCanvas) continue;
            const target = item.preRect || { x: item.x, y: item.y, w: item.w, h: item.h };
            ctx.drawImage(
                item.floatingCanvas,
                0,
                0,
                item.floatingCanvas.width,
                item.floatingCanvas.height,
                target.x,
                target.y,
                target.w,
                target.h
            );
            item.x = target.x;
            item.y = target.y;
            item.w = item.floatingCanvas.width;
            item.h = item.floatingCanvas.height;
            item.floatingCanvas = null;
            item.preRect = null;
        }
        ctx.restore();
        drawOverlayFrame();
        return true;
    }

    function clearSelection(commitFirst = true) {
        if (commitFirst && hasFloating()) {
            commitSelection();
        }
        state.rects = [];
        state.activeIndex = -1;
        state.anchorRect = null;
        state.resizeDir = null;
        state.resizeIndex = -1;
        state.mode = null;
        state.active = false;
        if (wrapper) wrapper.style.cursor = '';
        renderBox();
    }

    function hitEdgeOrCorner(e) {
        if (!state.rects.length) return null;
        const { sx, sy, cRect } = getPixelScale();
        const px = e.clientX - cRect.left;
        const py = e.clientY - cRect.top;

        for (let i = state.rects.length - 1; i >= 0; i--) {
            const r = state.rects[i];
            if (r.w === canvas.width && r.h === canvas.height) continue;
            const left = r.x * sx;
            const top = r.y * sy;
            const right = (r.x + r.w) * sx;
            const bottom = (r.y + r.h) * sy;
            const tol = Math.max(6, Math.min(12, Math.min(sx, sy) * 0.55));

            const nearLeft = Math.abs(px - left) <= tol && py >= top - tol && py <= bottom + tol;
            const nearRight = Math.abs(px - right) <= tol && py >= top - tol && py <= bottom + tol;
            const nearTop = Math.abs(py - top) <= tol && px >= left - tol && px <= right + tol;
            const nearBottom = Math.abs(py - bottom) <= tol && px >= left - tol && px <= right + tol;

            let dir = null;
            if (nearTop && nearLeft) dir = 'nw';
            else if (nearTop && nearRight) dir = 'ne';
            else if (nearBottom && nearLeft) dir = 'sw';
            else if (nearBottom && nearRight) dir = 'se';
            else if (nearTop) dir = 'n';
            else if (nearBottom) dir = 's';
            else if (nearLeft) dir = 'w';
            else if (nearRight) dir = 'e';

            if (dir) return { dir, index: i };
        }
        return null;
    }

    function pointInRect(px, py, r) {
        return r && px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h;
    }

    function findRectIndexAt(px, py) {
        for (let i = state.rects.length - 1; i >= 0; i--) {
            if (pointInRect(px, py, state.rects[i])) return i;
        }
        return -1;
    }

    function updateHoverCursor(e) {
        if (!wrapper) return;
        if (activeTabId === 'home' || currentTool !== 'select') {
            if (wrapper.style.cursor && !['grab', 'grabbing'].includes(wrapper.style.cursor)) {
                wrapper.style.cursor = '';
            }
            return;
        }
        if (state.active && state.mode === 'resizing' && state.resizeDir) {
            wrapper.style.cursor = CURSOR_MAP[state.resizeDir] || 'nwse-resize';
            return;
        }
        const edgeHit = hitEdgeOrCorner(e);
        if (edgeHit) {
            wrapper.style.cursor = CURSOR_MAP[edgeHit.dir];
            return;
        }
        const { x, y } = getPixelCoords(e);
        if (findRectIndexAt(x, y) !== -1) {
            wrapper.style.cursor = 'move';
            return;
        }
        wrapper.style.cursor = 'crosshair';
    }

    function computeResizedRect(anchor, dir, x, y) {
        let left = anchor.x;
        let top = anchor.y;
        let right = anchor.x + anchor.w - 1;
        let bottom = anchor.y + anchor.h - 1;

        if (dir.includes('w')) left = Math.max(0, Math.min(right, x));
        if (dir.includes('e')) right = Math.min(canvas.width - 1, Math.max(left, x));
        if (dir.includes('n')) top = Math.max(0, Math.min(bottom, y));
        if (dir.includes('s')) bottom = Math.min(canvas.height - 1, Math.max(top, y));

        return {
            x: left,
            y: top,
            w: Math.max(1, right - left + 1),
            h: Math.max(1, bottom - top + 1)
        };
    }

    function onMouseDown(e) {
        if (activeTabId === 'home' || currentTool !== 'select' || e.button !== 0) return false;
        const { x, y } = getPixelCoords(e);
        const shiftHeld = !!e.shiftKey;

        if (!shiftHeld) {
            const edgeHit = hitEdgeOrCorner(e);
            if (edgeHit && state.rects[edgeHit.index]) {
                liftAllSelectionsIfNeeded();
                const target = state.rects[edgeHit.index];
                state.mode = 'resizing';
                state.resizeDir = edgeHit.dir;
                state.resizeIndex = edgeHit.index;
                state.anchorRect = { x: target.x, y: target.y, w: target.w, h: target.h };
                state.active = true;
                wrapper.style.cursor = CURSOR_MAP[edgeHit.dir];
                return true;
            }

            const hitIdx = findRectIndexAt(x, y);
            if (hitIdx !== -1) {
                liftAllSelectionsIfNeeded();
                state.mode = 'moving';
                state.active = true;
                state.dragStartX = x;
                state.dragStartY = y;
                state.dragBaseRects = state.rects.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
                wrapper.style.cursor = 'move';
                return true;
            }
        }

        if (!shiftHeld) {
            clearSelection(true);
        } else if (hasFloating()) {
            commitSelection();
        }

        const newItem = { x, y, w: 1, h: 1, preRect: null, floatingCanvas: null };
        state.rects.push(newItem);
        state.activeIndex = state.rects.length - 1;
        state.mode = 'selecting';
        state.active = true;
        state.startX = x;
        state.startY = y;
        renderBox();
        return true;
    }

    function onMouseMove(e) {
        if (activeTabId === 'home') return false;
        if (!state.active) {
            updateHoverCursor(e);
            return false;
        }
        const { x, y } = getPixelCoords(e);

        if (state.mode === 'selecting' && state.activeIndex >= 0 && state.rects[state.activeIndex]) {
            const norm = normalizeRect(state.startX, state.startY, x, y);
            const cur = state.rects[state.activeIndex];
            cur.x = norm.x;
            cur.y = norm.y;
            cur.w = norm.w;
            cur.h = norm.h;
            renderBox();
            return true;
        }

        if (state.mode === 'resizing' && state.anchorRect && state.resizeDir && state.resizeIndex >= 0 && state.rects[state.resizeIndex]) {
            const next = computeResizedRect(state.anchorRect, state.resizeDir, x, y);
            const cur = state.rects[state.resizeIndex];
            cur.x = next.x;
            cur.y = next.y;
            cur.w = next.w;
            cur.h = next.h;
            renderBox();
            return true;
        }

        if (state.mode === 'moving' && state.rects.length) {
            const dx = x - state.dragStartX;
            const dy = y - state.dragStartY;
            for (let i = 0; i < state.rects.length; i++) {
                const base = state.dragBaseRects[i] || state.rects[i];
                state.rects[i].x = base.x + dx;
                state.rects[i].y = base.y + dy;
            }
            renderBox();
            return true;
        }
        return false;
    }

    function onMouseUp(e) {
        if (!state.active) return false;
        state.active = false;
        state.mode = null;
        state.resizeDir = null;
        state.resizeIndex = -1;
        state.anchorRect = null;
        state.dragBaseRects = [];
        renderBox();
        if (e) updateHoverCursor(e);
        return true;
    }

    function deleteSelection() {
        if (!state.rects.length) return;
        for (const item of state.rects) {
            if (!item.floatingCanvas) {
                ctx.clearRect(item.x, item.y, item.w, item.h);
            }
        }
        state.rects = [];
        state.activeIndex = -1;
        state.anchorRect = null;
        state.resizeDir = null;
        state.resizeIndex = -1;
        state.mode = null;
        state.active = false;
        if (wrapper) wrapper.style.cursor = '';
        renderBox();
        if (typeof saveState === 'function') saveState();
    }

    function selectAll() {
        if (activeTabId === 'home') return;
        clearSelection(true);
        state.rects = [{ x: 0, y: 0, w: canvas.width, h: canvas.height, preRect: null, floatingCanvas: null }];
        state.activeIndex = 0;
        state.mode = null;
        state.active = false;
        renderBox();
    }

    function getCombinedCopyCanvas() {
        if (!state.rects.length) return null;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const r of state.rects) {
            minX = Math.min(minX, r.x);
            minY = Math.min(minY, r.y);
            maxX = Math.max(maxX, r.x + r.w);
            maxY = Math.max(maxY, r.y + r.h);
        }
        const outW = Math.max(1, Math.round(maxX - minX));
        const outH = Math.max(1, Math.round(maxY - minY));
        const outC = document.createElement('canvas');
        outC.width = outW;
        outC.height = outH;
        const outCtx = outC.getContext('2d');
        outCtx.imageSmoothingEnabled = false;

        for (const r of state.rects) {
            const dx = Math.round(r.x - minX);
            const dy = Math.round(r.y - minY);
            if (r.floatingCanvas) {
                outCtx.drawImage(r.floatingCanvas, 0, 0, r.floatingCanvas.width, r.floatingCanvas.height, dx, dy, r.w, r.h);
            } else {
                outCtx.drawImage(canvas, r.x, r.y, r.w, r.h, dx, dy, r.w, r.h);
            }
        }
        return { canvas: outC, x: Math.round(minX), y: Math.round(minY) };
    }

    function setFloatingSelection(rect, fc) {
        clearSelection(false);
        const fctx = fc.getContext('2d');
        fctx.imageSmoothingEnabled = false;
        state.rects = [{
            x: rect.x,
            y: rect.y,
            w: rect.w,
            h: rect.h,
            preRect: { ...rect },
            floatingCanvas: fc
        }];
        state.activeIndex = 0;
        state.mode = null;
        state.active = false;
        renderBox();
    }

    function init() {
        ensureOverlayCanvas();
        const selBtn = document.getElementById('tool-select');
        if (selBtn) {
            selBtn.style.opacity = '1';
            selBtn.style.pointerEvents = 'auto';
            selBtn.removeAttribute('aria-disabled');
        }

        if (wrapper) {
            wrapper.addEventListener('mousedown', (e) => {
                if (currentTool === 'select' && e.button === 0) {
                    e.stopImmediatePropagation();
                    onMouseDown(e);
                }
            }, true);
        }

        if (typeof setTool === 'function' && !setTool._wrappedForSelection) {
            const _origSetTool = setTool;
            window.setTool = function(nextTool) {
                if (nextTool !== 'select' && state.rects.length) {
                    clearSelection(true);
                }
                return _origSetTool.apply(this, arguments);
            };
            window.setTool._wrappedForSelection = true;
        }

        window.addEventListener('mousemove', (e) => {
            onMouseMove(e);
        });

        window.addEventListener('mouseup', (e) => {
            if (state.active) {
                onMouseUp(e);
            }
        });

        window.addEventListener('keydown', (e) => {
            if (activeTabId === 'home') return;
            const tag = (e.target && e.target.tagName || '').toLowerCase();
            const isInput = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
            if (!isInput && !e.ctrlKey && !e.altKey && !e.metaKey && (e.key || '').toLowerCase() === 'm') {
                e.preventDefault();
                if (typeof setTool === 'function') setTool('select');
                if (wrapper) wrapper.style.cursor = 'crosshair';
                return;
            }
            if (!state.rects.length) return;
            if (e.key === 'Escape') {
                clearSelection(true);
            } else if (e.key === 'Delete' || e.key === 'Backspace') {
                e.preventDefault();
                deleteSelection();
            }
        });

        const origApplyZoom = window.applyZoom;
        if (typeof origApplyZoom === 'function' && !origApplyZoom._wrappedForSelection) {
            const wrappedZoom = function(...args) {
                const res = origApplyZoom.apply(this, args);
                renderBox();
                return res;
            };
            wrappedZoom._wrappedForSelection = true;
            window.applyZoom = wrappedZoom;
        }
    }

    return {
        init,
        clearSelection,
        revertFloatingMove,
        renderBox,
        selectAll,
        setFloatingSelection,
        hasFloating,
        getRects: () => state.rects.map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h })),
        getCombinedCopyCanvas
    };
})();

SelectionManager.init();

// === ORTA TUŞ VE KLAVYE KISAYOLLARI ===
(() => {
    let copiedBuffer = null;
    let isMiddlePanning = false;
    let panLastX = 0;
    let panLastY = 0;

    function isEditable(el) {
        if (!el) return false;
        const tag = (el.tagName || '').toLowerCase();
        return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable;
    }

    function getTabFromTarget(target) {
        if (!target || !target.closest || typeof tabs === 'undefined' || !Array.isArray(tabs)) return null;
        const tabEl = target.closest('.tab');
        if (!tabEl) return null;

        const nameEl = tabEl.querySelector('.tab-name, span');
        const raw = (nameEl ? nameEl.textContent : tabEl.textContent || '').replace(/\*+$/g, '').replace(/×/g, '').trim();
        let found = tabs.find(t => !t.isHome && t.name === raw);
        if (found) return found;

        const listEl = document.getElementById('tabs-list');
        if (listEl) {
            const tabEls = Array.from(listEl.querySelectorAll('.tab'));
            const idx = tabEls.indexOf(tabEl);
            const docTabs = tabs.filter(t => !t.isHome);
            if (idx >= 0 && idx < docTabs.length) return docTabs[idx];
        }
        return null;
    }

    function handleMiddleTabClose(e) {
        if (e.button !== 1 && e.which !== 2) return false;
        const tabObj = getTabFromTarget(e.target);
        if (!tabObj) return false;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        if (!tabObj.isHome && tabObj.id !== 'home' && typeof closeTab === 'function') {
            closeTab(tabObj.id, e);
        }
        return true;
    }

    function stepMiddlePan(dx, dy) {
        if (dx === 0 && dy === 0) return;
        if (typeof panX !== 'number') window.panX = 0;
        if (typeof panY !== 'number') window.panY = 0;
        panX += dx;
        panY += dy;
        if (typeof applyZoom === 'function') {
            applyZoom();
        } else if (typeof wrapper !== 'undefined' && wrapper) {
            wrapper.style.transform = `translate(${panX}px, ${panY}px)`;
        }
    }

    function beginMiddlePan(e) {
        if (e.button !== 1 && e.which !== 2) return false;
        if (handleMiddleTabClose(e)) return true;
        if (activeTabId === 'home') return false;
        e.preventDefault();
        e.stopPropagation();
        isMiddlePanning = true;
        panLastX = e.clientX;
        panLastY = e.clientY;
        if (typeof wrapper !== 'undefined' && wrapper) {
            wrapper.style.cursor = 'grabbing';
        }
        return true;
    }

    function moveMiddlePan(e) {
        if (!isMiddlePanning) return;
        if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return;
        const dx = e.clientX - panLastX;
        const dy = e.clientY - panLastY;
        panLastX = e.clientX;
        panLastY = e.clientY;
        stepMiddlePan(dx, dy);
    }

    function finishMiddlePan(e) {
        if (!isMiddlePanning) return;
        if (!e || e.button === 1 || e.which === 2 || e.type === 'blur' || e.buttons === 0) {
            isMiddlePanning = false;
            if (typeof wrapper !== 'undefined' && wrapper) {
                wrapper.style.cursor = '';
            }
        }
    }

    document.addEventListener('pointerdown', beginMiddlePan, true);
    document.addEventListener('mousedown', beginMiddlePan, true);
    document.addEventListener('auxclick', (e) => {
        if (e.button === 1 || e.which === 2) handleMiddleTabClose(e);
    }, true);

    window.addEventListener('pointermove', moveMiddlePan, true);
    window.addEventListener('mousemove', moveMiddlePan, true);
    document.addEventListener('pointermove', moveMiddlePan, true);
    document.addEventListener('mousemove', moveMiddlePan, true);

    window.addEventListener('pointerup', finishMiddlePan, true);
    window.addEventListener('mouseup', finishMiddlePan, true);
    document.addEventListener('pointerup', finishMiddlePan, true);
    document.addEventListener('mouseup', finishMiddlePan, true);
    window.addEventListener('blur', finishMiddlePan, true);

    function doCopy() {
        if (activeTabId === 'home' || typeof SelectionManager === 'undefined' || typeof canvas === 'undefined') return;
        const combined = SelectionManager.getCombinedCopyCanvas ? SelectionManager.getCombinedCopyCanvas() : null;
        if (combined && combined.canvas) {
            copiedBuffer = {
                w: combined.canvas.width,
                h: combined.canvas.height,
                dataUrl: combined.canvas.toDataURL()
            };
            return;
        }
        const tempC = document.createElement('canvas');
        tempC.width = canvas.width;
        tempC.height = canvas.height;
        const tempCtx = tempC.getContext('2d');
        tempCtx.imageSmoothingEnabled = false;
        tempCtx.drawImage(canvas, 0, 0);
        copiedBuffer = { w: tempC.width, h: tempC.height, dataUrl: tempC.toDataURL() };
    }

    function doPaste() {
        if (activeTabId === 'home' || !copiedBuffer || typeof SelectionManager === 'undefined' || typeof canvas === 'undefined') return;
        const img = new Image();
        img.onload = () => {
            const w = Math.min(canvas.width, img.width);
            const h = Math.min(canvas.height, img.height);
            const fc = document.createElement('canvas');
            fc.width = w;
            fc.height = h;
            const fctx = fc.getContext('2d');
            fctx.imageSmoothingEnabled = false;
            fctx.drawImage(img, 0, 0, w, h);

            if (typeof SelectionManager.setFloatingSelection === 'function') {
                SelectionManager.setFloatingSelection({ x: 0, y: 0, w, h }, fc);
            } else if (typeof ctx !== 'undefined' && ctx) {
                ctx.drawImage(fc, 0, 0);
                if (typeof saveState === 'function') saveState();
            }
        };
        img.src = copiedBuffer.dataUrl;
    }

    document.addEventListener('keydown', (e) => {
        if (isEditable(e.target)) return;
        const mod = e.ctrlKey || e.metaKey;
        if (!mod) return;

        const key = (e.key || '').toLowerCase();
        if (key === 'z' && !e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (typeof SelectionManager !== 'undefined' && SelectionManager.hasFloating && SelectionManager.hasFloating()) {
                SelectionManager.revertFloatingMove();
                return;
            }
            if (typeof SelectionManager !== 'undefined' && SelectionManager.clearSelection) {
                SelectionManager.clearSelection(false);
            }
            if (typeof undo === 'function') undo();
        } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (typeof SelectionManager !== 'undefined' && SelectionManager.clearSelection) {
                SelectionManager.clearSelection(false);
            }
            if (typeof redo === 'function') redo();
        } else if (key === 'a' && !e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (activeTabId !== 'home' && typeof SelectionManager !== 'undefined' && SelectionManager.selectAll) {
                if (typeof setTool === 'function') setTool('select');
                SelectionManager.selectAll();
            }
        } else if (key === 'c' && !e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            doCopy();
        } else if (key === 'v' && !e.shiftKey) {
            e.preventDefault();
            e.stopImmediatePropagation();
            doPaste();
        }
    }, true);
})();

