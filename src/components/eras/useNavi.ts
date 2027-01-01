import { newestNavi, Navi } from "@/lib/oneNavi";
import { useEraSave } from "./useEraSave";

/** One Navi for every era, kept in its own save slot (0). */
export function useNavi() {
  const { save, update } = useEraSave<Navi>(0, "navi-one", newestNavi);
  return { navi: save, updateNavi: update };
}
