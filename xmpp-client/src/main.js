const { app, BrowserWindow, ipcMain, Notification, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

let mainWindow;
let tray = null;
let isQuitting = false;

// Хранилище данных (в реальном приложении использовать БД)
const store = {
  accounts: new Map(),
  contacts: new Map(),
  chats: new Map(),
  settings: {
    notifications: true,
    startOnBoot: false,
    minimizeToTray: true
  }
};

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    icon: path.join(__dirname, '../assets/icon.png'),
    show: false
  });

  mainWindow.loadFile(path.join(__dirname, '../index.html'));
  
  // Показать окно после загрузки
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  // Обработка закрытия окна
  mainWindow.on('close', (e) => {
    if (!isQuitting && store.settings.minimizeToTray) {
      e.preventDefault();
      mainWindow.hide();
      if (process.platform !== 'darwin') {
        mainWindow.setSkipTaskbar(true);
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// Создание иконки в трее
function createTray() {
  const iconPath = path.join(__dirname, '../assets/tray-icon.png');
  tray = new Tray(iconPath || nativeImage.createEmpty());
  
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Показать', click: () => {
      mainWindow.show();
      if (process.platform !== 'darwin') {
        mainWindow.setSkipTaskbar(false);
      }
    }},
    { label: 'Настройки', click: () => {
      mainWindow.webContents.send('open-settings');
      mainWindow.show();
    }},
    { type: 'separator' },
    { label: 'Выход', click: () => {
      isQuitting = true;
      app.quit();
    }}
  ]);

  tray.setToolTip('XMPP Messenger');
  tray.setContextMenu(contextMenu);
  
  tray.on('double-click', () => {
    mainWindow.show();
    if (process.platform !== 'darwin') {
      mainWindow.setSkipTaskbar(false);
    }
  });
}

// IPC обработчики
ipcMain.handle('add-account', async (event, accountData) => {
  const accountId = uuidv4();
  store.accounts.set(accountId, {
    id: accountId,
    jid: accountData.jid,
    password: accountData.password,
    server: accountData.server,
    status: 'available',
    connected: false,
    client: null
  });
  return { success: true, accountId };
});

ipcMain.handle('connect-account', async (event, accountId) => {
  const account = store.accounts.get(accountId);
  if (!account) return { success: false, error: 'Аккаунт не найден' };
  
  // Здесь будет логика подключения через @xmpp/client
  // Для демонстрации просто меняем статус
  account.connected = true;
  account.status = 'available';
  
  return { success: true };
});

ipcMain.handle('disconnect-account', async (event, accountId) => {
  const account = store.accounts.get(accountId);
  if (!account) return { success: false, error: 'Аккаунт не найден' };
  
  account.connected = false;
  account.status = 'unavailable';
  
  return { success: true };
});

ipcMain.handle('send-message', async (event, data) => {
  const { accountId, to, message, type = 'chat' } = data;
  const account = store.accounts.get(accountId);
  
  if (!account || !account.connected) {
    return { success: false, error: 'Не подключено' };
  }
  
  // Отправка сообщения через XMPP
  // client.send(xml('message', { to, type, id: uuidv4() }, xml('body', {}, message)))
  
  return { success: true, messageId: uuidv4() };
});

ipcMain.handle('add-contact', async (event, data) => {
  const { accountId, contactJid, name } = data;
  const contactId = uuidv4();
  
  if (!store.contacts.has(accountId)) {
    store.contacts.set(accountId, []);
  }
  
  const contact = {
    id: contactId,
    jid: contactJid,
    name: name || contactJid,
    status: 'unavailable',
    presence: ''
  };
  
  store.contacts.get(accountId).push(contact);
  return { success: true, contact };
});

ipcMain.handle('get-contacts', async (event, accountId) => {
  return store.contacts.get(accountId) || [];
});

ipcMain.handle('set-status', async (event, data) => {
  const { accountId, status, message } = data;
  const account = store.accounts.get(accountId);
  
  if (!account) return { success: false, error: 'Аккаунт не найден' };
  
  account.status = status;
  account.statusMessage = message;
  
  // Обновление статуса через XMPP
  // client.send(xml('presence', {}, xml('show', {}, status), xml('status', {}, message)))
  
  return { success: true };
});

ipcMain.handle('create-group', async (event, data) => {
  const { accountId, groupName, participants } = data;
  const groupId = uuidv4();
  
  // Создание группы (MUC - Multi-User Chat)
  // roomJid = `${groupName}@conference.${server}`
  
  return { success: true, groupId, roomJid: `${groupName}@conference.example.com` };
});

ipcMain.handle('join-group', async (event, data) => {
  const { accountId, roomJid, nickname } = data;
  
  // Присоединение к группе
  // client.send(xml('presence', { to: `${roomJid}/${nickname}` }))
  
  return { success: true };
});

ipcMain.handle('show-notification', async (event, data) => {
  const { title, body, icon } = data;
  
  if (store.settings.notifications && Notification.isSupported()) {
    const notification = new Notification({
      title,
      body,
      icon: icon || path.join(__dirname, '../assets/icon.png'),
      silent: false
    });
    notification.show();
    
    notification.on('click', () => {
      mainWindow.show();
      mainWindow.focus();
    });
  }
  
  return { success: true };
});

ipcMain.handle('get-settings', async () => {
  return store.settings;
});

ipcMain.handle('save-settings', async (event, newSettings) => {
  store.settings = { ...store.settings, ...newSettings };
  return { success: true };
});

// Регистрация протокола (для открытия ссылок xmpp:)
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('xmpp', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('xmpp');
}

app.whenReady().then(() => {
  createWindow();
  createTray();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

// Обработка глубоких ссылок
app.on('open-url', (event, url) => {
  event.preventDefault();
  if (url.startsWith('xmpp:')) {
    const jid = url.replace('xmpp:', '');
    if (mainWindow) {
      mainWindow.webContents.send('xmpp-link', jid);
      mainWindow.show();
    }
  }
});
