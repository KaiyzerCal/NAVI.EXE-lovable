import { Suspense } from "react";
import { skinSprite } from "@/components/SkinArt";
import PixelMon from "./PixelMon";
import AppNavi from "./AppNavi";

/** Your Navi, or any program, in whatever skin it is wearing. */
export default function NaviFigure({ skin, px = 88, pixel = false, back = false }: { skin: string; art?: string; px?: number; pixel?: boolean; back?: boolean }) {
  // Unless it is wearing a captured program, it is the skin you chose in the app.
  if (skin === "NAVI") return <span className={back ? "inline-block -scale-x-100" : "inline-block"}><AppNavi px={px} /></span>;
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
