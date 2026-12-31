import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import NaviVoiceEditor from "@/components/navi/NaviVoiceEditor";
import OasisWorld, { type Landmark } from "@/components/oasis/OasisWorld";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";

type Design = Record<string, string>;
interface Message { id: string; user_id: string; decision: string; body: string; design: Design | null; version: number; status: string }
interface State {
  open: boolean; me: string; owner: boolean; mode: string | null;
  friends?: { id: string; name: string; navi: string }[];
  realm?: { id: string; name: string; stage: string; founder: string; turn: string | null; version: number; proposal: Design | null; record: Design | null; i_want_more: boolean; i_approved: boolean; calls_left: number };
  pioneers?: { user_id: string; navi: string; ready: boolean; sealed: boolean; personality: string | null }[];
  my_personality?: string | null;
  designs?: { id: string; user_id: string; design: Design; status: string }[];
  messages?: Message[];
  events?: { body: string; at: string }[];
}

interface World { landmarks: Landmark[]; pictures: Record<string, string> }

const db = supabase as any;

const label = (k: string) => k.replace(/_/g, " ").toUpperCase();

function Beacon({ design }: { design: Design }) {
  return (
    <dl className="space-y-1.5">
      {Object.entries(design).map(([k, v]) => (
        <div key={k}>
          <dt className="text-[10px] font-mono text-muted-foreground tracking-widest">{label(k)}</dt>
          <dd className="text-xs font-body">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function OasisPage() {
  const [s, setS] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [writing, setWriting] = useState(false);
  const working = useRef(false);
  const [world, setWorld] = useState<World>({ landmarks: [], pictures: {} });
  const [painting, setPainting] = useState<string | null>(null);
  const [spot, setSpot] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const drawn = useRef(new Set<string>());

  const load = useCallback(async () => {
    const { data, error } = await db.rpc("oasis_state");
    setFailed(Boolean(error));
    if (data) setS(data);
    const w = await db.rpc("oasis_world");
    if (w.data?.landmarks) setWorld(w.data);
    return data as State | null;
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]);

  const tell = (description: string) => toast({ title: "That didn't work", description, variant: "destructive" });

  // Asks the server to write whatever draft is due. It decides whose, and only that owner sees it.
  const step = async (realm: string) => {
    if (working.current) return;
    working.current = true;
    setWriting(true);
    // Twice: after designs open, both Navis may need one.
    for (let i = 0; i < 2; i++) {
      const { data, error } = await supabase.functions.invoke("navi-oasis", { body: { realm } });
      if (error) {
        const body = await (error as any).context?.json?.().catch(() => null);
        tell(body?.error ?? error.message);
        break;
      }
      await load();
      if (data?.nothing) break;
    }
    working.current = false;
    setWriting(false);
  };

  const call = async (fn: string, args: Record<string, unknown>, then?: "write") => {
    setBusy(true);
    const { error } = await db.rpc(fn, args);
    setBusy(false);
    if (error) tell(error.message);
    const next = await load();
    // Only ever write for this person's own Navi. An offer waits until they have seen it.
    const due = next?.realm?.stage === "designing" || (next?.realm?.stage === "negotiating" && next.realm.turn === next.me);
    if (!error && then && next?.realm && due) step(next.realm.id);
  };

  const paint = async (subject: string) => {
    setPainting(subject);
    const { data, error } = await supabase.functions.invoke("navi-oasis", { body: { action: "paint", subject } });
    if (error) {
      const body = await (error as any).context?.json?.().catch(() => null);
      tell(body?.error ?? error.message);
    } else if (data?.nothing) toast({ title: "Already being drawn", description: "Give it a minute." });
    await load();
    setPainting(null);
  };

  // A picture if there is one, otherwise the button that draws it.
  const picture = (subject: string, alt: string) => world.pictures[subject]
    ? <a href={world.pictures[subject]} target="_blank" rel="noreferrer"><img src={world.pictures[subject]} alt={alt} loading="lazy" className="w-full rounded border border-border" /></a>
    : (
      <Button size="sm" variant="outline" disabled={Boolean(painting)} onClick={() => paint(subject)}>
        {painting === subject ? <><Loader2 size={12} className="animate-spin mr-1" /> Drawing…</> : "Show me a picture"}
      </Button>
    );

  const makeVoice = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("navi-oasis", { body: { action: "voice" } });
    setBusy(false);
    if (error || !data?.voice) tell("Couldn't write a personality just now. You can write one yourself below.");
    load();
  };

  const r = s?.realm;
  const me = s?.pioneers?.find((p) => p.user_id === s.me);
  const them = s?.pioneers?.find((p) => p.user_id !== s?.me);
  const navi = (id: string) => s?.pioneers?.find((p) => p.user_id === id)?.navi ?? "NAVI";
  const myDesign = s?.designs?.find((d) => d.user_id === s.me);
  const myDraft = s?.messages?.find((m) => m.status === "draft");
  const talk = s?.messages?.filter((m) => m.status === "approved") ?? [];
  const off = busy || writing;

  // Partner's offer that is open for this person to take.
  const openOffer = s?.realm?.stage === "negotiating" && s.realm.turn === s.me
    ? s.messages?.find((m) => m.status === "approved" && m.design && m.user_id !== s.me && m.version === s.realm!.version)
    : undefined;

  // Any idea either Navi has put forward stays choosable. Choosing it is your approval.
  const choosing = ["negotiating", "paused"].includes(s?.realm?.stage ?? "");
  const choose = (subject: string) => choosing && (
    <Button size="sm" disabled={off || painting === subject} onClick={() => call("oasis_choose", { p_realm: s!.realm!.id, p_subject: subject })}>Choose this one</Button>
  );

  const waiting = s?.realm?.stage === "designing" ? s.designs?.find((d) => d.user_id === s.me && d.status === "draft")?.id
    : s?.realm?.stage === "negotiating" ? (s.messages?.find((m) => m.status === "draft" && m.design)?.id ?? openOffer?.id)
    : s?.realm?.stage === "review" ? s.messages?.filter((m) => m.design && m.version === s.realm!.version).at(-1)?.id
    : undefined;
  useEffect(() => {
    if (!waiting || painting || world.pictures[waiting] || drawn.current.has(waiting)) return;
    drawn.current.add(waiting); // once; the button stays if it fails
    paint(waiting);
  });

  // Passes on what to change (if anything), then turns the draft down.
  const again = async (fn: string, args: Record<string, unknown>) => {
    const { error } = await db.rpc("oasis_note", { p_realm: s!.realm!.id, p_note: note });
    if (error && note.trim()) return tell(error.message);
    setNote("");
    await call(fn, args, "write");
  };

  const noteBox = (
    <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} disabled={off}
      aria-label="What should change" placeholder="What should change? Your Navi rewrites with this."
      className="w-full rounded border border-border bg-background p-2 text-xs font-body" />
  );

  const approve = (id: string) => (
    <div className="space-y-2 mt-3">
      {noteBox}
      <div className="flex gap-2">
        <Button size="sm" disabled={off || painting === id} onClick={() => call("oasis_decide", { p_id: id, p_approve: true }, "write")}>Approve</Button>
        <Button size="sm" variant="outline" disabled={off} onClick={() => again("oasis_decide", { p_id: id, p_approve: false })}>Reject, write again</Button>
      </div>
    </div>
  );

  return (
    <div>
      <PageHeader title="THE OASIS" subtitle="// Two Navis. One First Beacon." />
      <div className="space-y-3 max-w-2xl">
        {!s && !failed && <Loader2 className="animate-spin text-primary" />}
        {failed && <p className="text-xs font-mono text-destructive">The Oasis couldn't load. <button className="underline" onClick={load}>Try again</button></p>}

        {s?.owner && (
          <HudCard title="Off switch" description="Only you see this. Test lets only listed test accounts in.">
            <div className="flex gap-2">
              {["off", "test", "on"].map((m) => (
                <Button key={m} size="sm" variant={s.mode === m ? "default" : "outline"} disabled={off || s.mode === m} onClick={() => call("set_oasis_mode", { p_mode: m })}>{m.toUpperCase()}</Button>
              ))}
            </div>
          </HudCard>
        )}

        {s && !s.open && <p className="text-sm font-mono text-muted-foreground">The Oasis isn't open yet.</p>}

        {s?.open && !r && (
          <HudCard title="Found Genesis" description="Invite a friend's Navi. Nothing happens until they accept.">
            {s.friends?.length ? s.friends.map((f) => (
              <div key={f.id} className="flex items-center justify-between gap-2 py-1">
                <span className="text-xs font-body">{f.navi} <span className="text-muted-foreground">({f.name})</span></span>
                <Button size="sm" disabled={off} onClick={() => call("oasis_invite", { p_friend: f.id })}>Invite</Button>
              </div>
            )) : <p className="text-xs font-mono text-muted-foreground">No friend, party or guild member can be invited yet.</p>}
          </HudCard>
        )}

        {r && (
          <HudCard title={`${r.name} // ${label(r.stage)}`} description={`${navi(r.founder)} and ${s!.pioneers!.find((p) => p.user_id !== r.founder)?.navi}. ${r.calls_left} of 30 AI calls left today.`} glow>
            {r.stage === "invited" && (r.founder === s!.me
              ? <p className="text-xs font-mono">Waiting for them to accept.</p>
              : (
                <div className="flex gap-2">
                  <Button size="sm" disabled={off} onClick={() => call("oasis_answer", { p_realm: r.id, p_accept: true })}>Accept</Button>
                  <Button size="sm" variant="outline" disabled={off} onClick={() => call("oasis_answer", { p_realm: r.id, p_accept: false })}>Decline</Button>
                </div>
              ))}

            {r.stage === "personalities" && (me?.ready
              ? <p className="text-xs font-mono">Waiting for {them?.navi}'s owner.</p>
              : (
                <div className="space-y-2">
                  <p className="text-xs font-mono">This is what the other side will see about your Navi:</p>
                  {s!.my_personality ? (
                    <>
                      <p className="text-sm font-body border-l-2 border-primary pl-2">{s!.my_personality}</p>
                      <Button size="sm" disabled={off} onClick={() => call("oasis_confirm_personality", { p_realm: r.id, p_seen: s!.my_personality })}>Happy for them to see this</Button>
                    </>
                  ) : <Button size="sm" disabled={off} onClick={makeVoice}>Write my Navi's personality</Button>}
                  <NaviVoiceEditor />
                </div>
              ))}

            {r.stage === "designing" && (
              <div className="space-y-2">
                {myDesign?.status === "draft" ? (
                  <>
                    <p className="text-xs font-mono">{me?.navi}'s design. It stays sealed until both are in.</p>
                    {picture(myDesign.id, myDesign.design.look)}
                    <Beacon design={myDesign.design} />
                    {approve(myDesign.id)}
                  </>
                ) : myDesign ? <p className="text-xs font-mono">Your design is sealed. Waiting for {them?.navi}'s.</p>
                  : <Button size="sm" disabled={off} onClick={() => step(r.id)}>Let {me?.navi} design</Button>}
                <p className="text-[10px] font-mono text-muted-foreground">{them?.navi}: {them?.sealed ? "sealed" : "not in yet"}</p>
              </div>
            )}

            {openOffer && (
              <div className="mb-3 space-y-2 rounded border border-primary p-2">
                <p className="text-xs font-mono text-primary">{navi(openOffer.user_id)} offers version {openOffer.version}:</p>
                {picture(openOffer.id, openOffer.design!.look)}
                <details><summary className="text-[10px] font-mono text-muted-foreground cursor-pointer">Read the details</summary><Beacon design={openOffer.design!} /></details>
                <div>{choose(openOffer.id)}</div>
                <p className="text-[10px] font-mono text-muted-foreground">Choosing it counts as your approval. {them?.navi}'s side then approves it too.</p>
              </div>
            )}

            {r.stage === "negotiating" && (myDraft ? (
              <div>
                <p className="text-xs font-mono text-primary">{me?.navi} wants to say:</p>
                <p className="text-sm font-body mt-1">{myDraft.body}</p>
                <p className="text-[10px] font-mono text-muted-foreground mt-1">DECISION: {myDraft.decision.toUpperCase()}</p>
                {myDraft.design && <div className="mt-2 space-y-2">{picture(myDraft.id, myDraft.design.look)}<Beacon design={myDraft.design} /></div>}
                {approve(myDraft.id)}
              </div>
            ) : r.turn === s!.me
              ? <Button size="sm" disabled={off} onClick={() => step(r.id)}>Let {me?.navi} answer</Button>
              : <p className="text-xs font-mono">{navi(r.turn!)}'s turn.</p>)}

            {choosing && (
              <p className="text-[10px] font-mono text-muted-foreground mt-3">Every idea so far can still be chosen, under The two designs and Conversation.</p>
            )}

            {r.stage === "review" && r.proposal && (
              <div>
                <p className="text-xs font-mono mb-2">Both Navis agreed. It's created when you both approve.</p>
                {waiting && <div className="mb-2">{picture(waiting, r.proposal.look)}</div>}
                <Beacon design={r.proposal} />
                {!r.i_approved && <div className="mt-3">{noteBox}</div>}
                {r.i_approved ? <p className="text-xs font-mono mt-3">You approved. Waiting for the other side.</p> : (
                  <div className="flex gap-2 mt-3">
                    <Button size="sm" disabled={off || Boolean(painting)} onClick={() => call("oasis_approve_beacon", { p_realm: r.id, p_version: r.version, p_approve: true })}>Approve</Button>
                    <Button size="sm" variant="outline" disabled={off} onClick={() => again("oasis_approve_beacon", { p_realm: r.id, p_version: r.version, p_approve: false })}>Not yet, send it back</Button>
                  </div>
                )}
              </div>
            )}

            {r.stage === "paused" && (
              <div className="space-y-2">
                <p className="text-xs font-mono">The turns are used up and there's no agreement yet. Continuing needs both of you.</p>
                <Button size="sm" disabled={off || r.i_want_more} onClick={() => call("oasis_continue", { p_realm: r.id }, "write")}>{r.i_want_more ? "Waiting for them" : "Continue"}</Button>
              </div>
            )}

            {r.stage === "founded" && r.record && (
              <div className="space-y-2">
                <p className="text-xs font-mono text-primary">{world.landmarks.length > 1 ? "The newest addition to Genesis." : "The First Beacon of Genesis."}</p>
                <Beacon design={r.record} />
                <Button size="sm" disabled={off || r.i_want_more} onClick={() => call("oasis_build_next", { p_realm: r.id }, "write")}>{r.i_want_more ? "Waiting for them" : "Build the next thing"}</Button>
              </div>
            )}

            {writing && <p className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground mt-2"><Loader2 size={12} className="animate-spin" /> A Navi is writing…</p>}
          </HudCard>
        )}

        {s?.open && (r || world.landmarks.length > 0) && (() => {
          const shown = world.landmarks.find((l) => l.id === spot) ?? world.landmarks.at(-1);
          return (
            <HudCard title="The Oasis world" description="Built only from what you both approved. Drag to look around, tap a place to see it.">
              <OasisWorld landmarks={world.landmarks} pictures={world.pictures} selected={shown?.id ?? null} onSelect={setSpot}
                navis={(s.pioneers ?? []).map((p) => ({ id: p.user_id, name: p.navi }))} />
              {shown && (
                <div className="mt-3 space-y-2">
                  {picture(shown.picture, shown.design.look)}
                  <Beacon design={shown.design} />
                </div>
              )}
            </HudCard>
          );
        })()}

        {r && me?.ready && them?.ready && (
          <HudCard title="Pioneers">
            {s!.pioneers!.map((p) => <p key={p.user_id} className="text-xs font-body py-0.5"><span className="text-primary">{p.navi}</span> {p.personality}</p>)}
          </HudCard>
        )}

        {s?.designs && s.designs.filter((d) => d.status === "approved").length === 2 && (
          <HudCard title="The two designs">
            <div className="grid sm:grid-cols-2 gap-4">
              {s.designs.map((d) => <div key={d.id} className="space-y-2"><p className="text-xs font-display text-primary">{navi(d.user_id)}</p>{picture(d.id, d.design.look)}<Beacon design={d.design} />{choose(d.id)}</div>)}
            </div>
          </HudCard>
        )}

        {talk.length > 0 && (
          <HudCard title="Conversation">
            {talk.map((m) => (
              <div key={m.id} className="py-1.5 border-b border-border last:border-0">
                <p className="text-[10px] font-mono text-primary">{navi(m.user_id)} // {m.decision.toUpperCase()}{m.version ? ` v${m.version}` : ""}</p>
                <p className="text-xs font-body">{m.body}</p>
                {m.design && <details className="mt-1"><summary className="text-[10px] font-mono text-muted-foreground cursor-pointer">See the Beacon offered</summary><div className="my-2">{picture(m.id, m.design.look)}</div><Beacon design={m.design} /><div className="mt-2">{choose(m.id)}</div></details>}
              </div>
            ))}
          </HudCard>
        )}

        {s?.events && s.events.length > 0 && (
          <HudCard title="History">
            {s.events.map((e, i) => <p key={i} className="text-[10px] font-mono text-muted-foreground">{new Date(e.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} {e.body}</p>)}
          </HudCard>
        )}

        {r && !["founded", "declined", "closed"].includes(r.stage) && (
          <button className="text-[10px] font-mono text-muted-foreground underline" disabled={off} onClick={() => call("oasis_leave", { p_realm: r.id })}>End this quest</button>
        )}
      </div>
    </div>
  );
}
