/**
 * 接続元IPの許可リスト。公開用の Worker（server/worker.ts）が、親ページ（問題管理）の API で使う。
 *
 * 書き方（カンマ・空白・改行で区切る）：
 *   203.0.113.45                 IPv4 を1つ
 *   198.51.100.0/24              IPv4 の範囲
 *   2001:db8:1234:5678::/64      IPv6 の範囲（家庭の回線は /64 や /56 で割り当てられ、末尾は変わるので範囲で書く）
 *
 * 許可リストの中身はリポジトリに置かない（Cloudflare の secret ALLOWED_IPS に入れる。.env.deploy → npm run deploy:secrets）。
 */

export interface IpRule {
  version: 4 | 6;
  /** 範囲の先頭（ネットワークアドレス） */
  network: bigint;
  prefix: number;
}

export interface ParsedAllowList {
  rules: IpRule[];
  /** 読めなかった項目。1つでもあれば、だれも通さない（書き間違いで穴が開かないように） */
  invalid: string[];
}

const BITS = { 4: 32, 6: 128 } as const;

function parseIPv4(s: string): bigint | null {
  const parts = s.split(".");
  if (parts.length !== 4) return null;
  let n = 0n;
  for (const p of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255) return null;
    n = (n << 8n) | BigInt(p);
  }
  return n;
}

function parseIPv6(s: string): bigint | null {
  if (!/^[0-9a-fA-F:.]+$/.test(s)) return null; // ゾーンID（%eth0 など）は受け付けない
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const groups = (part: string): string[] | null => {
    if (part === "") return [];
    const gs = part.split(":");
    // 末尾が IPv4 表記（::ffff:192.0.2.1 など）なら 16ビット×2 に直す
    const last = gs[gs.length - 1];
    if (last.includes(".")) {
      const v4 = parseIPv4(last);
      if (v4 === null) return null;
      gs.splice(gs.length - 1, 1, (v4 >> 16n).toString(16), (v4 & 0xffffn).toString(16));
    }
    return gs.every((g) => /^[0-9a-fA-F]{1,4}$/.test(g)) ? gs : null;
  };
  const head = groups(halves[0]);
  const tail = halves.length === 2 ? groups(halves[1]) : [];
  if (!head || !tail) return null;
  // IPv4 表記は最後のグループにしか書けない
  if (halves.length === 2 && halves[0].includes(".")) return null;
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const all = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  return all.reduce((n, g) => (n << 16n) | BigInt(parseInt(g, 16)), 0n);
}

/** IPアドレスを数値にする。IPv4 射影アドレス（::ffff:a.b.c.d）は IPv4 として扱う */
export function parseIp(s: string): { version: 4 | 6; value: bigint } | null {
  const v4 = parseIPv4(s);
  if (v4 !== null) return { version: 4, value: v4 };
  const v6 = parseIPv6(s);
  if (v6 === null) return null;
  if (v6 >> 32n === 0xffffn) return { version: 4, value: v6 & 0xffffffffn };
  return { version: 6, value: v6 };
}

const mask = (version: 4 | 6, prefix: number) => {
  const bits = BigInt(BITS[version]);
  return ((1n << bits) - 1n) ^ ((1n << (bits - BigInt(prefix))) - 1n);
};

export function parseAllowList(raw: string | undefined): ParsedAllowList {
  const rules: IpRule[] = [];
  const invalid: string[] = [];
  for (const entry of (raw ?? "").split(/[\s,]+/).filter(Boolean)) {
    const [addr, prefixText, ...rest] = entry.split("/");
    const ip = parseIp(addr);
    const prefix = prefixText === undefined ? (ip ? BITS[ip.version] : NaN) : /^\d{1,3}$/.test(prefixText) ? Number(prefixText) : NaN;
    // 射影アドレスに IPv6 の長さで範囲を書かれたときは混乱を避けて受け付けない
    const mappedWithPrefix = ip?.version === 4 && addr.includes(":") && prefixText !== undefined;
    if (!ip || rest.length || !Number.isInteger(prefix) || prefix > BITS[ip.version] || mappedWithPrefix) {
      invalid.push(entry);
      continue;
    }
    // 広すぎる範囲（IPv4 で /8 未満、IPv6 で /32 未満）は書き間違いとみなす
    if (prefix < (ip.version === 4 ? 8 : 32)) {
      invalid.push(entry);
      continue;
    }
    rules.push({ version: ip.version, network: ip.value & mask(ip.version, prefix), prefix });
  }
  return { rules, invalid };
}

export function isAllowed(ipText: string | null | undefined, list: ParsedAllowList): boolean {
  if (!ipText || list.invalid.length || !list.rules.length) return false;
  const ip = parseIp(ipText.trim());
  if (!ip) return false;
  return list.rules.some((r) => r.version === ip.version && (ip.value & mask(r.version, r.prefix)) === r.network);
}
