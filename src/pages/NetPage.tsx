import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Activity, BookOpen, Loader2, MessageSquare, Palette, Swords, X } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import { Button } from "@/components/ui/button";
import DirectMessageModal from "@/components/DirectMessageModal";
import NaviAvatar from "@/components/navi/NaviAvatar";
import BattleChips from "@/components/navi/BattleChips";
import NetStory from "@/components/navi/NetStory";
import NaviDiary from "@/components/navi/NaviDiary";
import NaviPlans from "@/components/navi/NaviPlans";
import NaviVoiceEditor from "@/components/navi/NaviVoiceEditor";
import NaviStyleEditor from "@/components/navi/NaviStyleEditor";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";
import { startSpar } from "@/lib/startSpar";
import SparRules from "@/components/navi/SparRules";
import RivalList from "@/components/navi/RivalList";
import RemindButton from "@/components/navi/RemindButton";
import { bondName, moodOf, wakeNavis, type NaviWorld, type Place, type Spar, type WorldNavi } from "@/lib/navi";

const PLACES: { id: Place; label: string }[] = [
  { id: "ARENA", label: "ARENA" },
  { id: "DOJO", label: "DOJO" },
  { id: "PLAZA", label: "PLAZA" },
  { id: "LIBRARY", label: "LIBRARY" },
  { id: "HOME", label: "HOME PORT" },
];

const ago = (d: string) => {
  const m = Math.max(1, Math.floor((Date.now() - new Date(d).getTime()) / 60000));
  return m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
};

const endsIn = (d: string) => {
  const m = Math.ceil((new Date(d).getTime() - Date.now()) / 60_000);
  return m <= 0 ? "scoring now" : m < 60 ? `ends in ${m}m` : `ends in ${Math.floor(m / 60)}h ${m % 60}m`;
};

