// Чисті функції підготовки карток подарунків (винесено з GiftCardList.jsx для юніт-тестування, ЛР-6)

/**
 * Приводить посилання до єдиного формату для AI-видачі, Wishlist та історії (ЛР-2, розд. 1.4).
 */
export function normalizeLinks(card) {
  if (card.links) {
    return card.links;
  }
  return {
    rozetka: card.rozetka_url,
    prom_ua: card.prom_url,
    hotline: card.hotline_url,
  };
}

/**
 * Підбирає тематичну обкладинку (градієнт + іконку) за назвою категорії (0 мс, без сторонніх API).
 */
export function getCategoryVisual(category = "") {
  const lower = category.toLowerCase();

  if (lower.includes("ігр") || lower.includes("квест") || lower.includes("карт")) {
    return { gradient: "from-violet-500 to-indigo-600", icon: "🎲", label: "Ігри та дозвілля" };
  }
  if (lower.includes("космет") || lower.includes("догляд") || lower.includes("парф")) {
    return { gradient: "from-pink-400 to-fuchsia-600", icon: "💄", label: "Косметика та догляд" };
  }

  if (lower.includes("електрон") || lower.includes("гаджет") || lower.includes("техн")) {
    return { gradient: "from-sky-500 to-blue-600", icon: "🎧", label: "Гаджети й техніка" };
  }
  if (lower.includes("декор") || lower.includes("інтер'єр") || lower.includes("свічк")) {
    return { gradient: "from-amber-300 to-orange-500", icon: "🏠", label: "Дім та декор" };
  }
  if (lower.includes("музик") || lower.includes("аудіо") || lower.includes("вініл")) {
    return { gradient: "from-fuchsia-500 to-purple-600", icon: "🎵", label: "Музика" };
  }
  if (lower.includes("творч") || lower.includes("малюв") || lower.includes("хобі") || lower.includes("арт")) {
    return { gradient: "from-amber-400 to-orange-500", icon: "🎨", label: "Творчість і хобі" };
  }
  if (lower.includes("книг") || lower.includes("літерат") || lower.includes("читан")) {
    return { gradient: "from-emerald-500 to-teal-600", icon: "📚", label: "Книги" };
  }
  if (lower.includes("кав") || lower.includes("чай") || lower.includes("кухн") || lower.includes("посуд")) {
    return { gradient: "from-amber-600 to-yellow-700", icon: "☕", label: "Кава та затишок" };
  }
  if (lower.includes("спорт") || lower.includes("подорож") || lower.includes("туризм")) {
    return { gradient: "from-teal-500 to-cyan-600", icon: "🧭", label: "Спорт і подорожі" };
  }
  return { gradient: "from-indigo-500 to-slate-700", icon: "🎁", label: "Ідея подарунка" };
}
