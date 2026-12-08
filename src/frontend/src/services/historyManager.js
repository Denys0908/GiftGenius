const STORAGE_KEY = "giftgenius_search_history_v1";
const MAX_HISTORY_ITEMS = 5;

/**
 * Модуль LocalStorageHistoryManager (ЛР-2, Рисунок 2.1; FR-8, UC-3, GG-14).
 * Зберігає у браузері кільцевий буфер із 5 останніх запитів та згенерованих карток.
 */
export class LocalStorageHistoryManager {
  getHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  saveSearch(criteria, cards) {
    const current = this.getHistory();
    const entry = {
      id: Date.now(),
      createdAt: new Date().toLocaleString("uk-UA"),
      criteria,
      cards,
    };

    // Додаємо новий запис на початок і обрізаємо буфер до 5 елементів (FR-8)
    const updated = [entry, ...current].slice(0, MAX_HISTORY_ITEMS);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ігноруємо переповнення localStorage
    }
    return updated;
  }

  clearHistory() {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export const historyManager = new LocalStorageHistoryManager();