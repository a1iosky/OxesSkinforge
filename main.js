const { ipcRenderer } = require('electron');
const path = require('path');

const canvas = document.getElementById('skinCanvas');
const pixelCursor = document.getElementById('pixel-cursor');
const ctx = canvas.getContext('2d');
const previewCanvas = document.getElementById('previewCanvas');
const previewCtx = previewCanvas.getContext('2d');
const wrapper = document.getElementById('canvas-wrapper');
const editorContainer = document.getElementById('editor-container');
const selectionBox = document.getElementById('selection-box');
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

let selection = null, selectStartX = 0, selectStartY = 0;
const floatingCanvas = document.createElement('canvas'); 
const floatingCtx = floatingCanvas.getContext('2d');
let isFloating = false, transformAction = null, transformStart = {x: 0, y: 0}, originalSelection = null;
const clipboardCanvas = document.createElement('canvas');
const clipboardCtx = clipboardCanvas.getContext('2d');
let hasClipboard = false, clipboardPosition = { x: 0, y: 0 }; 
let floatingOrigin = null, isImported = false;

ctx.imageSmoothingEnabled = false; previewCtx.imageSmoothingEnabled = false;
floatingCtx.imageSmoothingEnabled = false; clipboardCtx.imageSmoothingEnabled = false;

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
    if (activeTabId && activeTabId !== 'home') {
        commitSelection(); const currentTab = tabs.find(t => t.id === activeTabId);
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
        ctx.imageSmoothingEnabled = false; previewCtx.imageSmoothingEnabled = false; ctx.globalCompositeOperation = 'source-over'; clearSelection();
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
    commitSelection(); 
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
            setTool('select'); commitSelection(); selection = { x: 0, y: 0, w: img.width, h: img.height }; floatingOrigin = { ...selection }; isImported = true;
            floatingCanvas.width = selection.w; floatingCanvas.height = selection.h; floatingCtx.imageSmoothingEnabled = false; floatingCtx.clearRect(0, 0, selection.w, selection.h); floatingCtx.drawImage(img, 0, 0);
            isFloating = true; selectionBox.className = 'marching-ants'; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); previewCtx.drawImage(floatingCanvas, selection.x, selection.y, selection.w, selection.h);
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
                    setTool('select'); commitSelection(); selection = { x: 0, y: 0, w: img.width, h: img.height }; floatingOrigin = { ...selection }; isImported = true;
                    floatingCanvas.width = selection.w; floatingCanvas.height = selection.h; floatingCtx.imageSmoothingEnabled = false; floatingCtx.clearRect(0, 0, selection.w, selection.h); floatingCtx.drawImage(img, 0, 0);
                    isFloating = true; selectionBox.className = 'marching-ants'; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); previewCtx.imageSmoothingEnabled = false; previewCtx.drawImage(floatingCanvas, selection.x, selection.y, selection.w, selection.h);
                }; img.src = event.target.result;
            }; reader.readAsDataURL(blob);
        }
    }
});

