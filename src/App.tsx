import { lazy, Suspense } from "react";
import { HashRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { SoundProvider } from "./app/SoundContext";
import { Home } from "./features/home/Home";
import { AdultHome } from "./features/adult/AdultHome";
import { AdultPlay } from "./features/adult/AdultPlay";
import { KidHome } from "./features/kid/KidHome";
import { KidPlay } from "./features/kid/KidPlay";
import { Zukan } from "./features/adventure/Zukan";

// グラフ（recharts）と親ページは、開いたときに読み込む（最初の表示を軽くするため）
const named = <K extends string>(p: Promise<Record<K, React.ComponentType>>, k: K) => p.then((m) => ({ default: m[k] }));
const KidGrowth = lazy(() => named(import("./features/kid/KidGrowth"), "KidGrowth"));
const AdultStats = lazy(() => named(import("./features/adult/AdultStats"), "AdultStats"));
const ParentLayout = lazy(() => named(import("./features/parent/ParentLayout"), "ParentLayout"));
const ParentHome = lazy(() => named(import("./features/parent/ParentHome"), "ParentHome"));
const ParentGenerate = lazy(() => named(import("./features/parent/ParentGenerate"), "ParentGenerate"));
const ParentImport = lazy(() => named(import("./features/parent/ParentImport"), "ParentImport"));
const ParentEdit = lazy(() => named(import("./features/parent/ParentEdit"), "ParentEdit"));
const ParentExport = lazy(() => named(import("./features/parent/ParentExport"), "ParentExport"));
const ParentSettings = lazy(() => named(import("./features/parent/ParentSettings"), "ParentSettings"));

function ModeLayout({ mode }: { mode: "kid" | "adult" }) {
  return (
    <div className="mode-root" data-mode={mode}>
      <Outlet />
    </div>
  );
}

export function App() {
  return (
    <SoundProvider>
      <HashRouter>
        <Suspense fallback={<div className="mode-root" data-mode="kid" />}>
        <Routes>
          <Route path="/" element={<div className="mode-root" data-mode="kid"><Home /></div>} />
          <Route path="/kid" element={<ModeLayout mode="kid" />}>
            <Route index element={<KidHome />} />
            <Route path="play" element={<KidPlay />} />
            <Route path="growth" element={<KidGrowth />} />
            <Route path="zukan" element={<Zukan mode="kid" />} />
          </Route>
          <Route path="/adult" element={<ModeLayout mode="adult" />}>
            <Route index element={<AdultHome />} />
            <Route path="play" element={<AdultPlay />} />
            <Route path="stats" element={<AdultStats />} />
            <Route path="zukan" element={<Zukan mode="adult" />} />
          </Route>
          <Route path="/parent" element={<ParentLayout />}>
            <Route index element={<ParentHome />} />
            <Route path="ai" element={<ParentGenerate />} />
            <Route path="import" element={<ParentImport />} />
            <Route path="q/:key" element={<ParentEdit />} />
            <Route path="export" element={<ParentExport />} />
            <Route path="settings" element={<ParentSettings />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </HashRouter>
    </SoundProvider>
  );
}
