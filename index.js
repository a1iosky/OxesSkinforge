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
