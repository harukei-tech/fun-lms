import { useCallback, useMemo, useState } from "react";
import { getBank } from "../../data/questionBank";

/** 問題バンクを読み、操作のあとに refresh() で読み直す */
export function useBank() {
  const [version, setVersion] = useState(0);
  const bank = useMemo(() => getBank(), [version]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  return { bank, refresh };
}
