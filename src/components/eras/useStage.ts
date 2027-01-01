import { useEffect, useRef, useState } from "react";

/**
 * Mounts a game-engine scene in a box. The engine is only downloaded when a stage is opened,
 * and if it cannot start, the screen underneath keeps working.
 */
export function useStage<S>(load: () => Promise<{ scene: S; game: { destroy: (removeCanvas: boolean) => void } } | null>, box: React.RefObject<HTMLDivElement>) {
  const scene = useRef<S | null>(null);
  const [failed, setFailed] = useState(false);
  const loader = useRef(load);
  useEffect(() => {
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;
    let gone = false;
    loader.current().then((made) => {
      if (!made) return;
      if (gone) return made.game.destroy(true);
      scene.current = made.scene;
      game = made.game;
    }).catch(() => setFailed(true));
    return () => { gone = true; scene.current = null; game?.destroy(true); };
  }, [box]);
  return { scene, failed };
}
