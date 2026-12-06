import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Конфігурація збирача Vite 5 для React SPA (CON-1)
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: "localhost",
  },
});