const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const path = require('path');
const fs = require('fs');

let win;
let isForceQuit = false;

function createWindow () {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 1000,
    minHeight: 600,
    title: "OxeS SkinForge",
    title: 'OxesSkinforge',
    icon: path.join(__dirname, 'icons/oxes_logo.png'), // YENİ: UYGULAMA LOGOSU!
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false
    }
  });

  win.loadFile('index.html');

  // X (Kapat) tuşuna basıldığında programın anında kapanmasını durdurur, arayüze sorar.
  win.on('close', (e) => {
    if (!isForceQuit) {
      e.preventDefault(); 
      win.webContents.send('request-app-close'); 
    }
  });
}


function setupAutoUpdater() {
  if (!app.isPackaged) return;

  autoUpdater.on('update-downloaded', async (info) => {
    if (!win) return;
    const { response } = await dialog.showMessageBox(win, {
      type: 'info',
      title: 'Güncelleme Hazır',
      message: `OxeS SkinForge v${info.version} indirildi.`,
      detail: 'Güncellemeyi tamamlamak için uygulama yeniden başlatılsın mı?',
      buttons: ['Yeniden Başlat ve Kur', 'Daha Sonra'],
      defaultId: 0,
      cancelId: 1
    });
    if (response === 0) {
      isForceQuit = true;
      autoUpdater.quitAndInstall();
    }
  });

  autoUpdater.checkForUpdatesAndNotify().catch((err) => {
    console.error("Güncelleme kontrol hatası:", err);
  });
}

app.setName('OxesSkinforge');
app.whenReady().then(() => {
  createWindow();
  setupAutoUpdater();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

// --- DOSYA KAYDETME VE UYARI SİSTEMİ (IPC) ---

// Yeni bir dosya için "Farklı Kaydet" penceresi açar
ipcMain.handle('save-file-dialog', async (event, defaultName) => {
    const { filePath } = await dialog.showSaveDialog(win, {
        title: 'Skini Kaydet',
        defaultPath: defaultName.replace(/\*/g, '').trim() || 'skin.png',
        filters: [{ name: 'PNG Resim', extensions: ['png'] }]
    });
    return filePath;
});

// Veriyi doğrudan diskin üzerine yazar
ipcMain.handle('save-file-data', async (event, filePath, base64Data) => {
    try {
        const base64Image = base64Data.replace(/^data:image\/png;base64,/, "");
        fs.writeFileSync(filePath, base64Image, 'base64');
        return true;
    } catch (err) {
        console.error("Kaydetme hatası:", err);
        return false;
    }
});

// Kaydedilmemiş dosya kapatılırken çıkan o meşhur uyarı penceresi
ipcMain.handle('show-unsaved-warning', async (event, tabName) => {
    const cleanName = tabName.replace(/\*/g, '').trim();
    const { response } = await dialog.showMessageBox(win, {
        type: 'warning',
        title: 'Kaydedilmemiş Değişiklikler',
        message: `"${cleanName}" dosyasında kaydedilmemiş değişiklikler var.\nÇıkmadan önce kaydetmek ister misiniz?`,
        buttons: ['Kaydet', 'Kaydetme', 'İptal'],
        defaultId: 0,
        cancelId: 2
    });
    return response; // 0: Kaydet, 1: Kaydetme, 2: İptal
});

// Arayüz "Bütün sekmeler temiz, artık kapanabilirsin" dediğinde çalışır
ipcMain.on('confirm-app-close', () => {
    isForceQuit = true;
    app.quit();
});
const { ipcMain: _ipcMain, app: _app } = require("electron");
_ipcMain.on("get-app-version", (e) => { e.returnValue = _app.getVersion(); });

// --- DISCORD RICH PRESENCE ---
const net = require('net');
const crypto = require('crypto');
const os = require('os');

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
        if (reconnectTimer) return;
        reconnectTimer = setTimeout(() => {
            reconnectTimer = null;
            connectNext(0);
        }, 6000);
    }

    function connectNext(idx) {
        if (connected || connecting) return;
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
        startTimestamp = Math.floor(Date.now() / 1000);
        connectNext(0);
    }

    function updateActivity(details, stateText) {
        if (typeof details === 'string' && details.trim()) currentDetails = details.trim();
        if (typeof stateText === 'string' && stateText.trim()) currentState = stateText.trim();
        sendActivity();
    }

    function stop() {
        if (reconnectTimer) {
            clearTimeout(reconnectTimer);
            reconnectTimer = null;
        }
        if (connected && socket && !socket.destroyed) {
            sendPacket(1, {
                cmd: 'SET_ACTIVITY',
                args: { pid: process.pid, activity: null },
                nonce: `${Date.now()}-clear`
            });
        }
        cleanupSocket();
    }

    return { start, updateActivity, stop };
})();

app.whenReady().then(() => {
    DiscordPresence.start();
});

ipcMain.on('discord-presence-update', (_event, payload) => {
    if (!payload) return;
    DiscordPresence.updateActivity(payload.details, payload.state);
});

app.on('before-quit', () => {
    DiscordPresence.stop();
});

