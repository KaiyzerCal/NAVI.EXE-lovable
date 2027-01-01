import { memo, useEffect, useRef } from "react";
import { SPECIES } from "@/lib/monsters";
import { draw, SHADES, SIZE } from "@/lib/pixelMon";

function PixelMon({ species, px = 96, back = false, dark = false }: { species: string; px?: number; back?: boolean; dark?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, SIZE, SIZE);
    const shades = SHADES[SPECIES[species].kind];
    draw(species).forEach((row, y) => row.forEach((v, x) => {
      if (v === null) return;
      c.fillStyle = dark ? "#1e293b" : shades[v];
      c.fillRect(x, y, 1, 1);
    }));
  }, [species, dark]);
  return <canvas ref={ref} width={SIZE} height={SIZE} role="img" aria-label={species} style={{ width: px, height: px, imageRendering: "pixelated", transform: back ? "scaleX(-1)" : undefined }} />;
}

export default memo(PixelMon);
