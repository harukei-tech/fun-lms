/**
 * オリジナルキャラクター「スターヒーロー ソラ」。
 * 宇宙からやってきた巨大ヒーロー、という雰囲気のオリジナルデザイン（既存作品のキャラクターではない）。
 */
export type HeroPose = "idle" | "cheer" | "encourage" | "victory";

export const HERO_NAME = "ソラ";

export function Hero({ pose = "idle", size = 120 }: { pose?: HeroPose; size?: number }) {
  return (
    <svg className={`hero hero-${pose}`} width={size} height={size * 1.15} viewBox="0 0 120 138" aria-hidden="true">
      {/* マント */}
      <path className="hero-cape" d="M34 58 Q60 50 86 58 L98 128 Q60 118 22 128 Z" />
      {/* 足 */}
      <rect className="hero-suit" x="44" y="100" width="13" height="28" rx="6" />
      <rect className="hero-suit" x="63" y="100" width="13" height="28" rx="6" />
      <rect className="hero-boot" x="41" y="120" width="18" height="12" rx="5" />
      <rect className="hero-boot" x="61" y="120" width="18" height="12" rx="5" />
      {/* うで（ポーズで回転） */}
      <g className="hero-arm hero-arm-l">
        <rect className="hero-suit" x="22" y="62" width="12" height="32" rx="6" />
        <circle className="hero-glove" cx="28" cy="94" r="7" />
      </g>
      <g className="hero-arm hero-arm-r">
        <rect className="hero-suit" x="86" y="62" width="12" height="32" rx="6" />
        <circle className="hero-glove" cx="92" cy="94" r="7" />
      </g>
      {/* からだ */}
      <rect className="hero-suit" x="34" y="58" width="52" height="48" rx="16" />
      <path className="hero-belt" d="M36 92 H84 V99 H36 Z" />
      {/* むねの ほし */}
      <path
        className="hero-star"
        d="M60 66 L64 75 L74 76 L66.5 82.5 L69 92 L60 87 L51 92 L53.5 82.5 L46 76 L56 75 Z"
      />
      {/* あたま */}
      <circle className="hero-head" cx="60" cy="34" r="24" />
      <path className="hero-helmet" d="M36 34 A24 24 0 0 1 84 34 L84 30 Q60 18 36 30 Z" />
      {/* アンテナ（ほし） */}
      <line className="hero-antenna" x1="60" y1="10" x2="60" y2="2" />
      <circle className="hero-star" cx="60" cy="3" r="4" />
      {/* ゴーグル */}
      <rect className="hero-visor" x="40" y="26" width="40" height="15" rx="7.5" />
      <circle className="hero-eye" cx="51" cy="33.5" r="3.4" />
      <circle className="hero-eye" cx="69" cy="33.5" r="3.4" />
      {/* くち */}
      <path className="hero-mouth" d={pose === "encourage" ? "M53 47 Q60 50 67 47" : "M51 45 Q60 54 69 45"} />
      <circle className="hero-cheek" cx="45" cy="45" r="3.5" />
      <circle className="hero-cheek" cx="75" cy="45" r="3.5" />
    </svg>
  );
}
