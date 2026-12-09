import { useState } from "react";
import { getCategoryVisual, normalizeLinks } from "../utils/cardHelpers";

/**
 * Модуль візуалізації карток подарунків GiftCardList (FR-4, FR-5, FR-8, GG-8).
 */
export default function GiftCardList({
  cards,
  onSaveToWishlist = null,
  onDeleteFromWishlist = null,
}) {
  const [copiedIndex, setCopiedIndex] = useState(null);

  if (!cards || cards.length === 0) {
    return null;
  }

  const handleCopy = async (card, index) => {
    const text = `${card.title} (~${card.estimated_price_uah} грн) — ${card.reasoning}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIndex(index);
      setTimeout(() => setCopiedIndex(null), 1800);
    } catch {
      // Фолбек, якщо браузер обмежив доступ до буфера обміну
    }
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
      {cards.map((card, index) => {
        const links = normalizeLinks(card);
        const visual = getCategoryVisual(card.category);

        return (
          <article
            key={card.id || `${card.title}-${index}`}
            className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col justify-between"
          >
            {/* Тематична візуальна обкладинка картки */}
            <div
              className={`h-24 bg-gradient-to-r ${visual.gradient} px-5 py-4 flex items-center justify-between text-white`}
            >
              <span className="text-4xl drop-shadow-sm" aria-hidden="true">
                {visual.icon}
              </span>
              <div className="text-right">
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-xs font-medium">
                  {card.category || visual.label}
                </span>
                <p className="text-lg font-extrabold mt-1">
                  ~{Number(card.estimated_price_uah).toFixed(0)} грн
                </p>
              </div>
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-slate-900 leading-snug">
                  {card.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {card.reasoning}
                </p>
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100">
                {/* Кнопки переходу на українські маркетплейси (FR-5, CON-4) */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs font-semibold">
                  {links.rozetka && (
                    <a
                      href={links.rozetka}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 transition"
                    >
                      Rozetka
                    </a>
                  )}
                  {links.prom_ua && (
                    <a
                      href={links.prom_ua}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2 rounded-lg bg-purple-50 hover:bg-purple-100 text-purple-700 transition"
                    >
                      Prom.ua
                    </a>
                  )}
                  {links.hotline && (
                    <a
                      href={links.hotline}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 transition"
                    >
                      Hotline
                    </a>
                  )}
                </div>

                {/* Додаткові дії: копіювання (FR-8) та Збережене (FR-7) */}
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(card, index)}
                    className="flex-1 py-1.5 px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 transition"
                  >
                    {copiedIndex === index ? "Скопійовано!" : "Скопіювати"}
                  </button>

                  {onSaveToWishlist && (
                    <button
                      type="button"
                      onClick={() => onSaveToWishlist(card)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700 transition"
                    >
                      В обране
                    </button>
                  )}

                  {onDeleteFromWishlist && card.id && (
                    <button
                      type="button"
                      onClick={() => onDeleteFromWishlist(card.id)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-xs font-medium text-red-700 transition"
                    >
                      Видалити
                    </button>
                  )}
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}