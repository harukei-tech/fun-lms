import { useMemo } from "react";
import { Link } from "react-router-dom";
import { growthRoom, kidTitle, levelInfo, totalXp } from "../../engine/growth";
import { updateMastery } from "../../storage/growth";
import { loadHistory } from "../../storage/progress";
import { MasteryRadar } from "../growth/MasteryRadar";
import { XpBar } from "../growth/XpBar";
import { Hero } from "./Hero";
import { kidDomainLabel, kidDomains, kidPool } from "./kidData";

export { kidDomainLabel } from "./kidData";


export function KidGrowth() {
  const domainList = useMemo(kidDomains, []);
  const mastery = useMemo(() => updateMastery("kid", kidPool(), domainList), [domainList]);
  const lv = levelInfo(totalXp(loadHistory("kid")));
  const room = growthRoom(mastery, domainList);

  return (
    <main className="screen kid-growth">
      <div className="topbar"><Link to="/kid" className="back-link">← もどる</Link></div>
      <div className="growth-head">
        <Hero pose="idle" size={100} />
        <div className="growth-head-body">
          <p className="kid-title">{kidTitle(lv.level)}</p>
          <XpBar info={lv} label={`つぎの レベルまで あと ${lv.span - lv.into}`} />
        </div>
      </div>

      <section className="kid-panel">
        <h2>つよさ チャート</h2>
        <MasteryRadar data={domainList.map((d) => ({ domain: kidDomainLabel(d), value: mastery[d] ?? 0 }))} label="つよさ チャート" />
        <ul className="mastery-list">
          {domainList.map((d) => (
            <li key={d}>
              <span className="mastery-name">{kidDomainLabel(d)}</span>
              <span className="mastery-meter"><span style={{ width: `${mastery[d] ?? 0}%` }} /></span>
              {room.includes(d) && <span className="nobishiro">のびしろ！</span>}
            </li>
          ))}
        </ul>
        {room.length > 0 && (
          <p className="bubble">
            「{room.map(kidDomainLabel).join("」「")}」は のびしろ たっぷり！<br />ここを のばすと もっと つよく なれるよ！
          </p>
        )}
      </section>
    </main>
  );
}
