/** 効果音は Web Audio API で作る（音声ファイル不要）。最初のタップのあとで鳴らせるようになる */
let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "triangle", gain = 0.18) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export const sfx = {
  /** ピロリロリン（ドミソド） */
  correct() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, i * 0.09, 0.3));
  },
  /** 責めない音：やわらかい「ぽよん」 */
  oops() {
    tone(392, 0, 0.18, "sine", 0.14);
    tone(440, 0.14, 0.22, "sine", 0.12);
  },
  /** セッションの終わり：ファンファーレ */
  fanfare() {
    [523.25, 523.25, 523.25, 698.46, 880, 1046.5].forEach((f, i) => tone(f, i * 0.12, i === 5 ? 0.6 : 0.16, "square", 0.08));
  },
  /** レベルアップ：上がっていく音 */
  levelUp() {
    [392, 523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => tone(f, i * 0.08, 0.25, "square", 0.07));
    tone(1568, 0.55, 0.7, "triangle", 0.12);
  },
  /** コンボ：段数が上がるほど高い音 */
  combo(n: number) {
    const base = 659.25 * Math.pow(2, Math.min(n - 2, 8) / 12);
    [0, 4, 7, 12].forEach((st, i) => tone(base * Math.pow(2, st / 12), 0.32 + i * 0.06, 0.18, "square", 0.06));
  },
  /** FEVER 突入：かけ上がる音＋キラキラ */
  fever() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone(f, i * 0.05, 0.18, "square", 0.06));
    [2093, 2637, 3136, 2637, 3136].forEach((f, i) => tone(f, 0.4 + i * 0.07, 0.25, "sine", 0.07));
    tone(130.81, 0, 0.6, "sawtooth", 0.05);
  },
  /** 経験値の集計中のカチカチ */
  tick() {
    tone(1760, 0, 0.03, "square", 0.025);
  },
  tap() {
    tone(880, 0, 0.06, "sine", 0.06);
  },
};
