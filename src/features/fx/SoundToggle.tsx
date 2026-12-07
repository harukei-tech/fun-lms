import { useSound } from "../../app/SoundContext";

export function SoundToggle({ mode = "kid" }: { mode?: "kid" | "adult" }) {
  const { on, setOn } = useSound();
  const kid = mode === "kid";
  return (
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={on}
      aria-label={kid ? (on ? "おとを けす" : "おとを だす") : on ? "サウンドを消す" : "サウンドを出す"}
      onClick={() => setOn(!on)}
    >
      {kid ? (on ? "🔊 おと オン" : "🔇 おと オフ") : on ? "🔊 サウンド ON" : "🔇 サウンド OFF"}
    </button>
  );
}
