import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config.js";

// Конфігурація юніт- і компонентних тестів клієнтської частини (ЛР-6)
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/__tests__/setup.js"],
      include: ["src/**/*.test.{js,jsx}"],
      coverage: {
        provider: "v8",
        reporter: ["text", "html"],
        reportsDirectory: "./coverage",
        include: ["src/**/*.{js,jsx}"],
        exclude: ["src/main.jsx", "src/__tests__/**"],
      },
    },
  })
);
