// Copies the newest "ota-*" GitHub release of this app into the ota-bundles
// bucket that installed apps read.
//
// Needs no secret from the caller: it takes no input, only ever copies from the
// one repository below, verifies the checksum, and does nothing when the bucket
// is already current. Anyone who can publish a release there can already change
// the app's code.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const REPO = "KaiyzerCal/NAVI.EXE-lovable";
const BUCKET = "ota-bundles";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async () => {
  try {
    // GitHub does not return releases in date order, so read them all and pick
    // the one built from the newest commit.
    const releases: any[] = [];
    for (let page = 1; page <= 10; page++) {
      const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100&page=${page}`, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "navi-publish-ota" },
      });
      if (!res.ok) return reply({ published: false, reason: `github_${res.status}` }, 502);
      const batch = await res.json();
      releases.push(...batch);
      if (batch.length < 100) break;
    }
    const release = releases
      .filter((r) => r.tag_name?.startsWith("ota-") && !r.draft)
      .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at))[0];
    const version = release?.tag_name.slice(4);
    if (!version || !/^[0-9a-f]{12}$/.test(version)) return reply({ published: false, reason: "no_release" });

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const current = await db.storage.from(BUCKET).download("manifest.json");
    // An unreadable manifest is treated as out of date and rewritten.
    let live = "";
    try { live = current.data ? JSON.parse(await current.data.text()).version : ""; } catch { /* rewrite it */ }
    if (live === version) {
      return reply({ published: false, reason: "already_current", version });
    }

    const asset = (name: string) => release.assets?.find((a: any) => a.name === name)?.browser_download_url;
    const zipUrl = asset(`${version}.zip`);
    const manifestUrl = asset("manifest.json");
    if (!zipUrl || !manifestUrl) return reply({ published: false, reason: "assets_missing" });

    const manifest = await (await fetch(manifestUrl)).json();
    const zip = await (await fetch(zipUrl)).arrayBuffer();
    if (manifest.version !== version || (await sha256(zip)) !== manifest.checksum) {
      return reply({ published: false, reason: "checksum_mismatch" }, 422);
    }

    // Zip first: the manifest must never point at a file that is not there.
    const url = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/${BUCKET}/${version}.zip`;
    const up = await db.storage.from(BUCKET).upload(`${version}.zip`, zip, { upsert: true, contentType: "application/zip" });
    if (up.error) throw up.error;
    const man = await db.storage.from(BUCKET).upload(
      "manifest.json",
      new TextEncoder().encode(JSON.stringify({ version, url, checksum: manifest.checksum })),
      { upsert: true, contentType: "application/json", cacheControl: "0" },
    );
    if (man.error) throw man.error;
    return reply({ published: true, version });
  } catch (e) {
    console.error("[publish-ota]", e instanceof Error ? e.message : e);
    return reply({ published: false, reason: "error" }, 500);
  }
});
