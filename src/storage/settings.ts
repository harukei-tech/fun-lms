import { useCallback, useState } from "react";
import { load, save } from "./local";

export function useSoundSetting(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => load("sound", true));
  const set = useCallback((v: boolean) => {
    setOn(v);
    save("sound", v);
  }, []);
  return [on, set];
}
