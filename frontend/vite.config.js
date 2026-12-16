import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { defineConfig } from "vite";

const frontendRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: frontendRoot,
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5500,
    strictPort: true,
    watch: { usePolling: true, interval: 1000 }
  },
  preview: {
    host: "127.0.0.1",
    port: 5500,
    strictPort: true
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        dashboard: resolve(frontendRoot, "dashboard.html"),
        auth: resolve(frontendRoot, "auth.html"),
        landing: resolve(frontendRoot, "index.html")
      }
    }
  }
});
