import type { TargetAndTransition } from "framer-motion";

/** Things that happen to the operator that the on-screen Navi notices. */
export type BuddyMoment =
  | "quest" | "level" | "streak" | "alert" | "cheer" | "message" | "reward" | "reminder"
  | "mission" | "spar" | "win" | "loss" | "draw";

export type Gesture =
  | "nod" | "bow" | "hop" | "doubleHop" | "dance" | "spin" | "flip" | "shake" | "wiggle"
  | "think" | "shy" | "puff" | "dash" | "vanish" | "droop" | "wave"
  | "laugh" | "stretch" | "peek" | "salute" | "shrug" | "pump" | "moonwalk";

/** Whole-body moves, so they work on every skin in either style. */
export const GESTURES: Record<Gesture, TargetAndTransition> = {
  nod: { y: [0, 8, 0, 8, 0], rotate: 0, scale: 1, transition: { duration: 0.9 } },
  bow: { rotate: [0, 28, 28, 0], y: [0, 8, 8, 0], transition: { duration: 1.4 } },
  hop: { y: [0, -24, 0], scale: 1, rotate: 0, transition: { duration: 0.7 } },
  doubleHop: { y: [0, -28, 0, -20, 0], scaleY: [1, 1.1, 0.88, 1.08, 1], transition: { duration: 1.2 } },
  dance: { x: [0, -14, 14, -14, 14, 0], rotate: [0, -16, 16, -16, 16, 0], y: [0, -8, 0, -8, 0, 0], transition: { duration: 1.8 } },
  spin: { rotate: [0, 360], scale: [1, 1.2, 1], transition: { duration: 1.1 } },
  flip: { rotateY: [0, 360, 720], y: [0, -34, 0], scale: [1, 1.35, 1], transition: { duration: 1.6 } },
  shake: { x: [0, -9, 9, -9, 9, -5, 0], rotate: 0, transition: { duration: 0.8 } },
  wiggle: { rotate: [0, -14, 14, -10, 10, 0], scale: [1, 1.08, 1], transition: { duration: 1 } },
  think: { rotate: [0, -14, -14, -6, -14, 0], y: [0, -4, -4, -4, -4, 0], transition: { duration: 2.4 } },
  shy: { scale: [1, 0.72, 0.72, 1], y: [0, 14, 14, 0], rotate: [0, -10, 8, 0], transition: { duration: 1.8 } },
  puff: { scale: [1, 1.38, 1.3, 1.38, 1], y: [0, -10, -10, -10, 0], transition: { duration: 1.5 } },
  dash: { x: [0, -70, -70, 0], skewX: [0, 14, -14, 0], transition: { duration: 1.1 } },
  vanish: { opacity: [1, 0.05, 0.05, 1], scale: [1, 0.7, 0.7, 1], transition: { duration: 1.6 } },
  droop: { y: [0, 12, 12, 0], rotate: [0, 18, 18, 0], scaleY: [1, 0.86, 0.86, 1], opacity: [1, 0.75, 0.75, 1], transition: { duration: 2.4 } },
  wave: { rotate: [0, -18, 16, -12, 8, 0], y: 0, scale: 1, transition: { duration: 1.4 } },
  laugh: { y: [0, -6, 0, -6, 0, -6, 0], rotate: [0, -6, 6, -6, 6, -3, 0], transition: { duration: 1.3 } },
  stretch: { scaleY: [1, 1.25, 1.25, 0.95, 1], y: [0, -9, -9, 0, 0], transition: { duration: 1.8 } },
  peek: { x: [0, 16, 16, -16, -16, 0], rotate: [0, 12, 12, -12, -12, 0], transition: { duration: 2.2 } },
  salute: { rotate: [0, -10, -10, -10, 0], scaleY: [1, 1.08, 1.08, 1.08, 1], y: [0, -5, -5, -5, 0], transition: { duration: 1.3 } },
  shrug: { y: [0, -9, -9, 0], scaleY: [1, 0.92, 0.92, 1], rotate: [0, 7, -7, 0], transition: { duration: 1.2 } },
  pump: { y: [0, 6, -22, 0], scale: [1, 0.92, 1.22, 1], rotate: [0, 0, -12, 0], transition: { duration: 0.9 } },
  moonwalk: { x: [0, 26, 26, -26, -26, 0], skewX: [0, -10, 0, 10, 0, 0], transition: { duration: 2.4 } },
};

