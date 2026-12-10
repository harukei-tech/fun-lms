/**
 * Worker と PC の問題生成サービスのあいだの合言葉（GENERATOR_TOKEN）。Workers と Node の両方で動く。
 * 比べるときは長さや一致した位置で時間が変わらないよう、ハッシュにしてから全部比べる。
 */
export const MIN_TOKEN_LENGTH = 32;

/** 合言葉として使える長さか（短すぎる・未設定なら、トンネル経由の機能は丸ごと使わない） */
export const tokenUsable = (t: string | undefined): t is string => !!t && t.trim().length >= MIN_TOKEN_LENGTH;

export const bearerToken = (request: Request): string | null =>
  /^Bearer\s+(\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? null;

export async function sameSecret(given: string | null | undefined, expected: string): Promise<boolean> {
  if (!given) return false;
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(given)),
    crypto.subtle.digest("SHA-256", enc.encode(expected.trim())),
  ]);
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}
