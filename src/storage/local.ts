/** localStorage の読み書き。プライベートモードなどで失敗しても落とさない */
const PREFIX = "fun-lms:v1:";

type SaveListener = (key: string, value: unknown) => void;
let listener: SaveListener | null = null;

/** save のたびに呼ばれる関数を登録する（サーバーへの同期に使う。storage/sync.ts） */
export function onSave(fn: SaveListener | null): void {
  listener = fn;
}

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** 端末にだけ書く（サーバーには送らない） */
export function saveLocal<T>(key: string, value: T): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* 保存できなくても学習は続けられるようにする */
  }
}

export function removeLocal(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* 同上 */
  }
}

export function save<T>(key: string, value: T): void {
  saveLocal(key, value);
  listener?.(key, value);
}
