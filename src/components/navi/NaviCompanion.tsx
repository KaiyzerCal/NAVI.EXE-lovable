import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from "framer-motion";
import NaviAvatar from "@/components/navi/NaviAvatar";
import { useAppData } from "@/contexts/AppDataContext";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { BUDDY_EVENT, TOGGLE_EVENT, buddyOn, type BuddyMoment } from "@/lib/naviBuddy";
import type { Mood } from "@/lib/navi";

type Act = BuddyMoment | "idle" | "wave" | "sleepy" | "poke";

/** How each moment moves, what face it wears, what floats up and what it says. */
const ACTS: Record<Act, { face: Mood["face"]; move: TargetAndTransition; bits?: string; say?: string }> = {
  idle: { face: "calm", move: { y: [0, -5, 0], rotate: 0, scale: 1, transition: { duration: 3.2, repeat: Infinity, ease: "easeInOut" } } },
  sleepy: { face: "sleepy", bits: "z", move: { y: [0, 2, 0], rotate: -8, scale: 0.95, transition: { duration: 4.5, repeat: Infinity, ease: "easeInOut" } } },
  wave: { face: "happy", move: { rotate: [0, -18, 16, -12, 8, 0], y: 0, scale: 1, transition: { duration: 1.4 } } },
  poke: { face: "happy", move: { scale: [1, 0.82, 1.16, 1], rotate: [0, 8, -8, 0], y: 0, transition: { duration: 0.6 } } },
  quest: { face: "happy", bits: "✦", say: "Quest down. Nice work.", move: { y: [0, -30, 0, -14, 0], rotate: [0, 12, -12, 0, 0], scale: 1, transition: { duration: 1.3 } } },
  level: { face: "fired", bits: "★", say: "LEVEL UP!", move: { rotate: [0, 360], scale: [1, 1.45, 1], y: [0, -26, 0], transition: { duration: 1.6 } } },
  streak: { face: "fired", bits: "▲", say: "The streak grows.", move: { y: [0, -18, 0, -18, 0], scale: [1, 1.15, 1], rotate: 0, transition: { duration: 1.2 } } },
  alert: { face: "calm", bits: "!", say: "Something new for you.", move: { y: [0, -16, 0, -8, 0], rotate: [0, -6, 6, 0, 0], scale: 1, transition: { duration: 0.9 } } },
  cheer: { face: "happy", bits: "♥", say: "Someone's cheering for you!", move: { y: [0, -22, 0, -22, 0], rotate: [0, -10, 10, -10, 0], scale: 1.1, transition: { duration: 1.8 } } },
};

/** Pages with a text box along the bottom, where it would be in the way. */
const HIDDEN = ["/mavis", "/inbox", "/hangout", "/party", "/guild"];

const isNight = () => { const h = new Date().getHours(); return h >= 23 || h < 6; };
const greeting = () => { const h = new Date().getHours(); return h < 6 ? "You're up late." : h < 12 ? "Morning. Ready when you are." : h < 18 ? "Good to see you." : "Evening. How did today go?"; };

export default function NaviCompanion() {
  const { user } = useAuth();
  const { profile } = useAppData();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const still = useReducedMotion();
  const [on, setOn] = useState(buddyOn);
  const [look, setLook] = useState<{ color: string; shape: number } | null>(null);
  const [act, setAct] = useState<Act>(isNight() ? "sleepy" : "idle");
  const [say, setSay] = useState("");
  const [blink, setBlink] = useState(false);
  const [beat, setBeat] = useState(0);
  const timer = useRef<number>();
  const dragged = useRef(false);

  const play = useCallback((next: Act, line?: string) => {
    window.clearTimeout(timer.current);
    setAct(next);
    setBeat((b) => b + 1);
    setSay(line ?? ACTS[next].say ?? "");
    timer.current = window.setTimeout(() => { setAct(isNight() ? "sleepy" : "idle"); setSay(""); }, 3500);
  }, []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const toggle = () => setOn(buddyOn());
    const react = (e: Event) => play((e as CustomEvent<BuddyMoment>).detail);
    window.addEventListener(TOGGLE_EVENT, toggle);
    window.addEventListener(BUDDY_EVENT, react);
    return () => { window.removeEventListener(TOGGLE_EVENT, toggle); window.removeEventListener(BUDDY_EVENT, react); };
  }, [play]);

  // Its chosen look, the same one it has on The Net.
  useEffect(() => {
    if (!user || !on) return;
    (supabase as any).rpc("navi_world").then(({ data }: any) => {
      const me = data?.navis?.find((n: any) => n.user_id === user.id);
      setLook({ color: me?.color ?? "#22d3ee", shape: me?.shape ?? 0 });
    });
  }, [user, on, pathname === "/net"]);

  // A wave the first time each day.
  useEffect(() => {
    if (!look) return;
    const today = new Date().toDateString();
    if (localStorage.getItem("navi.buddy.greeted") === today) return;
    localStorage.setItem("navi.buddy.greeted", today);
    play("wave", greeting());
  }, [look, play]);

  // Real progress: levels first, then streak, then anything that earned XP.
  const seen = useRef<{ xp: number; level: number; streak: number } | null>(null);
  const loadedId = (profile as any).id;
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
    if (now.level > was.level) play("level");
    else if (now.streak > was.streak) play("streak");
    else if (now.xp > was.xp) play("quest");
  }, [loadedId, (profile as any).xp_total, profile.operator_level, profile.navi_level, profile.current_streak, play]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (still) return;
    let open: number;
    const t = window.setInterval(() => { setBlink(true); open = window.setTimeout(() => setBlink(false), 140); }, 4200);
    return () => { window.clearInterval(t); window.clearTimeout(open); };
  }, [still]);

  if (!on || !look || HIDDEN.includes(pathname)) return null;
  const a = ACTS[act];

  return (
    <motion.div
      drag dragMomentum={false}
      onDragStart={() => { dragged.current = true; }}
      onDragEnd={() => window.setTimeout(() => { dragged.current = false; }, 50)}
      className="fixed bottom-20 right-5 z-40 touch-none select-none cursor-pointer"
    >
      <AnimatePresence>
        {say && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
            className="absolute bottom-full right-0 mb-2 w-max max-w-[200px] rounded-lg border border-border bg-card px-3 py-2 text-[11px] font-body shadow-lg">
            {say}
            {act === "poke" && (
              <button onClick={() => navigate("/mavis")} className="block mt-1 text-[10px] font-mono text-primary">CHAT →</button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
      <div className="relative">
        {a.bits && !still && [0, 1, 2].map((i) => (
          <motion.span key={`${beat}-${i}`} aria-hidden="true" className="absolute text-xs font-bold pointer-events-none"
            style={{ color: act === "cheer" ? "#f472b6" : look.color, left: 6 + i * 15, top: -4 }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: [0, 1, 0], y: -28 }}
            transition={{ duration: 1.8, delay: i * 0.35, repeat: act === "sleepy" ? Infinity : 1 }}>
            {a.bits}
          </motion.span>
        ))}
        <motion.button
          key={act === "idle" || act === "sleepy" ? act : `${act}-${beat}`}
          animate={still ? {} : a.move}
          onClick={() => { if (!dragged.current) play("poke", isNight() ? "Mm. Still here." : greeting()); }}
          aria-label={`${profile.navi_name ?? "NAVI"}, your companion`}
          className="block"
        >
          <NaviAvatar color={look.color} shape={look.shape} face={blink && (act === "idle" || act === "poke") ? "sleepy" : a.face} size={52} />
        </motion.button>
      </div>
    </motion.div>
  );
}
