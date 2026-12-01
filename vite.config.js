import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false,
    proxy: {"/customer-api": "http://127.0.0.1:8790", "/logistics-api": "http://127.0.0.1:8791", "/agent-api": "http://127.0.0.1:8792"},
  },
});
