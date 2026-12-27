// Reads a private calendar link (iCal). Only known calendar hosts, so a link can't point the server elsewhere.
import ICAL from "npm:ical.js@2.2.1";

const HOSTS = [/^calendar\.google\.com$/, /^p\d+-(cal|caldav)\.icloud\.com$/, /^outlook\.live\.com$/, /^outlook\.office(365)?\.com$/];
const MAX_BYTES = 8_000_000;

export type CalEvent = { title: string; starts_at: string; ends_at: string; all_day: boolean; busy: boolean };

export function calendarUrl(input: string): string | null {
  try {
    const u = new URL(input.trim().replace(/^webcals?:\/\//i, "https://"));
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    return HOSTS.some((h) => h.test(u.hostname)) ? u.toString() : null;
  } catch {
    return null;
  }
}

export async function fetchCalendar(url: string): Promise<string> {
  const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(12_000) });
  if (!res.ok || !res.body) {
    await res.body?.cancel();
    throw new Error(`The calendar link answered ${res.status}`);
  }
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of res.body) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new Error("That calendar is too large");
    chunks.push(chunk);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return new TextDecoder().decode(all);
}

/** Events that overlap [from, to], with repeating events expanded. */
export function parseEvents(ics: string, from: Date, to: Date): CalEvent[] {
  const root = new ICAL.Component(ICAL.parse(ics));
  if (root.name !== "vcalendar") throw new Error("That link isn't a calendar");
  for (const tz of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(tz);

  const events = root.getAllSubcomponents("vevent").map((c: any) => new ICAL.Event(c));
  const masters = new Map<string, any>(events.filter((e: any) => !e.isRecurrenceException()).map((e: any) => [e.uid, e]));
  for (const e of events) if (e.isRecurrenceException()) masters.get(e.uid)?.relateException(e);

  const out: CalEvent[] = [];
  const add = (item: any, start: any, end: any) => {
    const s = start.toJSDate(), e = end.toJSDate();
    if (e <= from || s >= to) return;
    const comp = item.component;
    if (String(comp.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") return;
    out.push({
      title: String(item.summary ?? "Busy").slice(0, 120),
      starts_at: s.toISOString(),
      ends_at: e.toISOString(),
      all_day: !!start.isDate,
      busy: String(comp.getFirstPropertyValue("transp") ?? "").toUpperCase() !== "TRANSPARENT",
    });
  };

  for (const ev of masters.values()) {
    if (out.length >= 300) break;
    if (!ev.startDate) continue;
    if (!ev.isRecurring()) { add(ev, ev.startDate, ev.endDate); continue; }
    const it = ev.iterator();
    // A daily event that began years ago takes a few thousand steps to reach today.
    for (let i = 0, next = it.next(); next && i < 8000; i++, next = it.next()) {
      if (next.toJSDate() >= to) break;
      const d = ev.getOccurrenceDetails(next);
      add(d.item, d.startDate, d.endDate);
    }
  }
  return out.sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 300);
}

/** Fetches, parses and stores the next two weeks. Records the problem instead of throwing. */
export async function syncCalendar(db: any, userId: string, url: string): Promise<string | null> {
  try {
    const events = parseEvents(await fetchCalendar(url), new Date(Date.now() - 86_400_000), new Date(Date.now() + 15 * 86_400_000));
    const { error: gone } = await db.from("calendar_events").delete().eq("user_id", userId);
    if (gone) throw new Error(gone.message);
    if (events.length) {
      const { error } = await db.from("calendar_events").insert(events.map((e) => ({ ...e, user_id: userId })));
      if (error) throw new Error(error.message);
    }
    await db.from("calendar_links").update({ synced_at: new Date().toISOString(), error: null }).eq("user_id", userId);
    return null;
  } catch (e) {
    const message = e instanceof Error && /calendar/i.test(e.message) ? e.message : "Navi couldn't read that calendar";
    console.error("[calendar]", e instanceof Error ? e.message : e);
    await db.from("calendar_links").update({ error: message }).eq("user_id", userId);
    return message;
  }
}

/** A short list of what's coming up, in the person's own time zone, for Navi to plan around. */
export async function agenda(db: any, userId: string, timeZone: string | null, hours: number): Promise<string> {
  const { data } = await db.from("calendar_events").select("title, starts_at, ends_at, all_day").eq("user_id", userId)
    .gte("ends_at", new Date().toISOString()).lte("starts_at", new Date(Date.now() + hours * 3_600_000).toISOString())
    .order("starts_at").limit(15);
  if (!data?.length) return "";
  let zone = timeZone || "America/New_York";
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone }); } catch { zone = "America/New_York"; }
  const day = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short" });
  const time = new Intl.DateTimeFormat("en-US", { timeZone: zone, weekday: "short", hour: "numeric", minute: "2-digit" });
  return data.map((e: any) => e.all_day
    ? `${day.format(new Date(Date.parse(e.starts_at) + 43_200_000))} (all day): ${e.title}`
    : `${time.format(new Date(e.starts_at))} to ${time.format(new Date(e.ends_at))}: ${e.title}`).join("\n");
}
