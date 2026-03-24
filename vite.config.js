import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/dramabox": {
        target: "https://dramabox.sansekai.my.id",
        changeOrigin: true,
        secure: true,
      },
    },
  },
});