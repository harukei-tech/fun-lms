/**
 * 親ページを開いてよい場所か（公開版は許可したIPからだけ。server/worker.ts）。
 * 本当の制限はサーバー側（親ページが使う API を 403 にする）。ここは画面に入る前に知らせるためのもの。
 */
const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "";

export type ParentAccess = { allowed: true } | { allowed: false; ip: string | null };

export async function checkParentAccess(): Promise<ParentAccess> {
  try {
    const r = await fetch(`${BASE}/api/parent/access`, { cache: "no-store" });
    if (r.status !== 403) return { allowed: true };
    const body = (await r.json().catch(() => ({}))) as { ip?: unknown };
    return { allowed: false, ip: typeof body.ip === "string" ? body.ip : null };
  } catch {
    // サーバーにつながらない（ローカルで api を動かしていない など）。
    // 画面だけなら端末の中の操作なので通す（AIで作る機能はサーバー側で止まる）
    return { allowed: true };
  }
}
