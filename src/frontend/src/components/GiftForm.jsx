import { useState } from "react";

const RELATION_OPTIONS = [
  "Подрузі",
  "Другу",
  "Мамі",
  "Татові",
  "Колезі",
  "Коханій людині",
  "Сестрі / Брату",
];

/**
 * Клієнтський валідатор анкети критеріїв (FR-2, GG-3).
 * Перевіряє обмеження перед відправкою запиту на бекенд.
 */
export function validateGiftCriteria(form) {
  const errors = {};
  const age = Number(form.recipient_age);
  const budget = Number(form.budget_uah);

  if (!Number.isInteger(age) || age < 1 || age > 120) {
    errors.recipient_age = "Вік має бути цілим числом від 1 до 120 років.";
  }
  if (!form.recipient_relation.trim()) {
    errors.recipient_relation = "Оберіть, кому призначений подарунок.";
  }
  if (!form.occasion.trim()) {
    errors.occasion = "Вкажіть святковий привід.";
  }
  if (Number.isNaN(budget) || budget <= 0) {
    errors.budget_uah = "Бюджет має бути більшим за 0 грн.";
  }

  const totalTagsLength = form.interests.reduce((sum, tag) => sum + tag.length, 0);
  if (form.interests.length < 1 || form.interests.length > 5) {
    errors.interests = "Додайте від 1 до 5 тегів інтересів.";
  } else if (totalTagsLength > 200) {
    errors.interests = "Загальна довжина тегів не повинна перевищувати 200 символів.";
  }

  return errors;
}

/**
 * Компонент інтерактивної анкети підбору подарунків GiftForm (FR-1, FR-2, UC-1).
 */
export default function GiftForm({ onSubmit, isLoading }) {
  const [age, setAge] = useState("21");
  const [relation, setRelation] = useState("Подрузі");
  const [occasion, setOccasion] = useState("День народження");
  const [budget, setBudget] = useState("2500");
  const [tagInput, setTagInput] = useState("");
  const [interests, setInterests] = useState(["кава", "подорожі"]);
  const [errors, setErrors] = useState({});

  const handleAddTag = () => {
    const cleaned = tagInput.trim();
    if (!cleaned) return;
    if (interests.length >= 5) {
      setErrors((prev) => ({ ...prev, interests: "Максимум 5 тегів інтересів." }));
      return;
    }
    if (!interests.includes(cleaned)) {
      setInterests([...interests, cleaned]);
    }
    setTagInput("");
    setErrors((prev) => ({ ...prev, interests: undefined }));
  };

  const handleRemoveTag = (tagToRemove) => {
    setInterests(interests.filter((tag) => tag !== tagToRemove));
  };

  const handleSubmit = (event) => {
    event.preventDefault();

    // Якщо користувач ввів тег, але забув натиснути «Додати» — враховуємо його автоматично
    const finalInterests =
      tagInput.trim() && interests.length < 5
        ? [...interests, tagInput.trim()]
        : interests;

    const payload = {
      recipient_age: Number(age),
      recipient_relation: relation,
      occasion: occasion.trim(),
      interests: finalInterests,
      budget_uah: Number(budget),
    };

    const validationErrors = validateGiftCriteria(payload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setErrors({});
    if (tagInput.trim()) {
      setInterests(finalInterests);
      setTagInput("");
    }
    onSubmit(payload);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-5"
    >
      <h2 className="text-xl font-bold text-slate-800">Параметри підбору подарунка</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Вік одержувача */}
        <div>
          <label htmlFor="gift-age" className="block text-sm font-medium text-slate-700 mb-1">
            Вік одержувача (1–120)
          </label>
          <input
            id="gift-age"
            type="number"
            min="1"
            max="120"
            value={age}
            onChange={(e) => setAge(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.recipient_age && (
            <p className="text-xs text-red-600 mt-1">{errors.recipient_age}</p>
          )}
        </div>

        {/* Кому подарунок */}
        <div>
          <label htmlFor="gift-relation" className="block text-sm font-medium text-slate-700 mb-1">
            Кому подарунок
          </label>
          <select
            id="gift-relation"
            value={relation}
            onChange={(e) => setRelation(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
          >
            {RELATION_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
          {errors.recipient_relation && (
            <p className="text-xs text-red-600 mt-1">{errors.recipient_relation}</p>
          )}
        </div>

        {/* Святковий привід */}
        <div>
          <label htmlFor="gift-occasion" className="block text-sm font-medium text-slate-700 mb-1">
            Святковий привід
          </label>
          <input
            id="gift-occasion"
            type="text"
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            placeholder="Наприклад: День народження"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.occasion && (
            <p className="text-xs text-red-600 mt-1">{errors.occasion}</p>
          )}
        </div>

        {/* Бюджет у гривнях */}
        <div>
          <label htmlFor="gift-budget" className="block text-sm font-medium text-slate-700 mb-1">
            Макс. бюджет (грн)
          </label>
          <input
            id="gift-budget"
            type="number"
            min="1"
            step="any"
            value={budget}
            onChange={(e) => setBudget(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          {errors.budget_uah && (
            <p className="text-xs text-red-600 mt-1">{errors.budget_uah}</p>
          )}
        </div>
      </div>

      {/* Теги інтересів (1..5 тегів, <= 200 символів); min-w-0 + shrink-0 усувають горизонтальний скрол на 360 px (дефект D-6, ЛР-6) */}
      <div>
        <label htmlFor="gift-interests" className="block text-sm font-medium text-slate-700 mb-1">
          Інтереси та хобі (від 1 до 5 тегів)
        </label>
        <div className="flex gap-2">
          <input
            id="gift-interests"
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder="Введіть хобі (напр. малювання) і натисніть Додати"
            className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddTag}
            className="shrink-0 whitespace-nowrap px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-medium transition"
          >
            + Додати
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mt-2">
          {interests.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-medium"
            >
              {tag}
              <button
                type="button"
                onClick={() => handleRemoveTag(tag)}
                className="text-indigo-500 hover:text-indigo-800 font-bold"
                aria-label={`Видалити ${tag}`}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        {errors.interests && (
          <p className="text-xs text-red-600 mt-1">{errors.interests}</p>
        )}
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold text-sm transition"
      >
        {isLoading ? "Підбираємо ідеї за допомогою ШІ..." : "Підібрати подарунки"}
      </button>
    </form>
  );
}