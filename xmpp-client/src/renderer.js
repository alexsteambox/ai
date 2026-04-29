// Основной скрипт рендерера
class XMPPClient {
  constructor() {
    this.accounts = [];
    this.contacts = [];
    this.currentAccount = null;
    this.currentChat = null;
    this.messages = new Map();
    
    this.initEventListeners();
    this.loadSettings();
    this.renderEmojiPicker();
  }

  // Инициализация обработчиков событий
  initEventListeners() {
    // Кнопки модальных окон
    document.getElementById('addAccountBtn').addEventListener('click', () => this.openModal('accountModal'));
    document.getElementById('addContactBtn').addEventListener('click', () => this.openModal('contactModal'));
    document.getElementById('createGroupBtn').addEventListener('click', () => this.openModal('groupModal'));
    document.getElementById('settingsBtn').addEventListener('click', () => this.openModal('settingsModal'));

    // Закрытие модальных окон
    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.closeModal(e.target.closest('.modal'));
      });
    });

    document.querySelectorAll('.modal-cancel').forEach(btn => {
      btn.addEventListener('click', (e) => {
        this.closeModal(e.target.closest('.modal'));
      });
    });

    // Закрытие по клику вне окна
    document.querySelectorAll('.modal').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          this.closeModal(modal);
        }
      });
    });

    // Формы
    document.getElementById('accountForm').addEventListener('submit', (e) => this.handleAddAccount(e));
    document.getElementById('contactForm').addEventListener('submit', (e) => this.handleAddContact(e));
    document.getElementById('groupForm').addEventListener('submit', (e) => this.handleCreateGroup(e));
    document.getElementById('settingsForm').addEventListener('submit', (e) => this.handleSaveSettings(e));

    // Отправка сообщения
    document.getElementById('sendBtn').addEventListener('click', () => this.sendMessage());
    document.getElementById('messageInput').addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        this.sendMessage();
      }
    });

    // Эмодзи
    document.getElementById('emojiBtn').addEventListener('click', () => this.toggleEmojiPicker());
    
    // Поиск контактов
    document.getElementById('contactSearch').addEventListener('input', (e) => this.filterContacts(e.target.value));

    // Слушатели от основного процесса
    if (window.electronAPI) {
      window.electronAPI.onOpenSettings(() => {
        this.openModal('settingsModal');
      });

      window.electronAPI.onXmppLink((event, jid) => {
        this.handleXmppLink(jid);
      });
    }
  }

  // Модальные окна
  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('active');
      
      // Загрузка настроек если это модальное окно настроек
      if (modalId === 'settingsModal') {
        this.loadSettingsToForm();
      }
    }
  }

  closeModal(modal) {
    if (modal) {
      modal.classList.remove('active');
    }
  }

  // Добавление аккаунта
  async handleAddAccount(e) {
    e.preventDefault();
    
    const jid = document.getElementById('accountJid').value;
    const password = document.getElementById('accountPassword').value;
    const server = document.getElementById('accountServer').value;

    try {
      const result = await window.electronAPI.addAccount({ jid, password, server });
      
      if (result.success) {
        this.accounts.push({
          id: result.accountId,
          jid,
          server,
          connected: false
        });
        
        this.renderAccountsList();
        this.closeModal(document.getElementById('accountModal'));
        document.getElementById('accountForm').reset();
        
        // Автоматическое подключение
        this.connectAccount(result.accountId);
        
        // Показать уведомление
        await window.electronAPI.showNotification({
          title: 'Аккаунт добавлен',
          body: `Аккаунт ${jid} успешно добавлен`
        });
      }
    } catch (error) {
      console.error('Ошибка добавления аккаунта:', error);
      alert('Ошибка при добавлении аккаунта');
    }
  }

  // Подключение к аккаунту
  async connectAccount(accountId) {
    try {
      const result = await window.electronAPI.connectAccount(accountId);
      
      if (result.success) {
        const account = this.accounts.find(a => a.id === accountId);
        if (account) {
          account.connected = true;
          this.renderAccountsList();
        }
        
        // Загрузка контактов
        await this.loadContacts(accountId);
      }
    } catch (error) {
      console.error('Ошибка подключения:', error);
    }
  }

  // Отключение от аккаунта
  async disconnectAccount(accountId) {
    try {
      const result = await window.electronAPI.disconnectAccount(accountId);
      
      if (result.success) {
        const account = this.accounts.find(a => a.id === accountId);
        if (account) {
          account.connected = false;
          this.renderAccountsList();
        }
      }
    } catch (error) {
      console.error('Ошибка отключения:', error);
    }
  }

  // Рендеринг списка аккаунтов
  renderAccountsList() {
    const container = document.getElementById('accountsList');
    if (!container) return;

    container.innerHTML = '';

    this.accounts.forEach(account => {
      const item = document.createElement('div');
      item.className = `account-item ${this.currentAccount === account.id ? 'active' : ''}`;
      item.innerHTML = `
        <div class="avatar small">${account.jid.charAt(0).toUpperCase()}</div>
        <div class="contact-info">
          <div class="contact-name">${account.jid}</div>
          <div class="contact-status">${account.connected ? '🟢 Онлайн' : '⚪ Офлайн'}</div>
        </div>
      `;
      
      item.addEventListener('click', () => {
        this.selectAccount(account.id);
      });
      
      // Контекстное меню для отключения
      item.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        if (account.connected) {
          this.disconnectAccount(account.id);
        }
      });

      container.appendChild(item);
    });
  }

  // Выбор аккаунта
  selectAccount(accountId) {
    this.currentAccount = accountId;
    this.renderAccountsList();
  }

  // Загрузка контактов
  async loadContacts(accountId) {
    try {
      const contacts = await window.electronAPI.getContacts(accountId);
      this.contacts = contacts;
      this.renderContactsList();
    } catch (error) {
      console.error('Ошибка загрузки контактов:', error);
    }
  }

  // Добавление контакта
  async handleAddContact(e) {
    e.preventDefault();
    
    if (!this.currentAccount) {
      alert('Сначала выберите аккаунт');
      return;
    }

    const contactJid = document.getElementById('contactJid').value;
    const contactName = document.getElementById('contactName').value;

    try {
      const result = await window.electronAPI.addContact({
        accountId: this.currentAccount,
        contactJid,
        name: contactName
      });

      if (result.success) {
        this.contacts.push(result.contact);
        this.renderContactsList();
        this.closeModal(document.getElementById('contactModal'));
        document.getElementById('contactForm').reset();
      }
    } catch (error) {
      console.error('Ошибка добавления контакта:', error);
      alert('Ошибка при добавлении контакта');
    }
  }

  // Рендеринг списка контактов
  renderContactsList() {
    const container = document.getElementById('contactsList');
    if (!container) return;

    container.innerHTML = '';

    this.contacts.forEach(contact => {
      const item = document.createElement('div');
      item.className = `contact-item ${this.currentChat === contact.id ? 'active' : ''}`;
      item.innerHTML = `
        <div class="avatar small">${contact.name.charAt(0).toUpperCase()}</div>
        <div class="contact-info">
          <div class="contact-name">${contact.name}</div>
          <div class="contact-status">${this.getStatusText(contact.status)}</div>
        </div>
      `;
      
      item.addEventListener('click', () => {
        this.selectChat(contact);
      });

      container.appendChild(item);
    });
  }

  // Фильтрация контактов
  filterContacts(query) {
    const items = document.querySelectorAll('.contact-item');
    query = query.toLowerCase();

    items.forEach(item => {
      const name = item.querySelector('.contact-name').textContent.toLowerCase();
      if (name.includes(query)) {
        item.style.display = 'flex';
      } else {
        item.style.display = 'none';
      }
    });
  }

  // Выбор чата
  selectChat(contact) {
    this.currentChat = contact.id;
    
    // Обновление заголовка
    document.getElementById('chatTitle').textContent = contact.name;
    document.getElementById('chatStatus').className = `status-indicator ${contact.status}`;
    
    // Активация поля ввода
    document.getElementById('messageInput').disabled = false;
    document.getElementById('sendBtn').disabled = false;
    
    // Скрытие приветствия
    document.getElementById('welcomeMessage').style.display = 'none';
    
    // Загрузка сообщений
    this.loadMessages(contact.id);
    
    // Обновление списка
    this.renderContactsList();
  }

  // Загрузка сообщений
  loadMessages(chatId) {
    const messages = this.messages.get(chatId) || [];
    this.renderMessages(messages);
  }

  // Рендеринг сообщений
  renderMessages(messages) {
    const container = document.getElementById('messagesList');
    if (!container) return;

    container.innerHTML = '';

    messages.forEach(msg => {
      const div = document.createElement('div');
      div.className = `message ${msg.incoming ? 'incoming' : 'outgoing'}`;
      div.innerHTML = `
        <div class="message-text">${this.escapeHtml(msg.text)}</div>
        <div class="message-meta">${this.formatTime(msg.timestamp)}</div>
      `;
      container.appendChild(div);
    });

    // Прокрутка вниз
    const messagesContainer = document.getElementById('messagesContainer');
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  // Отправка сообщения
  async sendMessage() {
    const input = document.getElementById('messageInput');
    const text = input.value.trim();

    if (!text || !this.currentAccount || !this.currentChat) return;

    try {
      const contact = this.contacts.find(c => c.id === this.currentChat);
      
      const result = await window.electronAPI.sendMessage({
        accountId: this.currentAccount,
        to: contact.jid,
        message: text,
        type: 'chat'
      });

      if (result.success) {
        // Добавление сообщения в локальное хранилище
        if (!this.messages.has(this.currentChat)) {
          this.messages.set(this.currentChat, []);
        }

        this.messages.get(this.currentChat).push({
          id: result.messageId,
          text,
          incoming: false,
          timestamp: Date.now()
        });

        this.renderMessages(this.messages.get(this.currentChat));
        input.value = '';
        
        // Закрытие эмодзи пикера
        this.closeEmojiPicker();
      }
    } catch (error) {
      console.error('Ошибка отправки сообщения:', error);
      alert('Ошибка при отправке сообщения');
    }
  }

  // Создание группы
  async handleCreateGroup(e) {
    e.preventDefault();
    
    if (!this.currentAccount) {
      alert('Сначала выберите аккаунт');
      return;
    }

    const groupName = document.getElementById('groupName').value;
    const participantsText = document.getElementById('groupParticipants').value;
    const participants = participantsText.split(',').map(p => p.trim()).filter(p => p);

    try {
      const result = await window.electronAPI.createGroup({
        accountId: this.currentAccount,
        groupName,
        participants
      });

      if (result.success) {
        // Добавление группы в контакты
        this.contacts.push({
          id: result.groupId,
          jid: result.roomJid,
          name: groupName,
          status: 'available',
          isGroup: true
        });
        
        this.renderContactsList();
        this.closeModal(document.getElementById('groupModal'));
        document.getElementById('groupForm').reset();
        
        // Присоединение к группе
        await window.electronAPI.joinGroup({
          accountId: this.currentAccount,
          roomJid: result.roomJid,
          nickname: this.currentAccount
        });
      }
    } catch (error) {
      console.error('Ошибка создания группы:', error);
      alert('Ошибка при создании группы');
    }
  }

  // Настройки
  async loadSettings() {
    try {
      const settings = await window.electronAPI.getSettings();
      this.settings = settings;
    } catch (error) {
      console.error('Ошибка загрузки настроек:', error);
      this.settings = {
        notifications: true,
        minimizeToTray: true,
        startOnBoot: false
      };
    }
  }

  loadSettingsToForm() {
    document.getElementById('notificationsEnabled').checked = this.settings.notifications;
    document.getElementById('minimizeToTray').checked = this.settings.minimizeToTray;
    document.getElementById('startOnBoot').checked = this.settings.startOnBoot;
  }

  async handleSaveSettings(e) {
    e.preventDefault();

    const newSettings = {
      notifications: document.getElementById('notificationsEnabled').checked,
      minimizeToTray: document.getElementById('minimizeToTray').checked,
      startOnBoot: document.getElementById('startOnBoot').checked
    };

    try {
      const result = await window.electronAPI.saveSettings(newSettings);
      
      if (result.success) {
        this.settings = newSettings;
        this.closeModal(document.getElementById('settingsModal'));
      }
    } catch (error) {
      console.error('Ошибка сохранения настроек:', error);
    }
  }

  // Эмодзи
  renderEmojiPicker() {
    const emojiGrid = document.getElementById('emojiGrid');
    if (!emojiGrid) return;

    const emojis = [
      '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
      '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩',
      '😘', '😗', '☺️', '😚', '😙', '🥲', '😋', '😛',
      '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔',
      '🤐', '🤨', '😐', '😑', '😶', '😏', '😒', '🙄',
      '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷',
      '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶', '🥴',
      '😵', '🤯', '🤠', '🥳', '🥸', '😎', '🤓', '🧐'
    ];

    emojis.forEach(emoji => {
      const span = document.createElement('span');
      span.className = 'emoji-item';
      span.textContent = emoji;
      span.addEventListener('click', () => this.insertEmoji(emoji));
      emojiGrid.appendChild(span);
    });
  }

  toggleEmojiPicker() {
    const picker = document.getElementById('emojiPicker');
    picker.classList.toggle('active');
  }

  closeEmojiPicker() {
    const picker = document.getElementById('emojiPicker');
    picker.classList.remove('active');
  }

  insertEmoji(emoji) {
    const input = document.getElementById('messageInput');
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const text = input.value;
    
    input.value = text.substring(0, start) + emoji + text.substring(end);
    input.selectionStart = input.selectionEnd = start + emoji.length;
    input.focus();
  }

  // Обработка xmpp: ссылок
  handleXmppLink(jid) {
    // Автоматическое добавление контакта из ссылки
    document.getElementById('contactJid').value = jid;
    this.openModal('contactModal');
  }

  // Утилиты
  getStatusText(status) {
    const statusMap = {
      'available': '🟢 Онлайн',
      'away': '🟡 Нет на месте',
      'xa': '🟡 Отошёл',
      'dnd': '🔴 Не беспокоить',
      'unavailable': '⚪ Офлайн'
    };
    return statusMap[status] || status;
  }

  formatTime(timestamp) {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }
}

// Инициализация приложения
document.addEventListener('DOMContentLoaded', () => {
  window.xmppClient = new XMPPClient();
});
