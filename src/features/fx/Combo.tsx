/** 連続正解（1回目で正解）の表示。2連続から出す */
export function ComboBadge({ count, mode }: { count: number; mode: "kid" | "adult" }) {
  if (count < 2) return null;
  const hot = count >= 5;
  return (
    <span key={count} className={`combo${hot ? " combo-hot" : ""}`} aria-live="polite">
      <span aria-hidden="true">{hot ? "🔥" : "⚡"}</span>
      {mode === "kid" ? `${count}れんぞく！` : `${count} COMBO!`}
    </span>
  );
}

/** コンボの節目（3, 5, 10, 15 …）で大きな演出をする */
export const isComboMilestone = (n: number) => n === 3 || (n >= 5 && n % 5 === 0);
