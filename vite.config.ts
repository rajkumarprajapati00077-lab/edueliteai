import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import fs from "node:fs";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from "vite-plugin-pwa";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    mode === "development" && componentTagger(),
    {
      name: "infinityfree-htaccess",
      generateBundle() {
        const rewriteRules = fs.readFileSync(path.resolve(__dirname, "public/.htaccess"), "utf-8");
        this.emitFile({ type: "asset", fileName: ".htaccess", source: rewriteRules });
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      devOptions: { enabled: false },
      workbox: { navigateFallbackDenylist: [/^\/~oauth/] },
      manifest: {
        name: "EduElite — AI Study Workspace",
        short_name: "EduElite",
        description: "AI-powered study workspace for CA, CS & CMA students",
        theme_color: "#f4f5f2",
        background_color: "#f4f5f2",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png" },
        ],
      },
    }),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