export type Emote = { gesture: Gesture; bits: string; say: string };

type Personality = {
  /** Small moves it makes on its own, now and then. */
  habits: Emote[];
  moments: Record<BuddyMoment, [Gesture, string]>;
};

const BITS: Record<BuddyMoment, string> = {
  quest: "✦", level: "★", streak: "▲", alert: "!", cheer: "♥", message: "✉", reward: "◆",
  reminder: "⏰", mission: "⚑", spar: "⚔", win: "♛", loss: "…", draw: "=",
};

const e = (gesture: Gesture, bits: string, say = ""): Emote => ({ gesture, bits, say });

export const PERSONALITIES: Record<string, Personality> = {
  GUARDIAN: {
    habits: [e("nod", "✓", "I've got your back."), e("think", "?", "Keeping watch."), e("wave", "", "Still with you.")],
    moments: {
      quest: ["nod", "Well done. That counts."], level: ["puff", "You've grown. I'm proud of you."], streak: ["doubleHop", "Steady. That's how it's done."],
      alert: ["hop", "Heads up."], cheer: ["bow", "Someone's in your corner."], message: ["wave", "A message for you."],
      reward: ["nod", "You earned this."], reminder: ["shake", "Don't let this one slip."], mission: ["bow", "Mission update. Ready."],
      spar: ["puff", "Stand firm. We've got this."], win: ["dance", "Victory. Well fought."], loss: ["nod", "Good fight. We go again."], draw: ["bow", "Evenly matched."],
    },
  },
  HYPE: {
    habits: [e("dance", "♪", "Let's gooo!"), e("doubleHop", "⚡", "What are we doing next?!"), e("spin", "✦", "Can't sit still!")],
    moments: {
      quest: ["dance", "BOOM! Quest smashed!"], level: ["flip", "LEVEL UP!! LET'S GOOO!"], streak: ["spin", "STREAK ON FIRE!"],
      alert: ["doubleHop", "Ooh, ooh, look!"], cheer: ["dance", "They're hyping you up!"], message: ["doubleHop", "You got a message!"],
      reward: ["flip", "LOOT! Show me!"], reminder: ["shake", "Yo, don't forget!"], mission: ["dash", "Mission time! Move!"],
      spar: ["dash", "FIGHT TIME!"], win: ["flip", "WE WON!!!"], loss: ["shake", "Nah. REMATCH."], draw: ["wiggle", "A tie?! Run it back!"],
    },
  },
  COMPANION: {
    habits: [e("wiggle", "♥", "I like being here with you."), e("shy", "", "How are you doing?"), e("wave", "♥", "Hi.")],
    moments: {
      quest: ["hop", "You did it. How does it feel?"], level: ["dance", "Look how far you've come."], streak: ["wiggle", "Day after day. That's you."],
      alert: ["hop", "Something for you."], cheer: ["wiggle", "See? People care about you."], message: ["wave", "Someone's thinking of you."],
      reward: ["wiggle", "A little something for you."], reminder: ["nod", "A gentle nudge."], mission: ["hop", "Something to do together."],
      spar: ["shy", "Be careful out there."], win: ["dance", "You won! I'm so happy."], loss: ["droop", "It's okay. I'm still proud of you."], draw: ["nod", "You both did well."],
    },
  },
  ROGUE: {
    habits: [e("think", "…", "Oh, we're idling? Bold."), e("vanish", "", "Miss me?"), e("wiggle", "~", "I'm not bored. You're bored.")],
    moments: {
      quest: ["spin", "Look at you, doing things."], level: ["flip", "Level up. Try not to let it go to your head."], streak: ["wiggle", "Still going? Suspicious."],
      alert: ["shake", "Somebody wants you. Weird."], cheer: ["shy", "Ugh, wholesome."], message: ["hop", "Mail. Probably important. Probably."],
      reward: ["dash", "Free stuff. Mine now? Fine, yours."], reminder: ["shake", "You said you'd do it."], mission: ["nod", "A mission. Try to keep up."],
      spar: ["dash", "Time to embarrass someone."], win: ["dance", "Too easy."], loss: ["vanish", "We never speak of this."], draw: ["shake", "A draw. Thrilling."],
    },
  },
  SHADOW: {
    habits: [e("vanish", "", "I was never gone."), e("think", "◈", "The quiet tells me things."), e("bow", "", "")],
    moments: {
      quest: ["nod", "It is done."], level: ["vanish", "Something in you has changed."], streak: ["spin", "The chain holds."],
      alert: ["vanish", "A signal."], cheer: ["bow", "Another watches over you."], message: ["vanish", "A whisper reached us."],
      reward: ["spin", "The dark provides."], reminder: ["nod", "The hour approaches."], mission: ["bow", "The path opens."],
      spar: ["dash", "Strike unseen."], win: ["vanish", "As foreseen."], loss: ["droop", "Even shadows learn."], draw: ["think", "Balance."],
    },
  },
  SAGE: {
    habits: [e("think", "?", "Running the numbers."), e("nod", "◈", "One small step still counts."), e("think", "≡", "Reviewing today's plan.")],
    moments: {
      quest: ["nod", "Logged. Momentum is up."], level: ["spin", "New level. New options."], streak: ["nod", "Consistency compounds."],
      alert: ["think", "New information."], cheer: ["nod", "Social support. It helps."], message: ["think", "A message to consider."],
      reward: ["hop", "A fair return on effort."], reminder: ["shake", "Timing matters here."], mission: ["think", "Objective updated. Let's plan."],
      spar: ["think", "Easy one first."], win: ["bow", "The plan worked."], loss: ["think", "Useful data. Adjust and retry."], draw: ["think", "Statistically close."],
    },
  },
};

