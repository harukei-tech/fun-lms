/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    // compose の e2e コンテナから別名 devserver でアクセスするため
    allowedHosts: ["devserver"],
    // WSL2 + コンテナでファイル変更が届かないときは VITE_POLL=1 で起動する
    watch: process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined,
    // 問題生成API（compose の api サービス）へ転送する。APIキーはブラウザに渡らない
    proxy: { "/api": { target: process.env.API_TARGET ?? "http://api:8787", changeOrigin: true } },
  },
  test: { environment: "node" },
});
