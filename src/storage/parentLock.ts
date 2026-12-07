import { sha256Hex } from "../engine/sha256";
import { load, save } from "./local";

/**
 * 親ページのPINロック。子どもが誤って開かないためのもので、セキュリティ対策ではない
 * （localStorage を消せば解除できる）。
 * PINを忘れたら、ブラウザの開発者ツールで localStorage の "fun-lms:v1:parent-pin" を消す。
 */
interface PinRecord {
  salt: string;
  hash: string;
}
interface Failures {
  count: number;
  lockedUntil: number;
}

const PIN_KEY = "parent-pin";
const FAIL_KEY = "parent-pin-failures";
const SESSION_KEY = "fun-lms:v1:parent-unlocked";
export const PIN_RE = /^\d{4,8}$/;
export const MAX_FAILURES = 5;
export const LOCKOUT_MS = 60_000;
/** ロック解除の有効時間（タブを閉じるか、この時間がたつとまたロック） */
export const UNLOCK_TTL_MS = 30 * 60_000;

const randomSalt = () => Array.from({ length: 16 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, "0")).join("");
const hashPin = (pin: string, salt: string) => sha256Hex(`${salt}:${pin}`);

export const hasPin = () => load<PinRecord | null>(PIN_KEY, null) !== null;

export function setPin(pin: string): void {
  if (!PIN_RE.test(pin)) throw new Error("PINは4〜8桁の数字にしてください");
  const salt = randomSalt();
  save<PinRecord>(PIN_KEY, { salt, hash: hashPin(pin, salt) });
  save<Failures>(FAIL_KEY, { count: 0, lockedUntil: 0 });
}

export type VerifyResult = { ok: true } | { ok: false; lockedUntil: number; remaining: number };

export function verifyPin(pin: string, now = Date.now()): VerifyResult {
  const rec = load<PinRecord | null>(PIN_KEY, null);
  const fail = load<Failures>(FAIL_KEY, { count: 0, lockedUntil: 0 });
  if (!rec) return { ok: false, lockedUntil: 0, remaining: MAX_FAILURES };
  if (fail.lockedUntil > now) return { ok: false, lockedUntil: fail.lockedUntil, remaining: 0 };
  if (hashPin(pin, rec.salt) === rec.hash) {
    save<Failures>(FAIL_KEY, { count: 0, lockedUntil: 0 });
    return { ok: true };
  }
  const count = fail.count + 1;
  const locked = count >= MAX_FAILURES;
  save<Failures>(FAIL_KEY, { count: locked ? 0 : count, lockedUntil: locked ? now + LOCKOUT_MS : 0 });
  return { ok: false, lockedUntil: locked ? now + LOCKOUT_MS : 0, remaining: locked ? 0 : MAX_FAILURES - count };
}

export function isUnlocked(now = Date.now()): boolean {
  try {
    const until = Number(sessionStorage.getItem(SESSION_KEY));
    return until > now;
  } catch {
    return false;
  }
}

export function markUnlocked(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(SESSION_KEY, String(Date.now() + UNLOCK_TTL_MS));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* 保存できない環境では、毎回PINを聞く */
  }
}
