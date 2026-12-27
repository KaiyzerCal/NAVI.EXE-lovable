import { Suspense, useEffect, useState, type ImgHTMLAttributes } from "react";
import { getNaviCharacter } from "@/components/navi-characters";
import { onFormError, skinFormUrl } from "@/lib/skinArt";
import type { FormId } from "@/lib/evolution";
import { STYLE_EVENT, skinStyle } from "@/lib/skinStyle";

/** The operator's chosen skin style, kept current wherever it's shown. */
export function useSkinStyle() {
  const [style, setStyle] = useState(skinStyle);
  useEffect(() => {
    const sync = () => setStyle(skinStyle());
    window.addEventListener(STYLE_EVENT, sync);
    return () => window.removeEventListener(STYLE_EVENT, sync);
  }, []);
  return style;
}

/** The moving version of a skin, if it has one. */
export function skinSprite(name: string | null | undefined) {
  // New operators carry DEFAULT, which shares Netop's look. "UFO Signal" is UFOSIGNAL.
  const key = String(name || "DEFAULT").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return getNaviCharacter(key === "DEFAULT" ? "NETOP" : key);
}

type Props = ImgHTMLAttributes<HTMLImageElement> & {
  name: string | null | undefined;
  /** Pixel size of the moving version. */
  size: number;
  animated?: boolean;
  /** Evolution form, for your own Navi. */
  form?: FormId;
};

/** A skin in the chosen style: the animated sprite or the 3D render. */
export default function SkinArt({ name, size, animated = true, alt = "", className, form = "base", onError, ...img }: Props) {
  const style = useSkinStyle();
  const Sprite = style === "animated" ? skinSprite(name) : null;
  const render = (
    <img src={skinFormUrl(name, form)} alt={alt} draggable={false} className={className} {...img}
      onError={form === "base" ? onError : onFormError(name)} />
  );
  if (!Sprite) return render;
  return (
    <Suspense fallback={<span className="block" style={{ width: size, height: size }} />}>
      <span role="img" aria-label={alt} className="block shrink-0" style={{ width: size, height: size }}>
        <Sprite size={size} animated={animated} />
      </span>
    </Suspense>
  );
}
