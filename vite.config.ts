import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/seoul-119-live-map/",
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: false
  }
});
