const { app, BrowserWindow, Menu, dialog, ipcMain, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');
const net = require('net');
const crypto = require('crypto');
const os = require('os');

const RESIMLER = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif'];
/** Komut satırından / "Birlikte aç" ile gelen resimler */
const resimler = (argv, cwd) => argv.slice(1).filter(a => !a.startsWith('-') && RESIMLER.includes(path.extname(a).slice(1).toLowerCase())).map(a => path.resolve(cwd, a)).filter(a => fs.existsSync(a));

let win = null;
let kapanabilir = false;

function createWindow() {
    win = new BrowserWindow({
        width: 1280, height: 760, minWidth: 1040, minHeight: 640,
        title: 'OxeS SkinForge', backgroundColor: '#0f1016',
        icon: path.join(__dirname, 'icons/oxes_logo.png'),
        autoHideMenuBar: true,
        webPreferences: { nodeIntegration: true, contextIsolation: false }
    });
    win.loadFile('index.html');

    // Pencere yalnız uygulamanın kendi sayfasını gösterir
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });

    // Kapatırken önce arayüz kaydedilmemiş sekmeleri sorar. Arayüz çöktüyse pencere yine kapanır.
    win.on('close', e => {
        if (kapanabilir || win.webContents.isCrashed()) return;
        e.preventDefault();
        win.webContents.send('request-app-close');
    });
    win.on('closed', () => { win = null; });
}

function setupAutoUpdater() {
    if (!app.isPackaged) return;
    autoUpdater.on('update-downloaded', async info => {
        if (!win) return;
        const { response } = await dialog.showMessageBox(win, {
            type: 'info', title: 'Güncelleme Hazır',
            message: `OxeS SkinForge v${info.version} indirildi.`,
            detail: 'Şimdi yeniden başlatılsın mı? Kaydetmediğin çizimler açılışta geri gelir.',
            buttons: ['Yeniden Başlat ve Kur', 'Daha Sonra'], defaultId: 0, cancelId: 1
        });
        if (response === 0) { kapanabilir = true; autoUpdater.quitAndInstall(); }
    });
    autoUpdater.on('error', err => console.error('Güncelleme hatası:', err.message));
    autoUpdater.checkForUpdates().catch(() => {});
}

app.setName('OxesSkinforge');
// İkinci kez açılırsa yeni pencere yerine açık olan öne gelir
if (!app.requestSingleInstanceLock()) app.quit();
else {
    app.on('second-instance', (_e, argv, cwd) => {
        if (!win) return;
        if (win.isMinimized()) win.restore();
        win.focus();
        const l = resimler(argv, cwd);
        if (l.length) win.webContents.send('open-files', l);
    });
    app.whenReady().then(() => {
        Menu.setApplicationMenu(null);     // menü tuşları (Ctrl+W, Ctrl+R) sekmelerin tuşlarını ezmesin
        createWindow();
        setupAutoUpdater();
    });
}
app.on('window-all-closed', () => app.quit());

// --- DOSYA VE UYARI PENCERELERİ ---
ipcMain.on('get-app-version', e => { e.returnValue = app.getVersion(); });
ipcMain.handle('start-files', () => resimler(process.argv, process.cwd()));

