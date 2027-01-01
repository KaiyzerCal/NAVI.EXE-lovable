import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, type TargetAndTransition } from "framer-motion";
import { ROAM_SIZE, pickSpot, stepOut, type Spot } from "@/lib/naviRoam";
import { GESTURES, WEIGHT, emoteFor, inVoice, personalityOf, type BuddyMoment, type Emote } from "@/lib/naviEmotes";
import { skinSprite, useSkinStyle } from "@/components/SkinArt";
import { onFormError, skinFormUrl } from "@/lib/skinArt";
import { useMyForm } from "@/hooks/useMyForm";
import { useNaviLines } from "@/hooks/useNaviLines";
import type { Kind } from "@/lib/lines";
import { useAppData } from "@/contexts/AppDataContext";
import { BUDDY_EVENT, TOGGLE_EVENT, buddyOn, buddyRoams } from "@/lib/naviBuddy";

const REST: Record<"idle" | "sleepy", TargetAndTransition> = {
  idle: { x: 0, y: [0, -5, 0], rotate: 0, rotateY: 0, skewX: 0, scale: 1, scaleY: 1, opacity: 1, transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" } },
  sleepy: { x: 0, y: [0, 2, 0], rotate: -8, rotateY: 0, skewX: 0, scale: 0.95, scaleY: 1, opacity: 1, transition: { duration: 4.5, repeat: Infinity, ease: "easeInOut" } },
};

/** Pages with a text box along the bottom, where it would be in the way. */
const HIDDEN = ["/eras", "/mavis", "/inbox", "/hangout", "/party", "/guild"];

const isNight = () => { const h = new Date().getHours(); return h >= 23 || h < 6; };
const greeting = () => { const h = new Date().getHours(); return h < 6 ? "You're up late." : h < 12 ? "Morning. Ready when you are." : h < 18 ? "Good to see you." : "Evening. How did today go?"; };

export default function NaviCompanion() {
  const { profile } = useAppData();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const still = useReducedMotion();
  const [on, setOn] = useState(buddyOn);
  const style = useSkinStyle();
  const myForm = useMyForm();
  const [act, setAct] = useState<Emote | null>(null);
  const [poked, setPoked] = useState(false);
  const [beat, setBeat] = useState(0);
  const timer = useRef<number>();
  const dragged = useRef(false);
  const busy = useRef(-1);
  const pokes = useRef(0);
  const personality = profile.navi_personality;
  const myId = (profile as any).id as string | undefined;
  const speech = useNaviLines(myId ? [myId] : [], myId);
  // Read through a ref so freshly written lines don't restart the timers.
  const lines = useRef<Partial<Record<Kind, string[]>>>({});
  lines.current = (myId && speech[myId]?.lines) || {};
  const [roams, setRoams] = useState(buddyRoams);
  const [scrolling, setScrolling] = useState(false);
  const [side, setSide] = useState<"left" | "right">("right");
  const screen = () => ({ w: window.innerWidth, h: window.innerHeight });
  const home = useRef<Spot>(stepOut(screen(), { x: window.innerWidth, y: window.innerHeight - 170 }));
  const x = useMotionValue(home.current.x);
  const y = useMotionValue(home.current.y);
  const heldUntil = useRef(0);

  const glide = useCallback((to: Spot, seconds: number) => {
    setSide(to.x < window.innerWidth / 2 ? "left" : "right");
    const how = { duration: still ? 0 : seconds, ease: "easeInOut" as const };
    animate(x, to.x, how);
    animate(y, to.y, how);
  }, [still, x, y]);

  const play = useCallback((emote: Emote, weight = 0, fromPoke = false) => {
    if (weight < busy.current) return;
    busy.current = weight;
    window.clearTimeout(timer.current);
    setAct(emote);
    setPoked(fromPoke);
    setBeat((b) => b + 1);
    timer.current = window.setTimeout(() => { busy.current = -1; setAct(null); setPoked(false); }, 3500);
  }, []);
  const notice = useCallback((moment: BuddyMoment) =>
    play(inVoice(emoteFor(personality, moment), lines.current[moment as Kind]), WEIGHT[moment]), [play, personality]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const toggle = () => { setOn(buddyOn()); setRoams(buddyRoams()); };
    const react = (e: Event) => notice((e as CustomEvent<BuddyMoment>).detail);
    window.addEventListener(TOGGLE_EVENT, toggle);
    window.addEventListener(BUDDY_EVENT, react);
    return () => { window.removeEventListener(TOGGLE_EVENT, toggle); window.removeEventListener(BUDDY_EVENT, react); };
  }, [notice]);

  // A wave the first time each day.
  const loadedId = (profile as any).id;
  useEffect(() => {
    if (!loadedId) return;
    const today = new Date().toDateString();
    if (localStorage.getItem("navi.buddy.greeted") === today) return;
    localStorage.setItem("navi.buddy.greeted", today);
    play({ gesture: "wave", bits: "", say: greeting() });
  }, [loadedId, play]);

  // Real progress: levels first, then streak, then anything that earned XP.
  const seen = useRef<{ xp: number; level: number; streak: number } | null>(null);
  useEffect(() => {
    if (!loadedId) return;
    const now = {
      xp: Number((profile as any).xp_total ?? 0),
      level: Number(profile.operator_level ?? 1) + Number(profile.navi_level ?? 1),
      streak: Number(profile.current_streak ?? 0),
    };
    const was = seen.current;
    seen.current = now;
    if (!was) return;
    if (now.level > was.level) notice("level");
    else if (now.streak > was.streak) notice("streak");
    else if (now.xp > was.xp) notice("quest");
  }, [loadedId, (profile as any).xp_total, profile.operator_level, profile.navi_level, profile.current_streak, notice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Every so often it does something of its own, in character. Not while asleep.
  useEffect(() => {
    if (still || !on) return;
    let next: number;
    const later = () => {
      next = window.setTimeout(() => {
        const habits = personalityOf(personality).habits;
        const habit = habits[Math.floor(Math.random() * habits.length)];
        // Mostly talks as it moves; now and then it just moves.
        if (!isNight() && !document.hidden) play(Math.random() < 0.75 ? inVoice(habit, lines.current.idle) : habit);
        later();
      }, 14_000 + Math.random() * 14_000);
    };
    later();
    return () => window.clearTimeout(next);
  }, [still, on, personality, play]);

  // Tapping it goes through its own moves one by one.
  const poke = () => {
    if (dragged.current) return;
    const habits = personalityOf(personality).habits;
    const habit = habits[pokes.current++ % habits.length];
    const said = inVoice(habit, lines.current.poke);
    play({ ...said, say: isNight() ? "Mm. Still here." : said.say || greeting() }, 1, true);
  };

  // It wanders from edge to edge on its own, unless it was just put somewhere.
  useEffect(() => {
    if (still || !on || !roams || act) return;
    let next: number;
    const later = (ms: number) => {
      next = window.setTimeout(() => {
        if (Date.now() >= heldUntil.current && !document.hidden && !isNight()) {
          home.current = pickSpot(screen());
          glide(home.current, 3);
        }
        later(7000 + Math.random() * 8000);
      }, ms);
    };
    later(2500);
    return () => window.clearTimeout(next);
  }, [still, on, roams, act, glide]);

  // Comes into view to react, then goes back to its spot.
  useEffect(() => {
    glide(act ? stepOut(screen(), { x: x.get(), y: y.get() }) : home.current, 0.5);
  }, [act, glide, x, y]);

  // Out of the way while the page is being read.
  useEffect(() => {
    let done: number;
    const onScroll = () => {
      setScrolling(true);
      window.clearTimeout(done);
      done = window.setTimeout(() => setScrolling(false), 900);
    };
    const onResize = () => { home.current = stepOut(screen(), home.current); glide(home.current, 0); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => { window.clearTimeout(done); window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", onResize); };
  }, [glide]);

  if (!on || !loadedId || HIDDEN.includes(pathname)) return null;
  const sleeping = !act && isNight();
  const bits = act?.bits ?? (sleeping ? "z" : "");
  const say = act?.say ?? "";
  const skin = profile.equipped_skin;
  const Sprite = style === "animated" ? skinSprite(skin) : null;
  const render = <img src={skinFormUrl(skin, myForm)} onError={onFormError(skin)} alt="" draggable={false} className="w-full h-full object-contain" />;

  return (
    <motion.div
      drag dragMomentum={false}
      onDragStart={() => { dragged.current = true; }}
      onDragEnd={() => {
        // Stays where it's put for a minute.
        home.current = { x: x.get(), y: y.get() };
        heldUntil.current = Date.now() + 60_000;
        window.setTimeout(() => { dragged.current = false; }, 50);
      }}
      style={{ x, y, width: ROAM_SIZE, height: ROAM_SIZE }}
      animate={{ opacity: scrolling && !act ? 0.15 : 1 }}
      className={`fixed left-0 top-0 z-40 touch-none select-none cursor-pointer ${scrolling && !act ? "pointer-events-none" : ""}`}
    >
      <AnimatePresence>
        {say && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className={`absolute bottom-full ${side === "left" ? "left-0" : "right-0"} mb-6 w-max max-w-[200px] rounded-lg border border-border bg-card px-3 py-2 text-[11px] font-body shadow-lg`}>
            {say}
            {poked && (
              <button onClick={() => navigate("/mavis")} className="block mt-1 text-[10px] font-mono text-primary">CHAT →</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <motion.div className="relative" animate={{ scale: act ? 1.35 : 1 }}>
        {bits && !still && [0, 1, 2].map((i) => (
          <motion.span key={`${beat}-${i}`} aria-hidden="true" className="absolute text-xs font-bold pointer-events-none"
            style={{ color: bits === "♥" ? "#f472b6" : "hsl(var(--primary))", left: 6 + i * 18, top: -4 }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 1, 0], y: -28 }}
            transition={{ duration: 1.8, delay: i * 0.35, repeat: sleeping ? Infinity : 1 }}>
            {bits}
          </motion.span>
        ))}
        <motion.button
          key={act ? beat : sleeping ? "sleepy" : "idle"}
          animate={still ? {} : act ? GESTURES[act.gesture] : REST[sleeping ? "sleepy" : "idle"]}
          onClick={poke}
          aria-label={`${profile.navi_name ?? "NAVI"}, your companion`}
          className="block"
        >
          <span className="block w-[68px] h-[68px] drop-shadow-[0_0_8px_hsl(var(--primary)/0.5)]">
            {Sprite ? <Suspense fallback={render}><Sprite size={68} animated={!still} /></Suspense> : render}
          </span>
        </motion.button>
      </motion.div>
    </motion.div>
  );
}
