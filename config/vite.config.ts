import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsConfigPaths from "vite-tsconfig-paths";
import { tanstackPlugin } from "@tanstack/react-start/plugin";
import { cloudflarePlugin } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [
    tanstackPlugin(),
    react(),
    tailwindcss(),
    tsConfigPaths(),
    cloudflarePlugin(),
  ],
});