import { useState } from "react";
import GiftCardList from "./GiftCardList";

/**
 * Модуль особистого кабінету Auth & Wishlist UI (FR-6, FR-7, UC-2, UC-3, UC-4, GG-13, GG-15).
 */
export default function AuthWishlistPanel({
  token,
  userEmail,
  onAuthSubmit,
  onLogout,
  wishlist,
  onDeleteWishlistItem,
  history,
  onClearHistory,
  authError,
  authLoading,
}) {
  const [mode, setMode] = useState("login"); // 'login' або 'register'
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [activeSubTab, setActiveSubTab] = useState("wishlist"); // 'wishlist' або 'history'

  const handleFormSubmit = (event) => {
    event.preventDefault();
    onAuthSubmit(mode, email.trim(), password);
  };

  // Якщо користувач — «Гість» (неавторизований), показуємо форму входу / реєстрації (UC-4)
  if (!token) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 space-y-5">
        <div className="flex rounded-xl bg-slate-100 p-1 text-sm font-medium">
          <button
            type="button"
            onClick={() => setMode("login")}
            className={`flex-1 py-2 rounded-lg transition ${
              mode === "login" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Вхід
          </button>
          <button
            type="button"
            onClick={() => setMode("register")}
            className={`flex-1 py-2 rounded-lg transition ${
              mode === "register" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
            }`}
          >
            Реєстрація
          </button>
        </div>

        <form onSubmit={handleFormSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700 mb-1">
              Електронна пошта
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@kpi.ua"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700 mb-1">
              Пароль (мінімум 8 символів)
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {authError && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold text-sm transition"
          >
            {authLoading
              ? "Зачекайте..."
              : mode === "login"
              ? "Увійти в кабінет"
              : "Створити обліковий запис"}
          </button>
        </form>
      </div>
    );
  }

  // Якщо користувач авторизований — показуємо «Збережене» (UC-2) та «Історію запитів» (UC-3)
  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">Авторизований користувач</p>
          <p className="font-semibold text-slate-900">{userEmail || "Особистий кабінет"}</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab("wishlist")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeSubTab === "wishlist"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Збережене ({wishlist.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("history")}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
              activeSubTab === "history"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200"
            }`}
          >
            Історія запитів ({history.length})
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-600 hover:bg-slate-50"
          >
            Вийти
          </button>
        </div>
      </div>

      {activeSubTab === "wishlist" ? (
        wishlist.length > 0 ? (
          <GiftCardList
            cards={wishlist}
            onDeleteFromWishlist={onDeleteWishlistItem}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Ваш список «Збережене» поки порожній. Підберіть ідеї на головній та натисніть «В обране».
          </div>
        )
      ) : (
        <div className="space-y-4">
          {history.length > 0 ? (
            <>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={onClearHistory}
                  className="text-xs text-red-600 hover:underline"
                >
                  Очистити локальну історію
                </button>
              </div>
              {history.map((entry) => (
                <div
                  key={entry.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4"
                >
                  <div className="flex flex-wrap justify-between gap-2 text-xs text-slate-500 border-b border-slate-100 pb-3">
                    <span>
                      <strong>{entry.criteria.recipient_relation}</strong>,{" "}
                      {entry.criteria.recipient_age} р. • {entry.criteria.occasion} • до{" "}
                      {entry.criteria.budget_uah} грн
                    </span>
                    <span>{entry.createdAt}</span>
                  </div>
                  <GiftCardList cards={entry.cards} />
                </div>
              ))}
            </>
          ) : (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              Історія останніх 5 запитів (localStorage) поки порожня.
            </div>
          )}
        </div>
      )}
    </div>
  );
}