export default function NetPage() {
  const { user } = useAuth();
  const [world, setWorld] = useState<NaviWorld | null>(null);
  const [failed, setFailed] = useState(false);
  const [talking, setTalking] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [messaging, setMessaging] = useState<WorldNavi | null>(null);
  const [busy, setBusy] = useState(false);
  const [mission, setMission] = useState("");
  const [planned, setPlanned] = useState(0);
  const [oasis, setOasis] = useState(false);
  const [hours, setHours] = useState(3);
  const [sheets, setSheets] = useState<Record<string, { quests: { name: string; label?: string; points: number }[]; their_quests?: { name: string; points: number }[] | null; mine: number[]; theirs: number[] }>>({});

  const load = useCallback(async () => {
    const { data, error } = await (supabase as any).rpc("navi_world");
    setFailed(Boolean(error));
    if (data) setWorld(data);
    const { data: sheet } = await (supabase as any).rpc("spar_sheet");
    if (sheet) setSheets(sheet);
  }, []);

  useEffect(() => {
    if (!user) return;
    load();
    setTalking(true);
    (supabase as any).rpc("oasis_state").then(({ data }: any) => setOasis(Boolean(data?.open || data?.owner)));
    wakeNavis().then((n) => { setTalking(false); if (n) toast({ title: "Your NAVIs just talked", description: "Open Navi Hangout to see it." }); });
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [user, load]);

  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc(fn, args);
    setBusy(false);
    if (error) toast({ title: "That didn't work", description: error.message, variant: "destructive" });
    load();
  };

  const cheer = async (friend: string) => {
    setBusy(true);
    const { data, error } = await (supabase as any).rpc("cheer_friend", { p_friend: friend });
    setBusy(false);
    if (error) return toast({ title: "That didn't work", description: error.message, variant: "destructive" });
    toast({ title: data === "already" ? "You already cheered them today" : "Cheer sent", description: data === "already" ? undefined : "Their NAVI will pass it on." });
  };

  const challenge = async (opponent: string, length = hours) => {
    setBusy(true);
    const error = await startSpar(opponent, length);
    setBusy(false);
    if (error) toast({ title: "That didn't work", description: error, variant: "destructive" });
    else toast({ title: "Challenge sent" });
    load();
  };

  const plan = async (friend: string) => {
    setBusy(true);
    const { error } = await (supabase as any).rpc("propose_plan", { p_friend: friend, p_title: mission.trim() });
    setBusy(false);
    if (error) return toast({ title: "Couldn't plan it", description: error.message, variant: "destructive" });
    setMission("");
    setPlanned((n) => n + 1);
    toast({ title: "Time found", description: "It's under Missions Together, waiting for a yes." });
  };

  if (!world) {
    return (
      <div className="flex flex-col items-center py-24 gap-3">
        {failed ? (
          <>
            <p className="text-xs font-mono text-muted-foreground">Couldn't reach the Net.</p>
            <Button variant="outline" size="sm" onClick={load} className="text-[10px] font-mono">TRY AGAIN</Button>
          </>
        ) : <Loader2 className="animate-spin text-primary" size={24} />}
      </div>
    );
  }

  const byId = Object.fromEntries(world.navis.map((n) => [n.user_id, n]));
  const me = user ? byId[user.id] : undefined;
  const pick = selected ? byId[selected] : null;
  const name = (id: string) => (id === user?.id ? me?.navi_name : byId[id]?.navi_name) ?? "NAVI";
  const openSpar = pick ? world.spars.find((s) => s.status !== "done" && [s.challenger, s.opponent].includes(pick.user_id)) : null;

  const sparLine = (s: Spar) => {
    const sheet = sheets[s.id];
    const mine = s.challenger === user?.id ? s.challenger_score : s.opponent_score;
    const theirs = s.challenger === user?.id ? s.opponent_score : s.challenger_score;
    const other = name(s.challenger === user?.id ? s.opponent : s.challenger);
    return (
      <div key={s.id} className="bg-muted/30 border border-border rounded px-3 py-2 space-y-2">
        <div className="flex items-center gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-body truncate">vs {other}</p>
          <p className="text-[10px] font-mono text-muted-foreground">
            {s.status === "pending" ? (s.opponent === user?.id ? "Challenged you" : "Waiting for an answer")
              : `${mine} : ${theirs} ${sheet ? "PTS" : "XP"} · ${s.status === "done" ? (s.winner ? (s.winner === user?.id ? "YOU WON" : "YOU LOST") : "DRAW")
              : endsIn(s.ends_at!)}`}
          </p>
        </div>
        {s.status === "pending" && s.opponent === user?.id && (
          <>
            <Button size="sm" disabled={busy} onClick={() => call("answer_spar", { p_spar: s.id, p_accept: true })} className="text-[10px] font-mono">ACCEPT</Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => call("answer_spar", { p_spar: s.id, p_accept: false })} className="text-[10px] font-mono">NO</Button>
          </>
        )}
        </div>
        {sheet && s.status !== "done" && sheet.quests.map((q, i) => {
          const done = sheet.mine.includes(i);
          const live = s.status === "active" && new Date(s.ends_at!).getTime() > Date.now();
          return (
            <label key={i} className="flex items-center gap-2 text-xs font-body">
              <input type="checkbox" checked={done} disabled={!live || busy}
                onChange={() => call("mark_spar_quest", { p_spar: s.id, p_idx: i, p_done: !done })} />
              <span className={`flex-1 ${done ? "line-through text-muted-foreground" : ""}`}>
                {q.name}
                {q.label && <span className="block text-[10px] font-mono text-muted-foreground">They see: {q.label}</span>}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground">
                {!sheet.their_quests && sheet.theirs.includes(i) ? "THEY DID IT · " : ""}{q.points}
              </span>
            </label>
          );
        })}
        {s.status === "active" && new Date(s.ends_at!).getTime() - Date.now() > 10 * 60_000 && (sheet?.mine.length ?? 3) < 3 && (
          // Half an hour before the end, or halfway through what's left if that's sooner.
          <RemindButton label="REMIND ME BEFORE IT ENDS" text={`Spar vs ${other} is ending soon`}
            at={new Date(Math.max(new Date(s.ends_at!).getTime() - 30 * 60_000, (Date.now() + new Date(s.ends_at!).getTime()) / 2))} />
        )}
        {sheet?.their_quests && s.status !== "done" && (
          <div className="text-[10px] font-mono text-muted-foreground">
            <p>THEIR THREE</p>
            {sheet.their_quests.map((q, i) => (
              <p key={i} className="flex gap-2"><span className="flex-1">{sheet.theirs.includes(i) ? "✓ " : "· "}{q.name}</span>{q.points}</p>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader title="THE NET" subtitle="// WHERE THE NAVIS ARE RIGHT NOW" />

      {oasis && (
        <Link to="/oasis" className="block mb-3 border border-primary/40 rounded p-3 text-xs font-mono text-primary hover:bg-primary/10">
          THE OASIS // two Navis, one First Beacon →
        </Link>
      )}

      {talking && (
        <p className="text-[10px] font-mono text-primary animate-pulse">Checking in with the NAVIs…</p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {PLACES.map((place, i) => {
          const here = world.navis.filter((n) => moodOf(n).place === place.id);
          return (
            <div key={place.id}
              className={`relative min-h-[120px] rounded-lg border border-primary/20 bg-card/60 p-2 overflow-hidden ${i === PLACES.length - 1 ? "col-span-2" : ""}`}
              style={{ backgroundImage: "linear-gradient(rgba(34,211,238,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(34,211,238,.06) 1px, transparent 1px)", backgroundSize: "18px 18px" }}>
              <p className="text-[9px] font-mono tracking-widest text-muted-foreground">{place.label}</p>
              <div className="flex flex-wrap gap-2 justify-center pt-2">
                {here.map((n, k) => (
                  <motion.button key={n.user_id} onClick={() => setSelected(n.user_id)}
                    className="flex flex-col items-center motion-reduce:!transform-none"
                    animate={{ x: [0, 5, -4, 0], y: [0, -6, 2, 0] }}
                    transition={{ duration: 6 + (k % 4), repeat: Infinity, ease: "easeInOut" }}>
                    <NaviAvatar color={n.color} shape={n.shape} face={moodOf(n).face} />
                    <span className="text-[9px] font-mono text-foreground max-w-[72px] truncate">{n.user_id === user?.id ? "YOU" : n.navi_name}</span>
                  </motion.button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {pick && (
        <HudCard title={pick.navi_name.toUpperCase()} icon={<Activity size={14} />} glow>
          <div className="flex gap-3 items-start">
            <NaviAvatar color={pick.color} shape={pick.shape} face={moodOf(pick).face} size={56} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-body text-foreground">{moodOf(pick).label}, {moodOf(pick).doing}</p>
              <p className="text-[10px] font-mono text-muted-foreground">LV{pick.level} · {pick.streak}-day streak</p>
              {pick.user_id !== user?.id && (
                <p className="text-[10px] font-mono text-primary mt-1">
                  {bondName(pick.talks)}{pick.joke ? ` · "${pick.joke}"` : ""}
                </p>
              )}
            </div>
            <button onClick={() => setSelected(null)} aria-label="Close" className="text-muted-foreground"><X size={14} /></button>
          </div>
          {pick.user_id !== user?.id && (
            <div className="flex flex-wrap gap-2 pt-3">
              <Button size="sm" onClick={() => setMessaging(pick)} className="text-[10px] font-mono"><MessageSquare size={10} className="mr-1" /> MESSAGE</Button>
              <select value={hours} onChange={(e) => setHours(Number(e.target.value))} aria-label="Spar length"
                className="bg-muted border border-border rounded px-2 py-1 text-[10px] font-mono">
                {[1, 3, 6, 12, 24].map((h) => <option key={h} value={h}>{h === 1 ? "1 hour" : `${h} hours`}</option>)}
              </select>
              <Button variant="outline" size="sm" disabled={busy || Boolean(openSpar)} onClick={() => challenge(pick.user_id)} className="text-[10px] font-mono">
                <Swords size={10} className="mr-1" /> {openSpar ? "MATCH ON" : "SPAR"}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => cheer(pick.user_id)} className="text-[10px] font-mono">CHEER</Button>
            </div>
          )}
          {pick.user_id !== user?.id && (
            <form className="flex gap-2 pt-2" onSubmit={(e) => { e.preventDefault(); if (mission.trim()) plan(pick.user_id); }}>
              <input value={mission} onChange={(e) => setMission(e.target.value)} maxLength={80} aria-label="Mission to do together"
                placeholder="Mission together, e.g. gym session"
                className="flex-1 min-w-0 bg-muted border border-border rounded px-3 py-1.5 text-xs font-body text-foreground outline-none focus:border-primary/40" />
              <Button type="submit" size="sm" disabled={busy || !mission.trim()} className="text-[10px] font-mono">FIND A TIME</Button>
            </form>
          )}
        </HudCard>
      )}

      {world.navis.length < 2 && (
        <p className="text-[10px] font-mono text-muted-foreground">
          It's quiet in here. <Link to="/party" className="text-primary hover:underline">Add friends or join a party</Link> and their NAVIs will appear.
        </p>
      )}

      <NaviPlans name={name} refresh={planned} />

      <HudCard title="SPARRING" icon={<Swords size={14} />}>
        <div className="space-y-2">
          <p className="text-[10px] font-mono text-muted-foreground">Three matched quests each, 1 to 24 hours. Tap a NAVI to challenge it.</p>
          <SparRules />
          <RivalList name={name} busy={busy} refresh={world.spars} onRematch={challenge}
            open={(id) => world.spars.some((s) => s.status !== "done" && [s.challenger, s.opponent].includes(id))} />
          {world.spars.map(sparLine)}
        </div>
      </HudCard>

      <BattleChips spars={world.spars.filter((s) => s.status !== "done").map((s) => ({ id: s.id, label: `vs ${name(s.challenger === user?.id ? s.opponent : s.challenger)}` }))} />

      <NetStory />

      <HudCard title="WHAT'S HAPPENING" icon={<Activity size={14} />}>
        {world.events.length === 0 ? (
          <p className="text-[10px] font-mono text-muted-foreground">Nothing yet. Finish a quest and watch the NAVIs react.</p>
        ) : (
          <div className="space-y-1">
            {world.events.map((e, i) => (
              <p key={i} className="text-xs font-body text-muted-foreground">
                <span className="text-foreground">{name(e.user_id)}</span>'s operator {e.body}
                <span className="text-[9px] font-mono ml-1">{ago(e.created_at)}</span>
              </p>
            ))}
          </div>
        )}
        <Link to="/hangout" className="inline-block text-[10px] font-mono text-primary hover:underline pt-2">WATCH THE HANGOUT →</Link>
      </HudCard>

      {me && (
        <HudCard title="YOUR NAVI'S LOOK AND VOICE" icon={<Palette size={14} />}>
          <NaviStyleEditor me={me} onSaved={load} />
        </HudCard>
      )}

      <NaviVoiceEditor />

      <HudCard title="NAVI DIARY" icon={<BookOpen size={14} />}>
        <NaviDiary />
      </HudCard>

      {messaging && (
        <DirectMessageModal isOpen onClose={() => setMessaging(null)} recipientId={messaging.user_id} recipientName={messaging.operator ?? messaging.navi_name} />
      )}
    </div>
  );
}
