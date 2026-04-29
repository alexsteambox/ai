const { contextBridge, ipcRenderer } = require('electron');

// Безопасный мост между основным процессом и рендерером
contextBridge.exposeInMainWorld('electronAPI', {
  // Управление аккаунтами
  addAccount: (accountData) => ipcRenderer.invoke('add-account', accountData),
  connectAccount: (accountId) => ipcRenderer.invoke('connect-account', accountId),
  disconnectAccount: (accountId) => ipcRenderer.invoke('disconnect-account', accountId),
  
  // Сообщения
  sendMessage: (data) => ipcRenderer.invoke('send-message', data),
  
  // Контакты
  addContact: (data) => ipcRenderer.invoke('add-contact', data),
  getContacts: (accountId) => ipcRenderer.invoke('get-contacts', accountId),
  
  // Статусы
  setStatus: (data) => ipcRenderer.invoke('set-status', data),
  
  // Группы
  createGroup: (data) => ipcRenderer.invoke('create-group', data),
  joinGroup: (data) => ipcRenderer.invoke('join-group', data),
  
  // Уведомления
  showNotification: (data) => ipcRenderer.invoke('show-notification', data),
  
  // Настройки
  getSettings: () => ipcRenderer.invoke('get-settings'),
  saveSettings: (settings) => ipcRenderer.invoke('save-settings', settings),
  
  // Слушатели событий
  onOpenSettings: (callback) => ipcRenderer.on('open-settings', callback),
  onXmppLink: (callback) => ipcRenderer.on('xmpp-link', callback),
  
  // Удаление слушателей
  removeAllListeners: (channel) => ipcRenderer.removeAllListeners(channel)
});
