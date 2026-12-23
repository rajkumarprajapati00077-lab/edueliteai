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
    {
      // pdf.js worker as a stable-named .js asset. The default ?url import
      // emits pdf.worker.min-[hash].mjs, which InfinityFree fails to serve
      // (live error: "Setting up fake worker failed: Failed to fetch
      // dynamically imported module .../pdf.worker.min-CIqJB0yW.mjs").
      // Copied from the installed pdfjs-dist at build time, so the worker
      // version always matches the pdf.js API version in the bundle.
      name: "pdf-worker-js",
      generateBundle() {
        const worker = fs.readFileSync(
          path.resolve(__dirname, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
          "utf-8"
        );
        this.emitFile({ type: "asset", fileName: "assets/pdf.worker.min.js", source: worker });
      },
      configureServer(server) {
        server.middlewares.use("/assets/pdf.worker.min.js", (_req, res) => {
          res.setHeader("Content-Type", "text/javascript");
          res.end(
            fs.readFileSync(
              path.resolve(__dirname, "node_modules/pdfjs-dist/build/pdf.worker.min.mjs")
            )
          );
        });
      },
    },
    VitePWA({
      registerType: "autoUpdate",
      devOptions: { enabled: false },
      workbox: {
        navigateFallbackDenylist: [/^\/~oauth/],
        // Take over immediately on deploy and drop old precaches so users
        // never run a stale index.html pointing at old hashed assets.
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        // 1.3 MB worker is fetched on demand by the copy checker only;
        // do not precache it for every visitor.
        globIgnores: ["**/pdf.worker.min.js"],
      },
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