ipcMain.handle('open-file-dialog', async (_event, baslik) => {
    const { filePaths } = await dialog.showOpenDialog(win, { title: baslik, properties: ['openFile', 'multiSelections'], filters: [{ name: 'Skin / PNG', extensions: RESIMLER }] });
    return filePaths;
});
ipcMain.handle('save-file-dialog', async (_event, { baslik, ad }) => {
    const { filePath } = await dialog.showSaveDialog(win, { title: baslik, defaultPath: ad, filters: [{ name: 'PNG', extensions: ['png'] }] });
    return filePath;
});
ipcMain.handle('save-file-data', (_event, filePath, dataUrl) => {
    try {
        fs.writeFileSync(filePath, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
        return true;
    } catch (err) {
        console.error('Kaydetme hatası:', err.message);
        return false;
    }
});
/** 0: kaydet, 1: kaydetme, 2: vazgeç */
ipcMain.handle('show-unsaved-warning', async (_event, { baslik, mesaj, dugmeler }) => {
    const { response } = await dialog.showMessageBox(win, { type: 'warning', title: baslik, message: mesaj, buttons: dugmeler, defaultId: 0, cancelId: 2 });
    return response;
});
ipcMain.on('confirm-app-close', () => { kapanabilir = true; app.quit(); });

// --- DISCORD RICH PRESENCE ---

// Discord Developer Portal -> General Information -> Application ID
const DISCORD_CLIENT_ID = process.env.OXES_DISCORD_CLIENT_ID || '1576946110268842057';

const DiscordPresence = (() => {
    let socket = null;
    let connected = false;
    let connecting = false;
    let reconnectTimer = null;
    let rxBuf = Buffer.alloc(0);
    let startTimestamp = Math.floor(Date.now() / 1000);
    let currentDetails = 'Piksel düzenleniyor';
    let currentState = 'OxesSkinforge';
    let acik = false;

    function getIpcPaths() {
        if (process.platform === 'win32') {
            return Array.from({ length: 10 }, (_, i) => `\\\\?\\pipe\\discord-ipc-${i}`);
        }
        const candidates = [];
        const baseDirs = [
            process.env.XDG_RUNTIME_DIR,
            `/run/user/${typeof process.getuid === 'function' ? process.getuid() : 1000}`,
            process.env.TMPDIR,
            os.tmpdir(),
            '/tmp'
        ].filter(Boolean);

        for (const dir of [...new Set(baseDirs)]) {
            for (let i = 0; i < 10; i++) {
                candidates.push(path.join(dir, `discord-ipc-${i}`));
            }
        }
        return [...new Set(candidates)];
    }

    function sendPacket(op, payload) {
        if (!socket || socket.destroyed || !socket.writable) return;
        try {
            const json = Buffer.from(JSON.stringify(payload), 'utf8');
            const header = Buffer.alloc(8);
            header.writeInt32LE(op, 0);
            header.writeUInt32LE(json.length, 4);
            socket.write(Buffer.concat([header, json]));
        } catch (err) {
            console.error('[Discord RPC] Paket gonderim hatasi:', err.message);
        }
    }

    function sendActivity() {
        if (!connected || !socket || socket.destroyed) return;
        const nonce = crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
        sendPacket(1, {
            cmd: 'SET_ACTIVITY',
            args: {
                pid: process.pid,
                activity: {
                    details: currentDetails,
                    state: currentState,
                    timestamps: { start: startTimestamp }
                }
            },
            nonce
        });
    }

    function handlePacket(op, dataStr) {
        if (op === 2) {
            connected = true;
            console.log('[Discord RPC] Baglandi (op=2) -> OxesSkinforge');
            sendActivity();
            return;
        }
        if (op === 3) {
            try {
                const parsed = JSON.parse(dataStr);
                sendPacket(4, parsed);
            } catch (_) {
                sendPacket(4, {});
            }
            return;
        }
        if (op === 1) {
            try {
                const msg = JSON.parse(dataStr);
                if (msg && msg.cmd === 'DISPATCH' && msg.evt === 'READY') {
                    connected = true;
                    console.log('[Discord RPC] DISPATCH READY alindi -> OxesSkinforge');
                    sendActivity();
                    return;
                }
                if (msg && msg.evt === 'ERROR') {
                    console.error('[Discord RPC] Discord hata dondurdu:', JSON.stringify(msg.data));
                }
            } catch (_) {}
        }
    }

    function onSocketData(chunk) {
        if (!chunk || !chunk.length) return;
        rxBuf = Buffer.concat([rxBuf, chunk]);

        while (rxBuf.length >= 8) {
            const op = rxBuf.readInt32LE(0);
            const len = rxBuf.readInt32LE(4);
            if (len < 0 || len > 10 * 1024 * 1024) {
                rxBuf = Buffer.alloc(0);
                break;
            }
            if (rxBuf.length < 8 + len) break;
            const body = rxBuf.subarray(8, 8 + len).toString('utf8');
            rxBuf = rxBuf.subarray(8 + len);
            handlePacket(op, body);
        }
    }

    function cleanupSocket() {
        connecting = false;
        connected = false;
        rxBuf = Buffer.alloc(0);
        if (socket) {
            try { socket.removeAllListeners(); } catch (_) {}
            try { socket.destroy(); } catch (_) {}
            socket = null;
        }
    }

    function scheduleReconnect() {
        if (reconnectTimer || !acik) return;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectNext(0);
        }, 6000);
    }

    function connectNext(idx) {
        if (!acik || connected || connecting) return;
        const paths = getIpcPaths();
        if (idx >= paths.length) {
            scheduleReconnect();
            return;
        }

        const targetPath = paths[idx];
        if (process.platform !== 'win32' && !fs.existsSync(targetPath)) {
            connectNext(idx + 1);
            return;
        }

        connecting = true;
        const sock = net.createConnection(targetPath);
        socket = sock;
        sock.setTimeout(2500);

        sock.once('connect', () => {
            sock.setTimeout(0);
            connecting = false;
            sendPacket(0, { v: 1, client_id: DISCORD_CLIENT_ID });
        });

        sock.on('data', onSocketData);

        sock.once('timeout', () => {
            cleanupSocket();
            connectNext(idx + 1);
        });

        sock.once('error', () => {
            cleanupSocket();
            connectNext(idx + 1);
        });

        sock.once('close', () => {
            const wasConnected = connected;
            cleanupSocket();
            if (wasConnected) scheduleReconnect();
        });
    }

    function start() {
        if (acik) return;
        acik = true;
        startTimestamp = Math.floor(Date.now() / 1000);
        connectNext(0);
    }

    function updateActivity(details, stateText) {
        if (typeof details === 'string' && details.trim()) currentDetails = details.trim();
        if (typeof stateText === 'string' && stateText.trim()) currentState = stateText.trim();
        sendActivity();
    }

    function stop() {
        acik = false;
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        cleanupSocket();
    }

    return { start, updateActivity, stop };
})();

// Ayarlar » Discord'da göster
ipcMain.on('discord-presence-enabled', (_event, on) => on ? DiscordPresence.start() : DiscordPresence.stop());

ipcMain.on('discord-presence-update', (_event, payload) => {
    if (payload) DiscordPresence.updateActivity(payload.details, payload.state);
});

app.on('before-quit', () => DiscordPresence.stop());
