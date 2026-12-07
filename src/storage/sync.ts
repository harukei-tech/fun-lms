/**
 * 進捗をサーバーの DB に保存する。ログインはなく、サーバーが発行するクッキーで利用者を見分ける。
 *
 * - 画面は今までどおり localStorage を同期的に読み書きする（すぐ動く・オフラインでも動く）。
 * - 書いた内容は「送信待ち（outbox）」に積んで、裏でサーバーへ送る。送れなかった分は次の機会に送り直す。
 * - 起動時にサーバーの内容を取ってきて、端末の内容をそれで置きかえる（DB が正）。
 * - サーバーが空（初めての利用者）で端末に進捗が残っていれば、それを DB に引っ越す。
 */
import type { Mode } from "../schema/question";
import { load, onSave, removeLocal, saveLocal } from "./local";
import type { AnswerRecord } from "./progress";
import { SYNC_KEY_RE, SYNC_KEYS } from "./syncKeys";

type Op = { t: "answers"; mode: Mode; records: AnswerRecord[] } | { t: "kv"; key: string; value: unknown };

interface ServerData {
  history: Record<Mode, AnswerRecord[]>;
  kv: Record<string, unknown>;
  empty: boolean;
}

/** synced: DB と同期中 / offline: サーバーに届かない（端末に保存して、あとで送る）/ disabled: 同期しない（テストなど） */
export type SyncStatus = "synced" | "offline" | "disabled";

const OUTBOX = "outbox";
const BASE = "/api/me";
const TIMEOUT_MS = 4000;
const RETRY_MS = 30_000;

let enabled = false;
let status: SyncStatus = "disabled";
let flushing: Promise<boolean> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(s: SyncStatus) => void>();

const setStatus = (s: SyncStatus) => {
  status = s;
  listeners.forEach((fn) => fn(s));
};
export const syncStatus = () => status;
export function subscribeSync(fn: (s: SyncStatus) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const loadOutbox = () => load<Op[]>(OUTBOX, []);
const saveOutbox = (ops: Op[]) => saveLocal(OUTBOX, ops);

class HttpError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(BASE + path, {
    credentials: "same-origin",
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new HttpError(res.status);
  return (await res.json()) as T;
}

function enqueue(op: Op): void {
  if (!enabled) return;
  const ops = loadOutbox();
  if (op.t === "kv") {
    // 同じキーは最後の値だけ送ればよい
    const rest = ops.filter((o) => !(o.t === "kv" && o.key === op.key));
    saveOutbox([...rest, op]);
  } else {
    const last = ops[ops.length - 1];
    if (last?.t === "answers" && last.mode === op.mode && last.records.length < 500) last.records.push(...op.records);
    else ops.push(op);
    saveOutbox(ops);
  }
  void flush();
}

/** 回答を1件サーバーへ（appendHistory から呼ぶ） */
export const queueAnswer = (mode: Mode, rec: AnswerRecord) => enqueue({ t: "answers", mode, records: [rec] });

const send = (op: Op) =>
  op.t === "answers"
    ? api("/answers", { method: "POST", body: JSON.stringify({ mode: op.mode, records: op.records }) })
    : api(`/kv/${encodeURIComponent(op.key)}`, { method: "PUT", body: JSON.stringify({ value: op.value }) });

/** 送信待ちを順に送る。全部送れたら true */
export function flush(): Promise<boolean> {
  if (!enabled) return Promise.resolve(false);
  if (flushing) return flushing;
  flushing = (async () => {
    try {
      for (let ops = loadOutbox(); ops.length > 0; ops = loadOutbox()) {
        const op = ops[0];
        try {
          await send(op);
        } catch (e) {
          // 形が正しくないもの（400/413）は送り直しても通らないので捨てる
          if (e instanceof HttpError && (e.status === 400 || e.status === 413)) {
            console.warn("送れない進捗を捨てました", op, e);
          } else {
            setStatus("offline");
            clearTimeout(retryTimer);
            retryTimer = setTimeout(() => void flush(), RETRY_MS);
            return false;
          }
        }
        // 送っているあいだに積まれた分を消さないよう、先頭（送ったもの）だけ取りのぞく
        const now = loadOutbox();
        saveOutbox(now[0] === op || JSON.stringify(now[0]) === JSON.stringify(op) ? now.slice(1) : now);
      }
      setStatus("synced");
      return true;
    } finally {
      flushing = null;
    }
  })();
  return flushing;
}

/** サーバーの内容で端末を置きかえる */
function applyServer(data: ServerData): void {
  saveLocal("history:kid", data.history.kid);
  saveLocal("history:adult", data.history.adult);
  for (const key of SYNC_KEYS) {
    if (key in data.kv) saveLocal(key, data.kv[key]);
    else removeLocal(key);
  }
}

/** 端末に残っている進捗（DB 導入前のものや、サーバーに届く前のもの） */
function localSnapshot() {
  const history = { kid: load<AnswerRecord[]>("history:kid", []), adult: load<AnswerRecord[]>("history:adult", []) };
  const kv: Record<string, unknown> = {};
  for (const key of SYNC_KEYS) {
    const v = load<unknown>(key, undefined);
    if (v !== undefined) kv[key] = v;
  }
  const hasData = history.kid.length > 0 || history.adult.length > 0 || Object.keys(kv).length > 0;
  return { history, kv, hasData };
}

/**
 * 起動時に1回呼ぶ（main.tsx）。サーバーに届かなくても、端末の内容で動けるように必ず終わる。
 */
export async function initStorage(): Promise<SyncStatus> {
  if (typeof window === "undefined" || typeof fetch === "undefined") return status;
  enabled = true;
  onSave((key, value) => {
    if (SYNC_KEY_RE.test(key)) enqueue({ t: "kv", key, value });
  });
  window.addEventListener("online", () => void flush());

  try {
    // クッキーがなければ、ここで新しい利用者として発行される
    let data = await api<ServerData>("");
    if (data.empty) {
      const local = localSnapshot();
      if (local.hasData) {
        data = await api<ServerData>("/import", { method: "POST", body: JSON.stringify({ history: local.history, kv: local.kv }) });
      }
      saveOutbox([]); // 送信待ちの中身は、取り込んだ内容にすでに入っている
    } else if (loadOutbox().length > 0) {
      // 前回送れなかった分を先に送ってから、最新を取り直す
      if (!(await flush())) return status;
      data = await api<ServerData>("");
    }
    applyServer(data);
    setStatus("synced");
  } catch (e) {
    console.warn("進捗サーバーに接続できません。この端末に保存して、あとで送ります。", e);
    setStatus("offline");
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => void flush(), RETRY_MS);
  }
  return status;
}
