import { load, save } from "./local";

/** この端末に保存した問題（貼り付けた下書き・承認済み）。中身は検証前の生データ */
export interface LocalEntry {
  key: string;
  raw: unknown;
  createdAt: number;
  updatedAt: number;
}

const KEY = "local-questions";

export const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export const loadEntries = (): LocalEntry[] => load<LocalEntry[]>(KEY, []);
const saveEntries = (e: LocalEntry[]) => save(KEY, e);

export function addEntries(raws: unknown[]): LocalEntry[] {
  const now = Date.now();
  const added = raws.map((raw) => ({ key: newKey(), raw, createdAt: now, updatedAt: now }));
  saveEntries([...loadEntries(), ...added]);
  return added;
}

export function putEntry(key: string, raw: unknown): void {
  const list = loadEntries();
  const i = list.findIndex((e) => e.key === key);
  const now = Date.now();
  if (i >= 0) list[i] = { ...list[i], raw, updatedAt: now };
  else list.push({ key, raw, createdAt: now, updatedAt: now });
  saveEntries(list);
}

export function removeEntries(keys: readonly string[]): void {
  saveEntries(loadEntries().filter((e) => !keys.includes(e.key)));
}
