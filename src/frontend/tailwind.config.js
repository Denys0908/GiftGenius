/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      // Адаптивні брейкпоінти для екранів від 360px до 2560px (NFR-5)
      screens: {
        xs: "360px",
        "2xl": "1536px",
        "3xl": "2560px",
      },
    },
  },
  plugins: [],
};