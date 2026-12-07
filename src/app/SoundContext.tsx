import { createContext, useCallback, useContext, type ReactNode } from "react";
import { sfx } from "../audio/sfx";
import { useSoundSetting } from "../storage/settings";

type SfxName = keyof typeof sfx;
interface SoundApi {
  on: boolean;
  setOn: (on: boolean) => void;
  play: (name: SfxName, arg?: number) => void;
}

const Ctx = createContext<SoundApi | null>(null);

export function SoundProvider({ children }: { children: ReactNode }) {
  const [on, setOn] = useSoundSetting();
  const play = useCallback(
    (name: SfxName, arg = 0) => {
      if (on) (sfx[name] as (n: number) => void)(arg);
    },
    [on],
  );
  return <Ctx.Provider value={{ on, setOn, play }}>{children}</Ctx.Provider>;
}

export function useSound(): SoundApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("SoundProvider の中で使ってください");
  return v;
}