function runMirrorAction() {
    if (selection) {
        if (!isFloating) liftSelection();
        const tempC = document.createElement('canvas'); tempC.width = selection.w; tempC.height = selection.h; 
        const tempX = tempC.getContext('2d'); tempX.imageSmoothingEnabled = false;
        tempX.translate(selection.w, 0); tempX.scale(-1, 1); tempX.drawImage(floatingCanvas, 0, 0);
        floatingCtx.clearRect(0, 0, selection.w, selection.h); floatingCtx.drawImage(tempC, 0, 0);
        updatePreview({ clientX: undefined });
    } else {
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
}
if(document.getElementById('tool-mirror')) document.getElementById('tool-mirror').addEventListener('click', runMirrorAction);

function liftSelection() {
    if (isFloating || !selection) return;
    floatingOrigin = { ...selection }; isImported = false; floatingCanvas.width = selection.w; floatingCanvas.height = selection.h; floatingCtx.imageSmoothingEnabled = false;
    floatingCtx.putImageData(ctx.getImageData(selection.x, selection.y, selection.w, selection.h), 0, 0); ctx.clearRect(selection.x, selection.y, selection.w, selection.h); isFloating = true;
}
function commitSelection() {
    if (selection && isFloating) { ctx.imageSmoothingEnabled = false; ctx.drawImage(floatingCanvas, Math.round(selection.x), Math.round(selection.y), Math.round(selection.w), Math.round(selection.h)); saveState(); }
    selection = null; isFloating = false; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
}
function clearSelection() {
    if (isFloating) { floatingCtx.clearRect(0, 0, floatingCanvas.width, floatingCanvas.height); selection = null; isFloating = false; isImported = false; updateSelectionBoxUI(); saveState(); } 
    else if (selection) { ctx.clearRect(selection.x, selection.y, selection.w, selection.h); selection = null; updateSelectionBoxUI(); saveState(); }
}
function updateSelectionBoxUI() {
    if (!selection) { selectionBox.style.display = 'none'; selectionBox.className = ''; return; }
    selectionBox.style.display = 'block'; selectionBox.style.left = `${Math.round(selection.x * zoomLevel)}px`; selectionBox.style.top = `${Math.round(selection.y * zoomLevel)}px`; 
    selectionBox.style.width = `${Math.round(selection.w * zoomLevel)}px`; selectionBox.style.height = `${Math.round(selection.h * zoomLevel)}px`;
}
function isPointInSelection(x, y, target) { 
    if (selectionBox.contains(target) && target !== selectionBox) return true;
    return x >= selection.x && x < selection.x + selection.w && y >= selection.y && y < selection.y + selection.h;
}

const toolBtns = { 'brush': document.getElementById('tool-brush'), 'eraser': document.getElementById('tool-eraser'), 'fill': document.getElementById('tool-fill'), 'picker': document.getElementById('tool-picker'), 'select': document.getElementById('tool-select') };
function setTool(toolName) {
    if (currentTool === 'select' && toolName !== 'select') commitSelection(); 
    currentTool = toolName;
    Object.values(toolBtns).forEach(btn => btn.classList.remove('active'));
    if(toolBtns[toolName]) toolBtns[toolName].classList.add('active'); 
    wrapper.className = `tool-${toolName}`; updateSettingsMenu(); 
}
Object.keys(toolBtns).forEach(key => { if(document.getElementById(`tool-${key}`)) document.getElementById(`tool-${key}`).addEventListener('click', () => setTool(key)); });

window.addEventListener('keydown', (e) => {
    if(activeTabId === 'home') return;
    if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); saveActiveTab(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'a') { e.preventDefault(); setTool('select'); commitSelection(); selection = { x: 0, y: 0, w: canvas.width, h: canvas.height }; selectionBox.className = 'marching-ants'; updateSelectionBoxUI(); }
    else if (e.ctrlKey && e.key.toLowerCase() === 'x') { e.preventDefault(); if (selection) { clipboardCanvas.width = selection.w; clipboardCanvas.height = selection.h; clipboardCtx.imageSmoothingEnabled = false; clipboardPosition = { x: selection.x, y: selection.y }; if (isFloating) { clipboardCtx.drawImage(floatingCanvas, 0, 0); } else { clipboardCtx.putImageData(ctx.getImageData(selection.x, selection.y, selection.w, selection.h), 0, 0); } hasClipboard = true; clearSelection(); } }
    else if (e.ctrlKey && e.key.toLowerCase() === 'c') { e.preventDefault(); if (selection) { clipboardCanvas.width = selection.w; clipboardCanvas.height = selection.h; clipboardCtx.imageSmoothingEnabled = false; clipboardPosition = { x: selection.x, y: selection.y }; if (isFloating) { clipboardCtx.drawImage(floatingCanvas, 0, 0); } else { clipboardCtx.putImageData(ctx.getImageData(selection.x, selection.y, selection.w, selection.h), 0, 0); } hasClipboard = true; } }
    else if (e.ctrlKey && e.key.toLowerCase() === 'v') { 
        if (hasClipboard) { e.preventDefault(); setTool('select'); commitSelection(); selection = { x: clipboardPosition.x, y: clipboardPosition.y, w: clipboardCanvas.width, h: clipboardCanvas.height }; floatingOrigin = { ...selection }; isImported = true; floatingCanvas.width = selection.w; floatingCanvas.height = selection.h; floatingCtx.imageSmoothingEnabled = false; floatingCtx.clearRect(0, 0, selection.w, selection.h); floatingCtx.drawImage(clipboardCanvas, 0, 0); isFloating = true; selectionBox.className = 'marching-ants'; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); previewCtx.imageSmoothingEnabled = false; previewCtx.drawImage(floatingCanvas, selection.x, selection.y, selection.w, selection.h); } 
    }
    else if (e.ctrlKey && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); if (selection) { if (isFloating) { const moved = selection.x !== floatingOrigin.x || selection.y !== floatingOrigin.y || selection.w !== floatingOrigin.w || selection.h !== floatingOrigin.h; if (moved) { selection = { ...floatingOrigin }; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); previewCtx.imageSmoothingEnabled = false; previewCtx.drawImage(floatingCanvas, selection.x, selection.y, selection.w, selection.h); } else { if (!isImported) { ctx.imageSmoothingEnabled = false; ctx.drawImage(floatingCanvas, floatingOrigin.x, floatingOrigin.y, floatingOrigin.w, floatingOrigin.h); } selection = null; isFloating = false; isImported = false; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); } } else { selection = null; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); } } else { undo(); } }
    else if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); redo(); }
    else if (e.key === 'Escape' && isFullscreen3D) { toggleFullscreen3D(true); }
    else if (e.key.toLowerCase() === 'b') setTool('brush');
    else if (e.key.toLowerCase() === 'e') setTool('eraser');
    else if (e.key.toLowerCase() === 'g') setTool('fill');
    else if (e.key.toLowerCase() === 'v') setTool('picker');
    else if (e.key.toLowerCase() === 'm') setTool('select');
    else if (e.key === 'Delete' && selection) { clearSelection(); }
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
    wrapper.style.width = `${canvas.width * zoomLevel}px`; wrapper.style.height = `${canvas.height * zoomLevel}px`;
    let bgSize = Math.max(Math.round(zoomLevel * 8), 4); canvas.style.backgroundSize = `${bgSize}px ${bgSize}px`;
    wrapper.style.transform = `translate(${Math.round(panX)}px, ${Math.round(panY)}px)`; updateSelectionBoxUI(); 
}

