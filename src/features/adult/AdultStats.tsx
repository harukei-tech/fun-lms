import { useMemo } from "react";
import { Link } from "react-router-dom";
import { updateMastery } from "../../storage/growth";
import { adultTitle, levelInfo, totalXp } from "../../engine/growth";
import { MasteryRadar } from "../growth/MasteryRadar";
import { XpBar } from "../growth/XpBar";
import { buildCardStates, Tier, tierOf } from "../../engine/srs";
import { rate, tallyBy } from "../../engine/stats";
import { RateBar } from "../growth/RateBar";
import { Hero } from "../kid/Hero";
import { useAdultData } from "./useAdultData";

/** 単元ごとの成績。正答率の低い順に並べ、そこから復習を始められる */
export function AdultStats() {
  const { questions, qmap, history, domainList } = useAdultData();
  const mastery = useMemo(() => updateMastery("adult", questions, domainList), [questions, domainList]);
  const byDomain = tallyBy(history, qmap, (q) => q.domain);
  const byUnit = tallyBy(history, qmap, (q) => q.unit);
  const states = buildCardStates(history);
  const now = Date.now();

  const rows = [...new Set(questions.map((q) => q.unit))].map((unit) => {
    const qs = questions.filter((q) => q.unit === unit);
    const t = byUnit.get(unit);
    const review = qs.filter((q) => {
      const tier = tierOf(states.get(q.id), now);
      return tier === Tier.Wrong || tier === Tier.Due;
    }).length;
    return { unit, domain: qs[0].domain, count: qs.length, t, review, r: rate(t) };
  });
  // 未回答は最後、回答済みは正答率の低い順
  rows.sort((a, b) => (a.r ?? 2) - (b.r ?? 2) || a.unit.localeCompare(b.unit, "ja"));

  return (
    <main className="screen">
      <div className="topbar"><Link to="/adult" className="back-link">← 戻る</Link></div>
      <div className="growth-head">
        <Hero pose="idle" size={100} />
        <div className="growth-head-body">
          <p className="status-title">{adultTitle(levelInfo(totalXp(history)).level)}</p>
          <XpBar info={levelInfo(totalXp(history))} />
        </div>
      </div>
      <section className="panel">
        <h2>分野別の熟練度</h2>
        <div className="adult-mastery">
          <MasteryRadar data={domainList.map((d) => ({ domain: d, value: mastery[d] ?? 0 }))} label="分野別の熟練度" />
          <table className="data-table">
            <thead><tr><th>分野</th><th className="num">熟練度</th><th className="num">正答率</th></tr></thead>
            <tbody>
              {domainList.map((d) => (
                <tr key={d}>
                  <td>{d}</td>
                  <td className="num">{mastery[d] ?? 0}</td>
                  <td className="num"><RateBar t={byDomain.get(d)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted small">熟練度 ＝ 直近20回の正答率 ×50 ＋ 復習の進み具合（全問題の箱の平均）×50。過去の最高値を表示（下がりません）。</p>
      </section>
      <h2>単元別</h2>
      <section className="panel">
        <table className="data-table">
          <thead><tr><th>単元</th><th>分野</th><th className="num">問題</th><th className="num">回答</th><th className="num">正答率</th><th className="num">要復習</th><th></th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.unit}>
                <td>{row.unit}</td>
                <td className="muted">{row.domain}</td>
                <td className="num">{row.count}</td>
                <td className="num">{row.t?.answered ?? 0}</td>
                <td className="num"><RateBar t={row.t} /></td>
                <td className="num">{row.review || ""}</td>
                <td>
                  <Link className="text-link" to={`/adult/play?${new URLSearchParams({ unit: row.unit, n: "10", s: "smart" })}`}>
                    出題
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
