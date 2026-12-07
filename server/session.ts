/**
 * ログインなしで利用者を見分けるためのクッキー。
 * 初めて来たブラウザにランダムな値を渡し、DB にはその SHA-256 だけを保存する。
 * HttpOnly なので画面のスクリプトからは読めない。
 */
export const COOKIE_NAME = "fun_lms_sid";
/** ブラウザが許す最長（約400日）。来るたびに延長する */
export const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

export function readToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === COOKIE_NAME) {
      const value = v.join("=");
      return TOKEN_RE.test(value) ? value : null;
    }
  }
  return null;
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function userIdOf(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function cookieHeader(token: string, secure: boolean): string {
  return [`${COOKIE_NAME}=${token}`, "Path=/", `Max-Age=${COOKIE_MAX_AGE}`, "HttpOnly", "SameSite=Lax", ...(secure ? ["Secure"] : [])].join("; ");
}
