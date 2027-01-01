import { Suspense } from "react";
import { skinSprite } from "@/components/SkinArt";
import PixelMon from "./PixelMon";

/** Your Navi, or any program, in whatever skin it is wearing. */
export default function NaviFigure({ skin, art, px = 88, pixel = false, back = false }: { skin: string; art?: string; px?: number; pixel?: boolean; back?: boolean }) {
  if (skin === "NAVI") return art ? <img src={art} alt="" style={{ height: px }} className="w-auto" /> : <span className="block rounded-full bg-cyan-400" style={{ width: px / 2, height: px / 2 }} />;
  const Sprite = pixel ? undefined : skinSprite(skin);
  if (!Sprite) return <PixelMon species={skin} px={px} back={back} />;
  return (
    <Suspense fallback={null}>
      <span className={back ? "inline-block -scale-x-100" : "inline-block"}>
        <Sprite size={px} animated />
      </span>
    </Suspense>
  );
}
