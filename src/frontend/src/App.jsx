import { useEffect, useState } from "react";
import GiftForm from "./components/GiftForm";
import GiftCardList from "./components/GiftCardList";
import SkeletonLoader from "./components/SkeletonLoader";
import AuthWishlistPanel from "./components/AuthWishlistPanel";
import { apiAdapter } from "./services/apiAdapter";
import { historyManager } from "./services/historyManager";

export default function App() {
  const [activeTab, setActiveTab] = useState("home"); // 'home' або 'cabinet'
  const [cards, setCards] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [infoMessage, setInfoMessage] = useState("");

  // Стан авторизації (JWT зберігається в localStorage)
  const [token, setToken] = useState(() => localStorage.getItem("giftgenius_jwt") || "");
  const [userEmail, setUserEmail] = useState(
    () => localStorage.getItem("giftgenius_email") || ""
  );
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // Стан списку «Збережене» (БД) та історії останніх 5 запитів (localStorage)
  const [wishlist, setWishlist] = useState([]);
  const [history, setHistory] = useState(() => historyManager.getHistory());

  useEffect(() => {
    if (!token) {
      setWishlist([]);
      return;
    }
    apiAdapter
      .getWishlist(token)
      .then((items) => setWishlist(items))
      .catch(() => {
        // Якщо токен прострочений — скидаємо сесію
        handleLogout();
      });
  }, [token]);

  const handleSearch = async (criteria) => {
    setIsLoading(true);
    setErrorMessage("");
    setInfoMessage("");
    setCards([]);

    try {
      const result = await apiAdapter.fetchRecommendations(criteria);
      setCards(result);
      const updatedHistory = historyManager.saveSearch(criteria, result);
      setHistory(updatedHistory);
    } catch (err) {
      setErrorMessage(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuthSubmit = async (mode, email, password) => {
    setAuthLoading(true);
    setAuthError("");
    try {
      const data =
        mode === "register"
          ? await apiAdapter.register(email, password)
          : await apiAdapter.login(email, password);

      localStorage.setItem("giftgenius_jwt", data.access_token);
      localStorage.setItem("giftgenius_email", email);
      setToken(data.access_token);
      setUserEmail(email);
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("giftgenius_jwt");
    localStorage.removeItem("giftgenius_email");
    setToken("");
    setUserEmail("");
    setWishlist([]);
  };

  // JWT живе 60 хв: якщо сервер відповів 401 посеред сесії — виходимо й просимо увійти знову (дефект D-4, ЛР-6)
  const handleExpiredSession = () => {
    handleLogout();
    setActiveTab("cabinet");
    setAuthError("Сесія завершилася. Увійдіть знову, щоб продовжити роботу зі «Збереженим».");
  };

  const handleSaveToWishlist = async (card) => {
    if (!token) {
      setActiveTab("cabinet");
      setAuthError("Увійдіть або зареєструйтеся, щоб зберігати подарунки в обране.");
      return;
    }
    try {
      const saved = await apiAdapter.saveToWishlist(card, token);
      setWishlist((prev) => [saved, ...prev]);
      setInfoMessage(`«${card.title}» додано до списку «Збережене».`);
    } catch (err) {
      if (err.status === 401) {
        handleExpiredSession();
        return;
      }
      setErrorMessage(err.message);
    }
  };

  const handleDeleteWishlistItem = async (giftId) => {
    try {
      await apiAdapter.deleteFromWishlist(giftId, token);
      setWishlist((prev) => prev.filter((item) => item.id !== giftId));
    } catch (err) {
      if (err.status === 401) {
        handleExpiredSession();
        return;
      }
      setErrorMessage(err.message);
    }
  };

  const handleClearHistory = () => {
    historyManager.clearHistory();
    setHistory([]);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Шапка сайту */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-extrabold text-indigo-700 tracking-tight">
              GiftGenius
            </h1>
            <p className="text-xs text-slate-500">
              Персоналізований підбір подарунків за допомогою ШІ
            </p>
          </div>

          <nav className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === "home"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Підбір подарунків
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("cabinet")}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                activeTab === "cabinet"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {token ? `Кабінет (${wishlist.length})` : "Вхід / Кабінет"}
            </button>
          </nav>
        </div>
      </header>

      {/* Основний контент */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 space-y-6">
        {activeTab === "home" ? (
          <>
            <GiftForm onSubmit={handleSearch} isLoading={isLoading} />

            {errorMessage && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            {infoMessage && (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-700">
                {infoMessage}
              </div>
            )}

            {isLoading && <SkeletonLoader />}

            {!isLoading && cards.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-lg font-bold text-slate-800">
                  Рекомендовані ідеї подарунків ({cards.length})
                </h2>
                <GiftCardList
                  cards={cards}
                  onSaveToWishlist={handleSaveToWishlist}
                />
              </section>
            )}
          </>
        ) : (
          <AuthWishlistPanel
            token={token}
            userEmail={userEmail}
            onAuthSubmit={handleAuthSubmit}
            onLogout={handleLogout}
            wishlist={wishlist}
            onDeleteWishlistItem={handleDeleteWishlistItem}
            history={history}
            onClearHistory={handleClearHistory}
            authError={authError}
            authLoading={authLoading}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        GiftGenius © 2026 — ФІОТ КПІ ім. Ігоря Сікорського, група ІК-44
      </footer>
    </div>
  );
}