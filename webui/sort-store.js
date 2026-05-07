import { createStore } from "/js/AlpineStore.js";
import { callJsonApi } from "/js/api.js";

const LOCALE = undefined;

const DEBUG = false;

const log = (...args) => {
  if (!DEBUG) return;
  const t = new Date().toLocaleTimeString(LOCALE);
  console.log(`[${t}] [chat_sort_recent]`, ...args);
};

const error = (...args) => {
  const t = new Date().toLocaleTimeString(LOCALE);
  console.error(`[${t}] [chat_sort_recent]`, ...args);
};

log("sort-store.js loaded");

const model = {
  lastInputTimes: {},
  _patched: false,
  _initialized: false,
  _resortTimer: null,
  _pollInterval: null,
  _sortMode: 'last_modified', // 'last_modified' or 'created'
  _sortDisabled: false,
  _dropdown: null,
  _buttonSetup: false,

  async init() {
    log("init()");
    if (this._initialized) {
      log("already initialized, skip");
      return;
    }
    this._initialized = true;

    // Load saved sort mode
    this._sortMode = localStorage.getItem('chat_sort_recent_mode') || 'last_modified';
    this._sortDisabled = this._sortMode === 'created';
    log("Init with sort mode:", this._sortMode, "disabled:", this._sortDisabled);

    await this.fetchTimes();
    this._patchApplyContexts();
    this._setupInputDetection();

    // Setup button after DOM ready
    setTimeout(() => this._setupSortButton(), 1000);
  },

  async fetchTimes() {
    try {
      const res = await callJsonApi("/plugins/chat_sort_recent/get_last_input_times", {});
      if (res?.ok) {
        this.lastInputTimes = res.times || {};
        log("Loaded", Object.keys(this.lastInputTimes).length, "lastInputTimes");
      }
    } catch (e) {
      error("fetchTimes failed:", e);
    }
  },

  async updateTime(chatId) {
    log("updateTime(", chatId, ")");
    try {
      await callJsonApi("/plugins/chat_sort_recent/update_last_input", {
        chat_id: chatId,
      });
      this.lastInputTimes = {
        ...this.lastInputTimes,
        [chatId]: Date.now() / 1000,
      };
      this._scheduleResort();
    } catch (e) {
      error("updateTime failed:", e);
    }
  },

  _getSortKey(context) {
    if (this.lastInputTimes[context.id]) {
      return this.lastInputTimes[context.id];
    }
    if (context.created_at) {
      const ts = new Date(context.created_at).getTime() / 1000;
      return ts;
    }
    return 0;
  },

  _sortContexts(contexts) {
    const self = this;
    return [...contexts].sort((a, b) => {
      return self._getSortKey(b) - self._getSortKey(a);
    });
  },

  _patchApplyContexts() {
    if (this._patched) return;
    const chatsStore = Alpine.store("chats");
    if (!chatsStore) {
      error("chatsStore not found!");
      return;
    }

    const original = chatsStore.applyContexts.bind(chatsStore);
    chatsStore.applyContexts._original = original;
    const self = this;
    let callCount = 0;

    chatsStore.applyContexts = function (contextsList) {
      // Log only every 50th call to reduce noise
      if (callCount % 50 === 0) {
        log("applyContexts x", callCount);
      }
      callCount++;

      if (self._sortDisabled) {
        // Pass through without sorting (native order)
        original(contextsList);
        return;
      }

      const sorted = self._sortContexts(contextsList);
      original(sorted);
    };

    this._patched = true;
    log("applyContexts patched OK");
  },

  _scheduleResort() {
    if (this._resortTimer) clearTimeout(this._resortTimer);
    // Debounce 500ms to prevent memory issues
    this._resortTimer = setTimeout(() => this._doResort(), 500);
  },

  _doResort() {
    if (this._sortDisabled) return;

    const chatsStore = Alpine.store("chats");
    if (!chatsStore) return;

    const sorted = [...chatsStore.contexts].sort((a, b) => {
      return this._getSortKey(b) - this._getSortKey(a);
    });

    const topId = sorted[0]?.id;
    const topName = sorted[0]?.name;
    log("_resort done, top:", topId, "(", topName, ")");
    chatsStore.contexts = sorted;

    // Auto-scroll chat list to top so the moved chat is visible
    this._scrollToListTop();
  },

  _scrollToListTop() {
    const list = document.querySelector(".chats-config-list");
    if (!list) return;

    // Only scroll if list is scrollable and not already at top
    if (list.scrollTop > 0) {
      list.scrollTo({ top: 0, behavior: 'smooth' });
      log("Scrolled chat list to top");
    }
  },

  _setupInputDetection() {
    log("_setupInputDetection()");
    const self = this;

    // Detect message sent - poll every 3s, but store interval ID for cleanup
    let lastMsgCount = 0;
    let lastChatId = null;

    this._pollInterval = setInterval(() => {
      const chatsStore = Alpine.store("chats");
      if (!chatsStore?.selected) return;
      const context = chatsStore.contexts.find(c => c.id === chatsStore.selected);
      if (!context) return;
      const msgCount = context.log?.length || 0;
      if (msgCount > lastMsgCount && chatsStore.selected === lastChatId && lastMsgCount > 0) {
        log("New message detected in", chatsStore.selected);
        self.updateTime(chatsStore.selected);
      }
      lastMsgCount = msgCount;
      lastChatId = chatsStore.selected;
    }, 3000);

    // Also detect Enter key as immediate trigger (with debounce)
    let enterTimer = null;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        const textarea = document.activeElement;
        if (textarea?.tagName === "TEXTAREA") {
          const chatsStore = Alpine.store("chats");
          if (chatsStore?.selected) {
            if (enterTimer) clearTimeout(enterTimer);
            enterTimer = setTimeout(() => {
              log("Enter pressed, updating time for", chatsStore.selected);
              self.updateTime(chatsStore.selected);
            }, 500);
          }
        }
      }
    });

    // Cleanup on page unload to prevent memory leak
    window.addEventListener('beforeunload', () => {
      if (self._pollInterval) {
        clearInterval(self._pollInterval);
        self._pollInterval = null;
        log("Cleaned up poll interval");
      }
      if (self._resortTimer) {
        clearTimeout(self._resortTimer);
        self._resortTimer = null;
      }
    });
  },

  // ---------- Sort Button & Dropdown ----------

  _setupSortButton() {
    if (this._buttonSetup) return;
    const self = this;

    // Find the Chats section header row
    const section = document.querySelector("#chats-section .section-header-row");
    if (!section) {
      setTimeout(() => this._setupSortButton(), 500);
      return;
    }

    this._buttonSetup = true;
    log("Setting up sort button");

    // Find existing actions container (could be .pcv-header-actions or similar)
    let actionsDiv = section.querySelector(".pcv-header-actions, .sort-header-actions");
    if (!actionsDiv) {
      // Create a new actions div, style like other action containers
      actionsDiv = document.createElement("div");
      actionsDiv.className = "sort-header-actions";
      actionsDiv.style.cssText = "display: flex; align-items: center; gap: 4px; margin-left: auto;";
      // Insert after the h3 title
      const h3 = section.querySelector("h3");
      if (h3 && h3.nextSibling) {
        section.insertBefore(actionsDiv, h3.nextSibling);
      } else {
        section.appendChild(actionsDiv);
      }
    }

    // Create toggle button
    const btn = document.createElement("button");
    btn.className = "btn-icon-action chat-list-action-btn sort-toggle-btn";
    btn.title = "Sort mode";
    btn.style.cssText = "margin-left: 4px;";
    this._updateButtonIcon(btn);
    btn.onclick = (e) => {
      e.stopPropagation();
      self._toggleDropdown();
    };

    actionsDiv.appendChild(btn);
    this._sortButton = btn;

    // Create dropdown (append to actionsDiv)
    this._createDropdown(actionsDiv);
  },

  _updateButtonIcon(btn) {
    if (!btn) btn = this._sortButton;
    if (!btn) return;
    let icon = btn.querySelector(".material-symbols-outlined");
    if (!icon) {
      icon = document.createElement("span");
      icon.className = "material-symbols-outlined";
      btn.appendChild(icon);
    }
    // Always use 'sort' outline icon as requested
    icon.textContent = 'sort';
  },

  _createDropdown(parent) {
    const self = this;
    const dropdown = document.createElement("div");
    dropdown.className = "sort-dropdown";
    dropdown.style.cssText = `
      position: absolute;
      top: 100%;
      right: 0;
      background: var(--color-panel, #2d2d2d);
      border: 1px solid var(--color-border, #444);
      border-radius: 4px;
      padding: 4px 0;
      min-width: 180px;
      z-index: 1000;
      display: none;
      box-shadow: 0 2px 8px rgba(0,0,0,0.3);
    `;

    const options = [
      { key: 'last_modified', label: 'Last Modified' },
      { key: 'created', label: 'Created Date' }
    ];

    options.forEach(opt => {
      const div = document.createElement("div");
      div.textContent = opt.label;
      div.dataset.sortKey = opt.key;
      div.style.cssText = `
        padding: 8px 12px;
        cursor: pointer;
        font-size: var(--font-size-small, 12px);
        color: var(--color-text, #eee);
        display: flex;
        align-items: center;
        gap: 8px;
      `;
      // Highlight current mode
      if (opt.key === this._sortMode) {
        div.style.fontWeight = 'bold';
        div.style.background = 'var(--color-hover, #444)';
      }
      div.onmouseenter = () => {
        if (opt.key !== self._sortMode) {
          div.style.background = 'var(--color-hover, #444)';
        }
      };
      div.onmouseleave = () => {
        if (opt.key !== self._sortMode) {
          div.style.background = 'transparent';
        } else {
          div.style.background = 'var(--color-hover, #444)';
        }
      };
      div.onclick = () => self._selectSortMode(opt.key);
      dropdown.appendChild(div);
    });

    parent.style.position = 'relative';
    parent.appendChild(dropdown);
    this._dropdown = dropdown;

    // Close dropdown on click outside
    document.addEventListener('click', (e) => {
      if (dropdown.style.display === 'block' && !dropdown.contains(e.target) && !this._sortButton?.contains(e.target)) {
        dropdown.style.display = 'none';
      }
    });
  },

  _toggleDropdown() {
    if (!this._dropdown) return;
    if (this._dropdown.style.display === 'block') {
      this._dropdown.style.display = 'none';
    } else {
      this._dropdown.style.display = 'block';
    }
  },

  _selectSortMode(mode) {
    log("Selecting sort mode:", mode);
    this._sortMode = mode;
    localStorage.setItem('chat_sort_recent_mode', mode);
    if (this._dropdown) this._dropdown.style.display = 'none';

    // Update button icon
    this._updateButtonIcon();
    // Update dropdown highlight
    this._updateDropdownHighlight();

    if (mode === 'created') {
      this._disableSorting();
    } else {
      this._enableSorting();
    }
  },

  _updateDropdownHighlight() {
    if (!this._dropdown) return;
    const items = this._dropdown.querySelectorAll('div[data-sort-key]');
    items.forEach(div => {
      const key = div.dataset.sortKey;
      if (key === this._sortMode) {
        div.style.fontWeight = 'bold';
        div.style.background = 'var(--color-hover, #444)';
      } else {
        div.style.fontWeight = 'normal';
        div.style.background = 'transparent';
      }
    });
  },

  _disableSorting() {
    log("Disabling custom sort (reverting to native created order)");
    this._sortDisabled = true;
    
    const chatsStore = Alpine.store("chats");
    if (chatsStore) {
      // Sort by created_at descending (newest first) to match native created sort
      const sortedByCreated = [...chatsStore.contexts].sort((a, b) => {
        const aTime = a.created_at ? new Date(a.created_at).getTime() / 1000 : 0;
        const bTime = b.created_at ? new Date(b.created_at).getTime() / 1000 : 0;
        return bTime - aTime;
      });
      
      // Call original applyContexts directly to avoid patched skip logic
      const original = chatsStore.applyContexts._original;
      if (original) {
        original.call(chatsStore, sortedByCreated);
      } else {
        // Fallback: set contexts directly if original not available
        chatsStore.contexts = sortedByCreated;
      }
    }
  },

  _enableSorting() {
    log("Enabling custom sort");
    this._sortDisabled = false;
    this._doResort();
  },
};

export const store = createStore("chatSortRecent", model);
log("Store created");
