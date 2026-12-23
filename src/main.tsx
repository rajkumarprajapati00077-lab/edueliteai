/// <reference types="vite-plugin-pwa/client" />

import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App.tsx";
import "./index.css";

// PWA service worker — only register outside the Lovable preview iframe.
const isInIframe = (() => { try { return window.self !== window.top; } catch { return true; } })();
const isPreview =
  window.location.hostname.includes("id-preview--") ||
  window.location.hostname.includes("lovableproject.com");
if (isPreview || isInIframe) {
  navigator.serviceWorker?.getRegistrations().then((rs) => rs.forEach((r) => r.unregister()));
} else {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      // Check for a new deploy hourly so long-lived tabs pick up updates
      // (autoUpdate + skipWaiting then reloads onto the fresh build).
      if (registration) {
        setInterval(() => registration.update(), 60 * 60 * 1000);
      }
    },
  });
}

const root = document.getElementById("root");
if (!root) throw new Error("App root is missing");
createRoot(root).render(<App />);
