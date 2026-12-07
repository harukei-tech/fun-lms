import { Link } from "react-router-dom";
import { Hero } from "../kid/Hero";

export function Home() {
  return (
    <main className="screen home" data-mode="kid">
      <h1 className="home-title">だれが あそぶ？</h1>
      <div className="home-choices">
        <Link to="/kid" className="home-card home-card-kid">
          <Hero pose="idle" size={110} />
          <span>さんすう・かんじ<br />ぼうけん</span>
        </Link>
        <Link to="/adult" className="home-card home-card-adult">
          <span className="home-card-hero">
            <Hero pose="idle" size={110} />
            <span className="home-card-badge" aria-hidden="true">🔐</span>
          </span>
          <span>支援士<br />クエスト</span>
        </Link>
      </div>
      <Link to="/parent" className="parent-link">保護者・問題管理</Link>
    </main>
  );
}
