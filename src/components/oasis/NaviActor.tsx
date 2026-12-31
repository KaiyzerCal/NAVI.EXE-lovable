import { Suspense, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { skinSprite, useSkinStyle } from "@/components/SkinArt";
import { onFormError, skinFormUrl } from "@/lib/skinArt";
import { shownForm, type FormId } from "@/lib/evolution";
import { GESTURES, personalityOf, type Emote } from "@/lib/naviEmotes";
import { useMyForm } from "@/hooks/useMyForm";
import { useAppData } from "@/contexts/AppDataContext";
import { supabase } from "@/integrations/supabase/client";

/** A Navi who lives in a world: whose it is and what it's called. */
export interface Resident { id: string; name: string }
export interface Look { skin: string | null; form: FormId; personality: string | null }

/** How each resident looks: your own as you set it, others from their public profile. */
export function useLooks(residents: Resident[]): Record<string, Look> {
  const { profile } = useAppData();
  const mine = useMyForm();
  const [others, setOthers] = useState<Record<string, Look>>({});
  const me = (profile as any).id as string | undefined;
  const ids = residents.map((r) => r.id).filter((id) => id && id !== me).join(",");
  useEffect(() => {
    if (!ids) return;
    let live = true;
    (supabase as any).from("public_profiles").select("id, equipped_skin, navi_level").in("id", ids.split(",")).then(({ data }: any) => {
      if (live && data) setOthers(Object.fromEntries(data.map((p: any) => [p.id, { skin: p.equipped_skin, form: shownForm(p.navi_level ?? 1, "", false), personality: null }])));
    });
    return () => { live = false; };
  }, [ids]);
  return { ...others, ...(me ? { [me]: { skin: profile.equipped_skin, form: mine, personality: profile.navi_personality } } : {}) };
}

const SIZE = 64;

/**
 * The Navi itself. The map moves the element it sits in and marks it data-walking / data-left;
 * a "greet" event on that element means it has run into another Navi.
 */
export default function NaviActor({ name, look, host }: { name: string; look?: Look; host: HTMLElement | null }) {
  const style = useSkinStyle();
  const still = useReducedMotion();
  const [act, setAct] = useState<Emote | null>(null);
  const [beat, setBeat] = useState(0);
  const timer = useRef<number>();
  const personality = look?.personality;

  const play = (e: Emote) => {
    window.clearTimeout(timer.current);
    setAct(e);
    setBeat((b) => b + 1);
    timer.current = window.setTimeout(() => setAct(null), 3000);
  };
  const habit = () => { const h = personalityOf(personality).habits; return h[Math.floor(Math.random() * h.length)]; };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (still) return;
    let next: number;
    const later = () => { next = window.setTimeout(() => { if (!document.hidden) play(habit()); later(); }, 7000 + Math.random() * 9000); };
    later();
    return () => window.clearTimeout(next);
  }, [still, personality]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const greet = () => play({ gesture: "wave", bits: "♥", say: "Hey!" });
    host?.addEventListener("greet", greet);
    return () => host?.removeEventListener("greet", greet);
  }, [host]); // eslint-disable-line react-hooks/exhaustive-deps

  const skin = look?.skin;
  const Sprite = style === "animated" ? skinSprite(skin) : null;
  const render = <img src={skinFormUrl(skin, look?.form)} onError={onFormError(skin)} alt="" draggable={false} className="h-full w-full object-contain" />;

  return (
    <div className="pointer-events-none flex flex-col items-center">
      <span className={`mb-1 max-w-[160px] rounded border border-border bg-black/85 px-2 py-1 text-[10px] font-body text-foreground ${act?.say ? "" : "invisible"}`}>{act?.say || "."}</span>
      <motion.button key={beat} animate={still || !act ? {} : GESTURES[act.gesture]} onClick={() => play(habit())}
        aria-label={`${name}, a Navi`} className="pointer-events-auto block select-none">
        <span className="navi-step block drop-shadow-[0_0_8px_hsl(var(--primary)/0.6)]" style={{ width: SIZE, height: SIZE }}>
          <span className="navi-face block h-full w-full">
            {Sprite ? <Suspense fallback={render}><Sprite size={SIZE} animated={!still} /></Suspense> : render}
          </span>
        </span>
      </motion.button>
      <span className="rounded bg-black/70 px-1 text-[10px] font-mono text-primary">{name}</span>
    </div>
  );
}

export const WALK_CSS = `
  @keyframes navi-step { 0%,100% { transform: translateY(0) rotate(-4deg) } 50% { transform: translateY(-7px) rotate(4deg) } }
  [data-walking="1"] .navi-step { animation: navi-step .5s ease-in-out infinite }
  [data-left="1"] .navi-face { transform: scaleX(-1) }
  @media (prefers-reduced-motion: reduce) { [data-walking="1"] .navi-step { animation: none } }
`;