editorContainer.addEventListener('wheel', (e) => {
    if(activeTabId === 'home') return; e.preventDefault(); 
    if (e.ctrlKey) {
        if (currentTool === 'brush') { if (e.deltaY < 0) { brushSettings.size++; } else { if (brushSettings.size > 1) brushSettings.size--; } if (brushSettings.size > 32) brushSettings.size = 32; settingsBrushSize.value = brushSettings.size; valBrushSize.innerText = brushSettings.size + 'px'; updateSliderThumb(settingsBrushSize, brushSettings.size); } 
        else if (currentTool === 'eraser') { if (e.deltaY < 0) { eraserSettings.size++; } else { if (eraserSettings.size > 1) eraserSettings.size--; } if (eraserSettings.size > 32) eraserSettings.size = 32; settingsEraserSize.value = eraserSettings.size; valEraserSize.innerText = eraserSettings.size + 'px'; updateSliderThumb(settingsEraserSize, eraserSettings.size); }
        updatePreview(e);
    } else {
        const rect = editorContainer.getBoundingClientRect();
        const mouseX = e.clientX - rect.left - rect.width / 2;
        const mouseY = e.clientY - rect.top - rect.height / 2;
        const oldZoom = zoomLevel;

        if (e.deltaY < 0) { zoomLevel *= 1.25; if (zoomLevel > 64) zoomLevel = 64; } 
        else { zoomLevel /= 1.25; if (zoomLevel < 0.05) zoomLevel = 0.05; }
        
        const ratio = zoomLevel / oldZoom;
        panX = mouseX - (mouseX - panX) * ratio;
        panY = mouseY - (mouseY - panY) * ratio;

        applyZoom();
        updatePreview(e);
    }
});

editorContainer.addEventListener('mousedown', (e) => {
    if(activeTabId === 'home') return;
    if (e.button === 0 && e.target === editorContainer) { commitSelection(); selection = null; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); }
    if (e.button === 1) { e.preventDefault(); isPanning = true; startPanX = e.clientX; startPanY = e.clientY; initialPanX = panX; initialPanY = panY; editorContainer.style.cursor = 'grabbing'; }
});

