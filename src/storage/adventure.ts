import { normalize, type AdventureState } from "../engine/battle";
import { DUNGEONS } from "../features/adventure/dungeons";
import type { Mode } from "../schema/question";
import { load, save } from "./local";

/** ぼうけんの進み具合（DB にも同期する：syncKeys.ts） */
const key = (mode: Mode) => `adventure:${mode}`;

export const loadAdventure = (mode: Mode): AdventureState => normalize(load<AdventureState | null>(key(mode), null), DUNGEONS[mode]);
export const saveAdventure = (mode: Mode, s: AdventureState) => save(key(mode), s);