/** More of its own little moves, on top of the ones above. */
const MORE: Record<string, Emote[]> = {
  GUARDIAN: [e("salute", "", "On watch."), e("stretch", "", "Stay loose."), e("peek", "?", "All clear.")],
  HYPE: [e("pump", "⚡", "YES!"), e("moonwalk", "♪", "Watch this."), e("laugh", "✦", "Ha! Love it.")],
  COMPANION: [e("laugh", "♥", "Hehe."), e("peek", "", "Peekaboo."), e("stretch", "", "Cozy in here.")],
  ROGUE: [e("shrug", "~", "Eh."), e("moonwalk", "", "Too smooth."), e("peek", "", "Didn't see that.")],
  SHADOW: [e("peek", "◈", "Something stirs."), e("shrug", "", "It matters little."), e("salute", "", "")],
  SAGE: [e("stretch", "", "Thinking time."), e("peek", "?", "Curious."), e("salute", "◈", "Noted.")],
};
for (const [id, extra] of Object.entries(MORE)) PERSONALITIES[id].habits.push(...extra);

const pickOne = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** The same move, said in this Navi's own words when it has some for the occasion. */
export function inVoice(emote: Emote, lines: string[] | undefined): Emote {
  return lines?.length ? { ...emote, say: pickOne(lines) } : emote;
}

export const personalityOf = (id: string | null | undefined) => PERSONALITIES[String(id ?? "").toUpperCase()] ?? PERSONALITIES.GUARDIAN;

export function emoteFor(personality: string | null | undefined, moment: BuddyMoment): Emote {
  const [gesture, say] = personalityOf(personality).moments[moment];
  return { gesture, say, bits: BITS[moment] };
}

/** Which moment a notification is. */
export function momentFor(n: { type?: string; title?: string; metadata?: { key?: unknown } | null }): BuddyMoment {
  const key = String(n.metadata?.key ?? "");
  const type = String(n.type ?? "");
  if (key.startsWith("cheer:")) return "cheer";
  if (key.startsWith("spar-done:")) return /won/i.test(n.title ?? "") ? "win" : /lost/i.test(n.title ?? "") ? "loss" : "draw";
  if (/^(spar|raid)/.test(key) || type === "RAID") return "spar";
  if (type === "DM") return "message";
  if (type === "REMINDER" || type === "CHECKIN") return "reminder";
  if (type === "LOOT" || type === "ACHIEVEMENT") return "reward";
  if (type === "MISSION" || /^(mission|plan|duo)/.test(key)) return "mission";
  return "alert";
}

/** Bigger news isn't cut off by smaller news arriving right behind it. */
export const WEIGHT: Record<BuddyMoment, number> = {
  level: 3, win: 3, loss: 3, draw: 3,
  quest: 2, streak: 2, cheer: 2, reward: 2, spar: 2,
  message: 1, mission: 1, reminder: 1, alert: 0,
};
