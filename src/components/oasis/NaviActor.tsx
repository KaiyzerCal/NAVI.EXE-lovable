import { Suspense, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { skinSprite, useSkinStyle } from "@/components/SkinArt";
import { onFormError, skinFormUrl } from "@/lib/skinArt";
import { shownForm, type FormId } from "@/lib/evolution";
import { GESTURES, inVoice, personalityOf, type Emote } from "@/lib/naviEmotes";
import { useNaviLines } from "@/hooks/useNaviLines";
import type { Lines } from "@/lib/lines";
import { useMyForm } from "@/hooks/useMyForm";
import { useAppData } from "@/contexts/AppDataContext";
import { supabase } from "@/integrations/supabase/client";

/** A Navi who lives in a world: whose it is and what it's called. */
export interface Resident { id: string; name: string }
export interface Look { skin: string | null; form: FormId; personality: string | null; lines?: Lines }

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
  const looks: Record<string, Look> = { ...others, ...(me ? { [me]: { skin: profile.equipped_skin, form: mine, personality: profile.navi_personality } } : {}) };
  const speech = useNaviLines(residents.map((r) => r.id), me);
  for (const [id, s] of Object.entries(speech)) {
    if (looks[id]) looks[id] = { ...looks[id], personality: looks[id].personality ?? s.personality, lines: s.lines };
  }
  return looks;
}

const SIZE = 64;

/** What a Navi does when it stops somewhere. */
const ACTIVITIES: Emote[] = [
  { gesture: "think", bits: "", say: "Hmm. Taking a look." },
  { gesture: "nod", bits: "", say: "Checking the build." },
  { gesture: "bow", bits: "", say: "Tidying up." },
  { gesture: "shy", bits: "", say: "Just taking it in." },
];

/**
 * The Navi itself. The map moves the element it sits in and marks it data-walking / data-left.
 * Events on that element: "arrive" when it stops somewhere, "greet" when it meets another Navi.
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
  const lines = useRef<Lines>({});
  lines.current = look?.lines ?? {};
  const habit = () => { const h = personalityOf(personality).habits; return h[Math.floor(Math.random() * h.length)]; };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  // While standing about, it has something to say now and then.
  useEffect(() => {
    if (still) return;
    let next: number;
    const later = () => {
      next = window.setTimeout(() => {
        if (!document.hidden && host?.dataset.walking !== "1") play(inVoice(habit(), lines.current.idle));
        later();
      }, 5000 + Math.random() * 6000);
    };
    later();
    return () => window.clearTimeout(next);
  }, [still, host, personality]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let reply: number;
    const arrive = () => play(inVoice(Math.random() < 0.6 ? ACTIVITIES[Math.floor(Math.random() * ACTIVITIES.length)] : habit(), lines.current.arrive));
    // The one who speaks first says hello; the other answers a moment later.
    const greet = (e: Event) => {
      const first = (e as CustomEvent<boolean>).detail;
      reply = window.setTimeout(() => play(inVoice({ gesture: "wave", bits: "", say: first ? "Hey!" : "Good to see you." }, lines.current[first ? "greet" : "reply"])), first ? 0 : 1600);
    };
    host?.addEventListener("arrive", arrive);
    host?.addEventListener("greet", greet);
    return () => { window.clearTimeout(reply); host?.removeEventListener("arrive", arrive); host?.removeEventListener("greet", greet); };
  }, [host, personality]); // eslint-disable-line react-hooks/exhaustive-deps

  const skin = look?.skin;
  const Sprite = style === "animated" ? skinSprite(skin) : null;
  const picture = (cut: string) => (
    <img src={skinFormUrl(skin, look?.form)} onError={onFormError(skin)} alt="" draggable={false} className={`absolute inset-0 h-full w-full object-contain ${cut}`} />
  );
  // A full-body picture is cut at the hips, so each leg can step by itself.
  const cutout = <>{picture("navi-leg navi-leg-l")}{picture("navi-leg navi-leg-r")}{picture("navi-torso")}</>;
  // Animated sprites are drawn without legs, so they get a pair.
  const sprite = Sprite && (
    <>
      <span className="navi-leg navi-leg-l navi-peg" style={{ left: "36%" }} />
      <span className="navi-leg navi-leg-r navi-peg" style={{ left: "54%" }} />
      <span className="navi-torso absolute inset-0" style={{ top: "-6%" }}>
        <Suspense fallback={null}><Sprite size={SIZE} animated={!still} /></Suspense>
      </span>
    </>
  );

  return (
    <div className="pointer-events-none flex flex-col items-center">
      <span className={`mb-1 max-w-[160px] rounded border border-border bg-black/85 px-2 py-1 text-[10px] font-body text-foreground ${act?.say ? "" : "invisible"}`}>{act?.say || "."}</span>
      <motion.button key={beat} animate={still || !act ? {} : GESTURES[act.gesture]} onClick={() => play(inVoice(habit(), lines.current.poke))}
        aria-label={`${name}, a Navi`} className="pointer-events-auto relative block select-none">
        <span className="navi-shadow absolute bottom-0 left-1/2 h-2 w-10 -translate-x-1/2 rounded-[50%] bg-black/70" />
        <span className="navi-step relative block drop-shadow-[0_0_8px_hsl(var(--primary)/0.6)]" style={{ width: SIZE, height: SIZE }}>
          <span className="navi-face relative block h-full w-full">{sprite || cutout}</span>
        </span>
      </motion.button>
      <span className="rounded bg-black/70 px-1 text-[10px] font-mono text-primary">{name}</span>
    </div>
  );
}

export const WALK_CSS = `
  .navi-torso { clip-path: inset(0 0 25% 0) }
  .navi-peg { position: absolute; bottom: 0; width: 11%; height: 34%; border-radius: 6px; background: linear-gradient(hsl(var(--primary) / .55), hsl(var(--primary) / .9)) }
  img.navi-leg-l { clip-path: inset(72% 50% 0 0) }
  img.navi-leg-r { clip-path: inset(72% 0 0 50%) }
  .navi-leg-l { transform-origin: 42% 72% } .navi-leg-r { transform-origin: 58% 72% }
  .navi-peg { transform-origin: 50% 0 }
  .navi-torso { transform-origin: 50% 75% }
  @keyframes navi-stride { 0%,100% { transform: rotate(14deg) } 25% { transform: rotate(0) } 50% { transform: rotate(-14deg) } 75% { transform: rotate(0) translateY(-7%) } }
  @keyframes navi-sway { 0%,50%,100% { transform: translateY(0) rotate(3deg) } 25%,75% { transform: translateY(-3%) rotate(3deg) } }
  @keyframes navi-breathe { 0%,100% { transform: scaleY(1) } 50% { transform: scaleY(1.025) } }
  .navi-torso { animation: navi-breathe 3s ease-in-out infinite }
  [data-walking="1"] .navi-leg-l { animation: navi-stride .8s linear infinite }
  [data-walking="1"] .navi-leg-r { animation: navi-stride .8s linear -.4s infinite }
  [data-walking="1"] .navi-torso { animation: navi-sway .8s ease-in-out infinite }
  [data-left="1"] .navi-face { transform: scaleX(-1) }
  @media (prefers-reduced-motion: reduce) { .navi-leg, .navi-torso { animation: none !important } }
`;
