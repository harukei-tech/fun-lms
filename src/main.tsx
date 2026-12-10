import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { refreshShared } from "./storage/shared";
import { initStorage } from "./storage/sync";
import "./styles/app.css";

// 先にサーバー（DB）から進捗と、みんなで共有する問題を読みこんでから画面を出す。届かなければ端末の内容で始める
void Promise.allSettled([initStorage(), refreshShared()]).finally(() => {
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});
