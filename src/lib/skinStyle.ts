/** The two kinds of skin art: the moving sprite, or the 3D render. */
export type SkinStyle = "animated" | "render";
export const STYLE_EVENT = "navi:skin-style";
const KEY = "navi.buddy.style";

export const skinStyle = (): SkinStyle => (localStorage.getItem(KEY) === "render" ? "render" : "animated");
export function setSkinStyle(style: SkinStyle) {
  localStorage.setItem(KEY, style);
  window.dispatchEvent(new Event(STYLE_EVENT));
}
