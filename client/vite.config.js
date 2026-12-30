import { defineConfig } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["favicon.svg", "favicon-32.png", "apple-touch-icon-180.png", "notification-icon-96.png", "offline.html", "push-sw.js"],
      manifest: {
        name: "EduMind AI",
        short_name: "EduMind",
        id: "/",
        start_url: "/?source=pwa",
        scope: "/",
        display: "standalone",
        display_override: ["standalone", "minimal-ui"],
        orientation: "any",
        lang: "en",
        categories: ["education", "productivity"],
        description: "EduMind AI — a personalized learning platform that adapts to how you actually perform.",
        theme_color: "#152253",
        background_color: "#0a0e1c",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
        shortcuts: [
          { name: "Ask the tutor", short_name: "Tutor", url: "/tutor?source=shortcut", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
          { name: "Practice & quizzes", short_name: "Practice", url: "/practice?source=shortcut", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }] },
        ],
      },
      workbox: {
        importScripts: ["/push-sw.js"],
        cleanupOutdatedCaches: true,
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//, /^\/\.well-known\//, /^\/offline\.html$/],
        globPatterns: ["**/*.{js,css,html,ico,png,svg,woff2,woff}"],
        runtimeCaching: [
          // Workbox matches RegExps against the FULL URL, so use pathname-based matchers.
          {
            // Never cache auth, AI or write-ish endpoints.
            urlPattern: ({ url }) =>
              /^\/api\/(auth|health|ready|models|voice|notes|assignments|tutor\/ask|quiz\/generate|planner\/generate|friends|gamification|mock|roadmap|engine|readiness|groups|focus|flashcards|notifications|ops|share|classroom|report)/.test(url.pathname),
            handler: "NetworkOnly",
          },
          {
            // Read-only data the app can show offline. Cleared on logout / user switch / 401.
            urlPattern: ({ url }) =>
              /^\/api\/(progress|planner|tutor\/sessions|quiz\/history\/all|quiz\/saved|catalog)(\/|$)/.test(url.pathname),
            method: "GET",
            handler: "NetworkFirst",
            options: {
              cacheName: "edumind-api-readonly",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 50, maxAgeSeconds: 7 * 86400 },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
  resolve: {
    alias: {
      "@ui-kit": path.resolve(__dirname, "../packages/ui-kit"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": { target: "http://localhost:5000", changeOrigin: true },
    },
  },
  build: {
    outDir: "dist",
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          motion: ["motion/react"],
        },
      },
    },
  },
});
