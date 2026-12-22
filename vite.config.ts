import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const builtAt = new Date();
const buildLabel = new Intl.DateTimeFormat("de-DE", {
  timeZone: "Europe/Berlin",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZoneName: "short",
}).format(builtAt);

export default defineConfig(({ mode }) => ({
  define: {
    __BUILD_TIME__: JSON.stringify({ iso: builtAt.toISOString(), label: buildLabel }),
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    mode !== "standalone" && cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    tanstackStart(),
    react(),
  ],
}));