window.addEventListener('mousemove', (e) => {
    if(activeTabId === 'home') return;
    if (isPanning) { panX = Math.round(initialPanX + (e.clientX - startPanX)); panY = Math.round(initialPanY + (e.clientY - startPanY)); applyZoom(); return; }
    const coords = getPixelCoords(e);
    if (transformAction && selection) {
        const dx = Math.round(coords.x - transformStart.x); const dy = Math.round(coords.y - transformStart.y);
        if (transformAction === 'move') { selection.x = Math.round(originalSelection.x + dx); selection.y = Math.round(originalSelection.y + dy); } 
        else {
            if (transformAction.includes('r')) selection.w = Math.max(1, originalSelection.w + dx);
            if (transformAction.includes('b')) selection.h = Math.max(1, originalSelection.h + dy);
            if (transformAction.includes('l')) { const newW = Math.max(1, originalSelection.w - dx); selection.x = originalSelection.x + (originalSelection.w - newW); selection.w = newW; }
            if (transformAction.includes('t')) { const newH = Math.max(1, originalSelection.h - dy); selection.y = originalSelection.y + (originalSelection.h - newH); selection.h = newH; }
        }
        updateSelectionBoxUI(); updatePreview(e); return;
    }
    updatePreview(e);
    if (isDrawing && (currentTool === 'brush' || currentTool === 'eraser')) { drawLine(lastX, lastY, coords.x, coords.y); lastX = coords.x; lastY = coords.y; }
});

// HATA DÜZELTİLDİ: SEÇİM KUTUSUNUN RASTGELE YER SEÇME BUG'I GİDERİLDİ
window.addEventListener('mouseup', (e) => {
    if(activeTabId === 'home') return;
    if (e.button === 1) { isPanning = false; editorContainer.style.cursor = 'default'; return; }
    if (e.button !== 0) return;
    if (transformAction) { transformAction = null; return; }
    if (currentTool === 'select' && isDrawing) {
        isDrawing = false; const { x, y } = getPixelCoords(e);
        if (x === selectStartX && y === selectStartY) { selection = null; updateSelectionBoxUI(); previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); return; }
        // BURASI ÇOK ÖNEMLİ: Yüksekliği hesaplarken yanlışlıkla X koordinatını çıkartıyordun! Düzelttim.
        selection = { x: Math.min(selectStartX, x), y: Math.min(selectStartY, y), w: Math.abs(x - selectStartX) + 1, h: Math.abs(y - selectStartY) + 1 };
        selectionBox.className = 'marching-ants'; updateSelectionBoxUI(); return;
    }
    if (isDrawing) { isDrawing = false; saveState(); }
});
wrapper.addEventListener('mouseleave', () => { if (!selection) previewCtx.clearRect(0, 0, previewCanvas.width, previewCanvas.height); if (pixelCursor) pixelCursor.style.display = 'none'; });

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
    if (selection && isFloating) { previewCtx.imageSmoothingEnabled = false; previewCtx.drawImage(floatingCanvas, Math.round(selection.x), Math.round(selection.y), Math.round(selection.w), Math.round(selection.h)); }
    if (currentTool === 'select' && !isDrawing && !transformAction && pixelCursor) { pixelCursor.style.display = 'block'; pixelCursor.style.left = `${x * zoomLevel}px`; pixelCursor.style.top = `${y * zoomLevel}px`; pixelCursor.style.width = `${zoomLevel}px`; pixelCursor.style.height = `${zoomLevel}px`; } else if (pixelCursor) { pixelCursor.style.display = 'none'; }
    if (currentTool === 'brush' || currentTool === 'eraser') { applyBrushShape(previewCtx, x, y, true); }
    else if (currentTool === 'select' && isDrawing && !transformAction) { selectionBox.className = 'dragging'; selectionBox.style.display = 'block'; selectionBox.style.left = `${Math.min(selectStartX, x) * zoomLevel}px`; selectionBox.style.top = `${Math.min(selectStartY, y) * zoomLevel}px`; selectionBox.style.width = `${(Math.abs(x - selectStartX) + 1) * zoomLevel}px`; selectionBox.style.height = `${(Math.abs(y - selectStartY) + 1) * zoomLevel}px`; }
}
wrapper.addEventListener('mousedown', (e) => {
    if(activeTabId === 'home') return;
    if (e.button !== 0) return; const { x, y } = getPixelCoords(e);
    if (currentTool === 'select') { if (selection && isPointInSelection(x, y, e.target)) { liftSelection(); transformAction = e.target.dataset.dir || 'move'; originalSelection = { ...selection }; transformStart = { x, y }; return; } else { commitSelection(); isDrawing = true; selectStartX = x; selectStartY = y; return; } }
    commitSelection(); 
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
window.addEventListener("keydown", (e) => { if (e.key === "Escape") { const m = document.getElementById("new-canvas-modal"); if (m && !m.classList.contains("hidden")) { e.preventDefault(); e.stopPropagation(); m.classList.add("hidden"); } } }, true);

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
