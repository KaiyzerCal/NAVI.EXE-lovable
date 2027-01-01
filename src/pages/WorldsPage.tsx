import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronUp, Loader2 } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import HudCard from "@/components/HudCard";
import OasisWorld, { type Landmark } from "@/components/oasis/OasisWorld";
import Globe, { type Point } from "@/components/worlds/Globe";
import SafetyMenu from "@/components/safety/SafetyMenu";
import CoinPacks from "@/components/shop/CoinPacks";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "@/hooks/use-toast";
import { useEraAccess } from "@/hooks/useEraAccess";

interface Place extends Landmark { url: string; built_at: string }
interface State {
  me: string; navi: string; free: boolean; elite: boolean; materials: number; shared: boolean;
  builds_per_day: number; tries_per_day: number; spots: number | null; price_codex: number; price_cali: number;
  built_today: number; tries_today: number; blocker: string | null; oasis_places: number;
  places: Place[]; draft: { id: string; design: Record<string, string>; url: string } | null;
  others: { id: string; name: string; navi: string; places: number }[];
}

const db = supabase as any;
const DAY = 86_400_000;

export default function WorldsPage() {
  const [s, setS] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [idea, setIdea] = useState("");
  const [inside, setInside] = useState<string | null>(null); // whose world is open; null is the globe
  const [visit, setVisit] = useState<Place[]>([]);
  const [spot, setSpot] = useState<string | null>(null);
  const [focus, setFocus] = useState(0);
  const [feed, setFeed] = useState(true);
  const [layers, setLayers] = useState({ numbers: true, glow: true, navi: true });
  const navigate = useNavigate();
  const owner = useEraAccess().allowed === true; // the admin and era testers
  const asked = useRef<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await db.rpc("world_state");
    setFailed(Boolean(error));
    if (data) setS(data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const tell = (description: string) => toast({ title: "That didn't work", description, variant: "destructive" });

  const call = async (fn: string, args: Record<string, unknown>) => {
    setBusy(true);
    const { error } = await db.rpc(fn, args);
    setBusy(false);
    if (error) tell(error.message.includes("Insufficient") ? "Not enough currency yet. Finish quests to earn more." : error.message);
    await load();
    return !error;
  };

  const enter = async (id: string) => {
    if (id === "oasis") return navigate("/oasis");
    if (owner && id === s?.me) return navigate("/eras");
    asked.current = id;
    setSpot(null);
    setVisit([]);
    setInside(id);
    if (id === s?.me) return;
    const { data, error } = await db.rpc("world_visit", { p_user: id });
    if (asked.current !== id) return; // left before it arrived
    if (error) { tell(error.message); setInside(null); } else setVisit(data ?? []);
  };

  const design = async () => {
    setDrawing(true);
    const { error } = await supabase.functions.invoke("navi-world", { body: { idea } });
    if (error) {
      const body = await (error as any).context?.json?.().catch(() => null);
      tell(body?.error ?? error.message);
    } else setIdea("");
    await load();
    setDrawing(false);
  };

  const mine = inside === s?.me;
  const host = s?.others.find((o) => o.id === inside);
  const places = mine ? s?.places ?? [] : visit;
  const pictures = Object.fromEntries(places.map((p) => [p.picture, p.url]));
  const shown = places.find((p) => p.id === spot) ?? places.at(-1);
  const fresh = places.filter((p) => Date.now() - new Date(p.built_at).getTime() < DAY).map((p) => p.id);
  const points: Point[] = s ? [
    { id: s.me, label: owner ? "My World" : "You", mine: true },
    ...s.others.map((o) => ({ id: o.id, label: o.name })),
    ...(owner || s.oasis_places > 0 ? [{ id: "oasis", label: "The Oasis" }] : []),
  ] : [];

  return (
    <div>
      <PageHeader title="WORLDS" subtitle="// Every world is a light in the Net." />
      <div className="space-y-3 max-w-2xl">
        {!s && !failed && <Loader2 className="animate-spin text-primary" />}
        {failed && <p className="text-xs font-mono text-destructive">Worlds couldn't load. <button className="underline" onClick={load}>Try again</button></p>}

        {s && !inside && (
          <HudCard title="The multiverse" description="Drag to turn it. Tap a light to fly in.">
            <Globe points={points} onPick={enter} />
            <div className="mt-3 flex flex-wrap gap-2">
              {points.map((p) => <Button key={p.id} size="sm" variant={p.mine ? "default" : "outline"} onClick={() => enter(p.id)}>{p.mine && !owner ? "Your world" : p.label}</Button>)}
              {owner && <Button size="sm" variant="outline" onClick={() => { setSpot(null); setInside(s.me); }}>What you've built</Button>}
            </div>
            {!s.others.length && <p className="mt-2 text-[10px] font-mono text-muted-foreground">Friends, party and guild members appear here once they share their world.</p>}
          </HudCard>
        )}

        {s && inside && (
          <>
            <button className="text-[10px] font-mono text-muted-foreground underline" onClick={() => { asked.current = null; setInside(null); }}>Back to the globe</button>
            <HudCard title={mine ? "Your world" : `${host?.name ?? "Their"}'s world`} description="Drag to look around, tap a place to see it." glow>
              <OasisWorld landmarks={places} pictures={pictures} selected={shown?.id ?? null} onSelect={setSpot} focus={focus}
                title={mine ? "Your world" : "Their world"} empty="Nothing built yet."
                numbers={layers.numbers} glow={layers.glow ? fresh : []} navis={layers.navi ? [{ id: inside, name: mine ? s.navi : host?.navi ?? "NAVI" }] : []} />
              <div className="mt-2 flex flex-wrap gap-2">
                {(["numbers", "glow", "navi"] as const).map((k) => (
                  <Button key={k} size="sm" variant={layers[k] ? "default" : "outline"} aria-pressed={layers[k]} onClick={() => setLayers((l) => ({ ...l, [k]: !l[k] }))}>
                    {k === "numbers" ? "Numbers" : k === "glow" ? "New glow" : "Navi"}
                  </Button>
                ))}
              </div>
              {shown && (
                <div className="mt-3 space-y-1">
                  <a href={shown.url} target="_blank" rel="noreferrer"><img src={shown.url} alt={shown.design.look} loading="lazy" className="w-full rounded border border-border" /></a>
                  <p className="text-xs font-body">{shown.design.look}</p>
                  <p className="text-[10px] font-mono text-muted-foreground">{shown.design.purpose}</p>
                  {!mine && <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await call("world_gift", { p_user: inside })) toast({ title: "Sent", description: "One build material is on its way." }); }}>Send 1 material to help them build</Button>}
                  {!mine && <SafetyMenu type="world" contentId={shown.id} userId={inside} excerpt={shown.design.look} label="Report or block" onBlocked={() => { setInside(null); load(); }} />}
                </div>
              )}
            </HudCard>

            {places.length > 0 && (
              <HudCard title="Live feed">
                <button className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground" aria-expanded={feed} onClick={() => setFeed((f) => !f)}>
                  {feed ? <ChevronUp size={12} /> : <ChevronDown size={12} />} {feed ? "Fold away" : "Show"}
                </button>
                {feed && [...places].reverse().slice(0, 20).map((p) => (
                  <button key={p.id} className="block w-full border-b border-border py-1.5 text-left last:border-0" onClick={() => { setSpot(p.id); setFocus((f) => f + 1); }}>
                    <span className="text-[10px] font-mono text-primary">{new Date(p.built_at).toLocaleDateString([], { month: "short", day: "numeric" })} // BUILT</span>
                    <span className="block text-xs font-body">{p.design.look}</span>
                  </button>
                ))}
              </HudCard>
            )}
          </>
        )}

        {s && (!inside || mine) && (
          <HudCard title="Build" description={s.free
            ? `${s.tries_per_day - s.tries_today} tries left today.`
            : `Materials: ${s.materials}. ${s.spots === null ? "Elite: no spot needed" : `Open spots: ${Math.max(0, s.spots - s.places.length)}`}. Builds left today: ${Math.max(0, s.builds_per_day - s.built_today)} of ${s.builds_per_day}.`}>
            {drawing ? (
              <p className="flex items-center gap-2 text-xs font-mono"><Loader2 size={12} className="animate-spin" /> {s.navi} is designing and drawing. This can take a minute.</p>
            ) : s.draft ? (
              <div className="space-y-2">
                <img src={s.draft.url} alt={s.draft.design.look} className="w-full rounded border border-border" />
                <p className="text-xs font-body">{s.draft.design.look}</p>
                <p className="text-[10px] font-mono text-muted-foreground">{s.draft.design.purpose}</p>
                {s.blocker && <p className="text-[10px] font-mono text-destructive">{s.blocker}</p>}
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy || Boolean(s.blocker)} onClick={async () => { const id = s.draft!.id; if (await call("world_build", { p_id: id })) { setInside(s.me); setSpot(id); setFocus((f) => f + 1); } }}>Approve and build</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => call("world_discard", { p_id: s.draft!.id })}>Discard</Button>
                </div>
              </div>
            ) : s.blocker ? (
              <p className="text-xs font-mono">{s.blocker}</p>
            ) : (
              <div className="space-y-2">
                <textarea value={idea} onChange={(e) => setIdea(e.target.value)} maxLength={300} rows={2} aria-label="Your idea"
                  placeholder="What should it be? Leave empty and your Navi chooses." className="w-full rounded border border-border bg-background p-2 text-xs font-body" />
                <Button size="sm" disabled={busy || s.tries_today >= s.tries_per_day} onClick={design}>Let {s.navi} design it</Button>
                <p className="text-[10px] font-mono text-muted-foreground">{s.free ? "Nothing is built until you approve the picture." : "Materials are used only when you approve the picture."}</p>
              </div>
            )}
            {!s.free && (
              <div className="mt-3 flex flex-wrap gap-2 border-t border-border pt-3">
                <Button size="sm" variant="outline" disabled={busy} onClick={() => call("purchase_shop_item", { p_item_id: "build_materials" })}>Buy materials: {s.price_codex} CP</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => call("purchase_shop_item", { p_item_id: "build_materials_cali" })}>{s.price_cali} CC</Button>
                <Link to="/shop" className="self-center text-[10px] font-mono text-muted-foreground underline">Shop</Link>
                <div className="w-full"><CoinPacks /></div>
              </div>
            )}
          </HudCard>
        )}

        {s && !inside && (
          <HudCard title="Sharing" description={s.shared ? "Your friends, party and guild can visit. They can only look." : "Your world is private."}>
            <Button size="sm" variant={s.shared ? "outline" : "default"} disabled={busy} onClick={() => call("world_share", { p_on: !s.shared })}>{s.shared ? "Make it private" : "Share my world"}</Button>
          </HudCard>
        )}
      </div>
    </div>
  );
}
