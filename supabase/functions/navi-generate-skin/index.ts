import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// Verified against the published source: Image.decode and Image#encode are both
// async (`static async decode(data)` / `async encode(compression = 1)`).
import { Image } from "https://deno.land/x/imagescript@1.2.15/mod.ts";
import { getAuthedUser, requireOwner } from "../_shared/auth.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ── Art direction ───────────────────────────────────────────────────────────
// One shared style block keeps all 72 skins looking like they came from the
// same artist — the single biggest quality problem with generating them one
// call at a time rather than as a single consistent sheet.
//
// 'cgi' is the style the app ships. 'painterly' is kept because it is a
// genuinely different treatment of the same roster and costs nothing to
// retain, but it is no longer wired into the UI.
//
// Two things the original prompt got wrong, worth not regressing into:
// it asked for "simple clean design suitable for a game avatar icon" (which
// is why the old art reads flat and cheap) on "a solid white background"
// (in an app themed dark, so every skin sat in a white box).
//
// Shared subject block so both styles depict the SAME character, with only
// the rendering treatment differing.
const SHARED_SUBJECT = [
  "Chibi proportions: roughly 2.5 heads tall, oversized expressive head, short stubby limbs, small body.",
  "Anthropomorphic creature standing upright on two legs, wearing layered clothing",
  "(jacket, hoodie, coat, scarf, or robe) with visible fabric folds and worn detail.",
  "Glowing eyes as the strongest focal point. Clean, readable silhouette.",
  "Full body, facing forward, symmetrical relaxed idle stance, centered in frame.",
  "Single character only. No text, no logos, no watermark, no border, no frame.",
].join(" ");

// Background instruction differs by provider. gpt-image-1 produces genuine
// alpha, so it is simply asked for a transparent background. Gemini has no
// transparency support and responds to "transparent background" by PAINTING a
// grey checkerboard — so it is asked for a flat chroma plate instead, which is
// keyed out afterwards.
const BACKGROUNDS: Record<string, string> = {
  transparent: "Transparent background. Soft contact shadow beneath the feet.",
  chroma: [
    "The background must be one completely flat, uniform, solid pure magenta colour (hex #FF00FF),",
    "filling the entire frame behind the character edge to edge.",
    "Absolutely no gradient, no vignette, no lighting falloff, no texture, no pattern,",
    "and critically NO grey-and-white checkerboard pattern of any kind.",
    "Do not cast the character's shadow onto the background — no contact shadow, no drop shadow.",
    "Do not use magenta anywhere on the character itself.",
  ].join(" "),
};

const PAINTERLY_STYLE = [
  "Painterly 2D game character art, in the style of a hand-painted RPG character sheet.",
  "Visible painterly brush texture and soft edges — NOT flat vector, NOT cel-shaded anime,",
  "NOT a 3D render, NOT glossy plastic, NOT photorealistic.",
  "Muted, desaturated, earthy colour palette (olive, rust, umber, slate, teal)",
  "with a small number of saturated accent colours used sparingly for focus.",
  "Strong dark outline. Subtle rim lighting separating the character from the background.",
  SHARED_SUBJECT,
].join(" ");

const CGI_STYLE = [
  "High-end stylized 3D CGI character render, as if from a modern animated feature film",
  "or a collectible vinyl designer toy. Rendered in three dimensions with real depth and volume.",
  "Physically-based materials with clearly differentiated surfaces: soft fuzzy fabric,",
  "brushed metal, worn leather, subsurface scattering through skin and ears.",
  "Cinematic three-point studio lighting with a strong rim light, soft global illumination,",
  "gentle ambient occlusion in the crevices, shallow depth of field.",
  "Crisp micro-detail — stitching, fabric weave, scuffs, fingerprints on metal.",
  "Richer and more saturated than a painting, but still grounded and tasteful.",
  "NOT a 2D drawing, NOT painterly, NOT flat, NOT cel-shaded, NOT pixel art.",
  SHARED_SUBJECT,
].join(" ");

const STYLES: Record<string, string> = {
  painterly: PAINTERLY_STYLE,
  cgi: CGI_STYLE,
};

// Per-category direction so a Tech skin and a Mythic skin don't come back as
// the same creature in a different hue. The old function drove colour off
// RARITY alone, which is exactly why the set looks repetitive.
const CATEGORY_DIRECTION: Record<string, string> = {
  ELEMENTAL: "Elemental spirit theme: the creature's element visibly manifests as part of its body — flame, water, frost, stone or lightning — bleeding into the clothing.",
  CLASS:     "Adventuring-class theme: fantasy job outfit with practical gear — armour plates, satchels, straps, a weapon or tool of the trade.",
  MYTHIC:    "Legendary myth theme: ornate ceremonial regalia, ancient patterned trim, an air of scale and gravity despite the small stature.",
  COSMIC:    "Cosmic theme: deep-space materials — starfield textures inside the silhouette, faint nebula glow, constellation markings.",
  NATURE:    "Nature theme: organic growth — moss, bark, leaves, petals or fungus integrated into the body and clothing.",
  TECH:      "Cyberpunk tech theme: panelled armour, exposed circuitry, thin glowing LED trim, a visor or antenna.",
  SPECIAL:   "Rare special theme: unusual materials and an unmistakably distinct design that reads as a prize.",
};

function buildPrompt(
  skinName: string,
  category?: string,
  accent?: string,
  style?: string,
  background: "transparent" | "chroma" = "transparent",
): string {
  const categoryLine = (category && CATEGORY_DIRECTION[category.toUpperCase()]) ?? "";
  // The name itself carries the creature identity (Flamebird, Ironbear,
  // Moonwitch...), so it drives the design rather than a rarity colour.
  const accentLine = accent ? `Accent colour palette: ${accent}.` : "";
  const styleBlock = STYLES[String(style ?? "cgi").toLowerCase()] ?? CGI_STYLE;
  return [
    `A collectible creature companion character named "${skinName}".`,
    `Design the creature to match its name — its species, silhouette and outfit should read as "${skinName}" at a glance.`,
    categoryLine,
    accentLine,
    styleBlock,
    BACKGROUNDS[background],
  ].filter(Boolean).join(" ");
}

// gpt-image-1 renders characters far better than dall-e-3 and supports real
// transparent backgrounds, but it requires a verified OpenAI org — so fall
// back to dall-e-3 rather than failing outright if it's unavailable.
// NOTE: `response_format` is deliberately absent. Passing it is what broke
// this function (OpenAI now rejects it with
// "Unknown parameter: 'response_format'"), which is why no skin has been
// generated since March and 8 of the 72 were never created at all.
// gpt-image-1 always returns b64_json; dall-e-3 returns a url by default,
// which is handled below.
// Image generation via Lovable's AI gateway (google/gemini-2.5-flash-image-preview).
// Billed against Lovable credits rather than the OpenAI key — the same gateway
// and key navi-chat already uses. Returns null (rather than throwing) so the
// caller can fall back to OpenAI, and reports the response shape on failure so
// a wrong assumption about the payload is visible instead of silent.
async function generateViaLovable(
  prompt: string,
  // When present, the model is given this image to work FROM rather than
  // inventing a fresh design. Used for turntable frames, where every angle
  // must be recognisably the same character.
  referencePng?: Uint8Array,
  model = "google/gemini-2.5-flash-image-preview",
): Promise<{ bytes?: Uint8Array; error?: string }> {
  const key = Deno.env.get("LOVABLE_API_KEY");
  if (!key) return { error: "LOVABLE_API_KEY not set" };

  const content = referencePng
    ? [
        { type: "text", text: prompt },
        { type: "image_url", image_url: { url: `data:image/png;base64,${bytesToBase64(referencePng)}` } },
      ]
    : prompt;

  const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content }],
      modalities: ["image", "text"],
    }),
  });

  if (!res.ok) return { error: `lovable ${res.status} ${(await res.text()).slice(0, 300)}` };

  const data = await res.json();
  const msg = data?.choices?.[0]?.message;
  // Observed shape is images[].image_url.url as a data: URI, but accept the
  // other plausible carriers rather than assuming exactly one.
  const candidate =
    msg?.images?.[0]?.image_url?.url ??
    msg?.images?.[0]?.url ??
    data?.data?.[0]?.b64_json ??
    (typeof msg?.content === "string" && msg.content.startsWith("data:image") ? msg.content : undefined);

  if (typeof candidate !== "string") {
    return { error: `lovable: no image found; keys=${JSON.stringify(Object.keys(msg ?? {}))}` };
  }
  const b64 = candidate.startsWith("data:") ? candidate.split(",")[1] ?? "" : candidate;
  if (!b64) return { error: "lovable: empty image payload" };
  return { bytes: Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)) };
}

// Turns the flat magenta plate Gemini produces into real transparency.
//
// Keying is done by flood-filling inward from the frame edges rather than by
// removing every magenta-ish pixel globally, so magenta that appears *on the
// character* (glowing trim, a gem) survives — only background connected to the
// border is cut. Edge pixels are then despilled, because anti-aliasing blends
// character colour with the magenta plate and would otherwise leave a pink
// fringe on every silhouette.
async function keyOutChroma(png: Uint8Array): Promise<Uint8Array> {
  const img = await Image.decode(png);
  const { width: w, height: h } = img;
  const px = img.bitmap; // RGBA, row-major

  // How strongly a pixel reads as the magenta key: red and blue both high while
  // green is suppressed. Neutral and non-magenta colours score at or below zero.
  const keyScore = (i: number) => Math.min(px[i], px[i + 2]) - px[i + 1];

  const HARD = 40; // definitely background
  const isBg = new Uint8Array(w * h);
  const queue: number[] = [];

  const push = (x: number, y: number) => {
    const p = y * w + x;
    if (isBg[p]) return;
    if (keyScore(p * 4) < HARD) return;
    isBg[p] = 1;
    queue.push(p);
  };

  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }

  while (queue.length) {
    const p = queue.pop()!;
    const x = p % w, y = (p / w) | 0;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (isBg[p]) { px[i + 3] = 0; continue; }

    // Despill: pull red and blue back down toward green by however much magenta
    // bled in, and fade alpha on heavily-contaminated (i.e. anti-aliased) pixels.
    const spill = keyScore(i);
    if (spill > 0) {
      const cap = px[i + 1] + Math.max(0, spill - 24);
      px[i] = Math.min(px[i], cap);
      px[i + 2] = Math.min(px[i + 2], cap);
      if (spill > 24) px[i + 3] = Math.max(0, Math.min(255, Math.round(255 * (1 - (spill - 24) / (HARD - 24)))));
    }
  }

  return await img.encode();
}

// btoa() on a 2 MB image blows the argument limit if the whole array is spread
// into String.fromCharCode at once, so build the binary string in chunks.
function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

// Evolution forms. The 3D skin is a Navi's base form; it evolves twice from
// there, and has a separate armored form based on the original March art.
// Only the skins listed here can be drawn, each form once, so the cost of this
// path is capped at three pictures per listed skin whoever calls it.
const EVOLUTION_SKINS = new Set([
  "flamebird", "aquacat", "thunderdog", "crystalfish", "shadowbunny", "ironbear",
  "stormdrake", "venombug", "frostfox", "embercore", "tidecaller", "netop",
  "warrior", "guardian", "paladin", "berserker", "sorcerer", "ranger",
  "navigator", "rocketeer", "alchemist", "scholar", "phoenix", "leviathan",
  "thundergod", "banshee", "golem", "frostgiant", "sunwyrm", "moonwitch",
  "treant", "ragnarok", "stardust", "nebula", "xenomorph", "galactic",
  "cosmic", "voidwalker", "ufo signal", "solaris", "celestial", "genesis",
  "leafspirit", "galeforce", "bloomfae", "palmshaman", "tempest", "mistcloud",
  "sunshard", "deerling", "ocelot", "raven", "wolf", "cybercore",
  "netbot", "datastream", "broadcast", "dna weaver", "magnetar", "neuromind",
  "atomspark", "soulblade", "heartbond", "hexcore", "gemstone", "starmark",
  "eye of truth", "oracle", "anchor", "axiom", "sovereign", "specter",
]);
// Evolved and final forms each take a different body plan per skin, so neither is
// just the base form with more on it, and the 72 don't all evolve the same way.
const STAGE2_BODIES = [
  "a feral hunter in a low pouncing crouch, long powerful legs, big clawed hands, wild jagged fur, mane or plumage",
  "a savage brawler leaning forward with huge clawed forearms, hackles raised, its element erupting along its back",
  "a wild spirit beast leaping through the air, long whipping ears or crest, trails of its element tearing behind it",
  "a fierce duelist mid-lunge, lean and sharp, its own limbs ending in natural blades or crystal edges",
  "a snarling four-legged predator prowling forward, low to the ground, mane, tail and ears streaming back",
];
const STAGE3_BODIES = [
  "an apex four-legged beast lowering a crown of sharp horns, huge layered mane made of living energy",
  "a sleek dragon-like spirit with a long coiling body and blade fins, rearing to strike",
  "a tall lean warlord of its kind standing upright, digitigrade legs, long claws, a tattered mane like a cloak, energy blades",
  "a predator with enormous razor wings grown from its arms, diving stance, talons forward",
  "a towering lean wolf-like stalker on all fours with bone-and-crystal armour grown from its own body and a blazing core",
  "a nine-tailed celestial predator on all fours, the fan of blade-like tails filling the frame behind it",
];
const EVOLUTION_FORMS = new Set(["stage2", "stage3", "armor"]);
// Where each form is stored. The first evolved and final drawings stay where they were.
const EVOLUTION_FILES: Record<string, string> = { stage2: "stage2-v3", stage3: "stage3-v3", armor: "armor" };
// Skins the new evolved and final drawings are open for.
const REDRAWN = new Set(["shadowbunny"]);

function evolutionPrompt(skinName: string, form: string): string {
  const i = Math.max(0, [...EVOLUTION_SKINS].indexOf(skinName.toLowerCase()));
  const subject = form === "armor"
    ? [
        `The attached image shows the character "${skinName}".`,
        "Draw its ARMORED evolution: the same creature, about 3 heads tall, encased in heavy segmented battle armour with a helmet and visor, shoulder plates, gauntlets and armoured boots.",
        "Keep what makes it recognisable: the same species, head and ear shape, main colours and eye colour.",
      ]
    : [
        `The attached image shows "${skinName}" in its small first form. Use it ONLY to learn its species, colour palette and eye colour.`,
        "Do NOT keep its pose, outfit, proportions or chibi body. Draw a creature that looks dramatically different at a glance, even as a black silhouette.",
        form === "stage2"
          ? `Draw its evolved form: an adolescent creature reshaped into ${STAGE2_BODIES[i % STAGE2_BODIES.length]}.`
          : `Draw its final form: a fully transcended creature reshaped into ${STAGE3_BODIES[i % STAGE3_BODIES.length]}.`,
        form === "stage2"
          ? "No jacket, no body armour, no human bodybuilder torso or abs. The change is in its anatomy and its element."
          : "Not a humanoid in armour and not the earlier creature with wings added. It should feel like a legendary being.",
        `It must still be unmistakably "${skinName}": the same species and head, the same ear or crest shape, main colours and eye colour.`,
        "The mood is cool, fierce and powerful: sharp silhouette, confident or menacing expression, dramatic glowing accents.",
        "Never cute, goofy, comical, round, chubby or toy-like. A large expressive head in proportion, never a tiny head on a bulky body.",
      ];
  return [
    ...subject,
    `High-end stylized 3D CGI render, like ${form === "armor" ? "a modern animated film or designer collectible" : "key art from a modern action fantasy film"}, with real depth,`,
    "physically based materials, three-point studio lighting and a strong rim light.",
    "Do not copy any character from an existing game, show or comic.",
    "Seen from the front, centred, the whole figure inside the frame. One character only. No text, logos, border or frame.",
    BACKGROUNDS.chroma,
  ].join(" ");
}

// Turntable frames. Angle 0 is the existing front render (reused, never
// regenerated); the rest are produced FROM it so the character stays
// recognisably itself instead of being redesigned per angle.
const TURNTABLE_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

function turntablePrompt(skinName: string, deg: number): string {
  return [
    `The attached image shows a 3D character named "${skinName}".`,
    `Render the EXACT SAME character rotated ${deg} degrees clockwise around its vertical axis,`,
    "as a turntable/orbit view of the same figure.",
    "Preserve the design precisely: identical species, silhouette, outfit, colours, materials,",
    "proportions, and glowing eye colour. Do not redesign, restyle, or add anything new.",
    "Keep the camera height, distance, framing, scale and lighting identical to the reference,",
    "so the frames can be played in sequence without the character jumping in size or position.",
    deg === 180 ? "This is the rear view: show the back of the head and body." : "",
    BACKGROUNDS.chroma,
  ].filter(Boolean).join(" ");
}

// Grid thumbnails. The full renders are ~2 MB each at 1024², and the skins
// grid draws them at ~56 px — a 72-card grid would pull >100 MB on mobile.
//
// ImageScript only ships nearest-neighbour resizing, which drops 15 of every
// 16 pixels going 1024 -> 256 and produces a crunchy, aliased thumbnail. Since
// the ratio is an exact factor, a box filter is both simple and correct.
// Averaging is alpha-weighted: RGB under fully transparent pixels is arbitrary
// (the magenta plate, in our case), so a naive average would drag that colour
// into every edge pixel and re-introduce the fringe the keyer just removed.
function boxDownscale(img: Image, target: number): Image {
  const f = Math.max(1, Math.floor(img.width / target));
  if (f <= 1) return img;
  const w = Math.floor(img.width / f);
  const h = Math.floor(img.height / f);
  const out = new Image(w, h);
  const src = img.bitmap;
  const dst = out.bitmap;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let rs = 0, gs = 0, bs = 0, as = 0;
      for (let dy = 0; dy < f; dy++) {
        const row = (y * f + dy) * img.width;
        for (let dx = 0; dx < f; dx++) {
          const o = (row + x * f + dx) * 4;
          const a = src[o + 3];
          rs += src[o] * a; gs += src[o + 1] * a; bs += src[o + 2] * a; as += a;
        }
      }
      const o = (y * w + x) * 4;
      dst[o]     = as ? Math.round(rs / as) : 0;
      dst[o + 1] = as ? Math.round(gs / as) : 0;
      dst[o + 2] = as ? Math.round(bs / as) : 0;
      dst[o + 3] = Math.round(as / (f * f));
    }
  }
  return out;
}

async function makeThumb(png: Uint8Array, size = 256): Promise<Uint8Array> {
  return await boxDownscale(await Image.decode(png), size).encode();
}

async function generateImage(apiKey: string, prompt: string): Promise<Uint8Array> {
  const attempts: Array<Record<string, unknown>> = [
    { model: "gpt-image-1", prompt, n: 1, size: "1024x1024", quality: "high", background: "transparent", output_format: "png" },
    { model: "dall-e-3",    prompt, n: 1, size: "1024x1024", quality: "hd" },
  ];

  const errors: string[] = [];
  for (const body of attempts) {
    const res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      errors.push(`${body.model}: ${res.status} ${(await res.text()).slice(0, 300)}`);
      continue;
    }

    const data = await res.json();
    const item = data.data?.[0];
    if (item?.b64_json) {
      return Uint8Array.from(atob(item.b64_json), (c) => c.charCodeAt(0));
    }
    if (item?.url) {
      const img = await fetch(item.url);
      if (img.ok) return new Uint8Array(await img.arrayBuffer());
      errors.push(`${body.model}: image fetch failed ${img.status}`);
      continue;
    }
    errors.push(`${body.model}: no image in response`);
  }

  throw new Error(`AI generation failed — ${errors.join(" | ")}`);
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const {
      skinName,
      skinColor,
      category,
      // "painterly" (2D hand-painted) or "cgi" (stylized 3D render). These are
      // the app's two render modes — the same character in two art treatments.
      style,
      // Write somewhere other than the default style path — used to render
      // previews without overwriting live art.
      pathOverride,
      // Regenerate even when a file already exists (restyling an existing set).
      force,
      // "lovable" (default, Lovable credits) | "openai" | "auto" (try Lovable,
      // fall back to OpenAI).
      provider: providerRaw,
      // Skip chroma keying and store the raw magenta plate — for inspecting
      // whether the model actually produced a clean, flat key colour.
      rawChroma,
      // Generate nothing; just derive the grid thumbnail from artwork that
      // already exists. Used to backfill skins rendered before thumbs existed.
      thumbOnly,
      // Build the rotatable turntable frames for this skin, using its existing
      // front render as the reference every other angle is derived from.
      turntable,
      // "stage2", "stage3" or "armor": draw that form (see EVOLUTION_SKINS).
      evolve,
    } = await req.json();
    if (!skinName) throw new Error("skinName required");

    // Each style gets its own folder. The original flat "<name>.png" layout is
    // left alone so the pre-existing art stays available as a fallback.
    const styleKey = STYLES[String(style ?? "cgi").toLowerCase()] ? String(style ?? "cgi").toLowerCase() : "cgi";

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    const { error: bucketError } = await supabase.storage.createBucket("navi-skins", { public: true });
    if (bucketError && !bucketError.message.includes("already exists")) {
      console.log("Bucket creation error:", bucketError.message);
    }

    const reply = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    if (evolve !== undefined) {
      const slug = String(skinName).toLowerCase();
      const form = String(evolve);
      if (!EVOLUTION_SKINS.has(slug) || !EVOLUTION_FORMS.has(form) || (form !== "armor" && !REDRAWN.has(slug))) return reply({ error: "not available" }, 400);
      const bucket = supabase.storage.from("navi-skins");
      const file = EVOLUTION_FILES[form];
      const out = `evolution/${slug}/${file}.png`;
      const url = `${supabaseUrl}/storage/v1/object/public/navi-skins/${out}`;
      if ((await bucket.download(out)).data) return reply({ url, cached: true });

      // Both evolutions start from the 3D skin, so one doesn't inherit the other's look.
      // The armored form grows from the March art, or the 3D skin where there is none.
      const base = `cgi/${slug}.png`;
      const sources = form === "armor" ? [`${slug.replaceAll(" ", "")}.png`, base] : [base];
      let reference: Uint8Array | undefined;
      for (const from of sources) {
        const { data } = await bucket.download(from);
        if (data) { reference = new Uint8Array(await data.arrayBuffer()); break; }
      }
      if (!reference) return reply({ error: `missing ${sources.join(" or ")}` }, 409);

      const errors: string[] = [];
      for (const model of ["google/gemini-2.5-flash-image", "google/gemini-2.5-flash-image-preview"]) {
        const r = await generateViaLovable(evolutionPrompt(skinName, form), reference, model);
        if (!r.bytes) { errors.push(`${model}: ${r.error}`); continue; }
        const art = await keyOutChroma(r.bytes);
        const { error } = await bucket.upload(out, art, { contentType: "image/png", upsert: false });
        if (error) return reply({ error: error.message }, 500);
        // The app shows these small almost everywhere.
        const small = await bucket.upload(`evolution/${slug}/thumb/${file}.png`, await makeThumb(art, 384), { contentType: "image/png", upsert: true });
        if (small.error) return reply({ error: small.error.message }, 500);
        return reply({ url, model });
      }
      return reply({ error: errors.join(" | ") }, 502);
    }

    // Everything else needs a signed-in user, and replacing or redirecting
    // existing art needs the owner.
    if (!(await getAuthedUser(req))) return reply({ error: "Sign in first" }, 401);
    if ((force || pathOverride || rawChroma) && !(await requireOwner(req))) return reply({ error: "Owner only" }, 403);

    const filePath = String(pathOverride ?? `${styleKey}/${String(skinName).toLowerCase()}.png`);
    const thumbPath = `${styleKey}/thumb/${String(skinName).toLowerCase()}.png`;
    const publicUrl = (p: string) => `${supabaseUrl}/storage/v1/object/public/navi-skins/${p}`;

    const uploadThumb = async (fullSize: Uint8Array) => {
      const thumb = await makeThumb(fullSize);
      const { error } = await supabase.storage
        .from("navi-skins")
        .upload(thumbPath, thumb, { contentType: "image/png", upsert: true });
      if (error) throw new Error(`Thumb upload failed: ${error.message}`);
      return thumb.length;
    };

    // Backfill path: derive a thumbnail from art that already exists, without
    // spending a generation.
    if (thumbOnly) {
      const { data: existing } = await supabase.storage.from("navi-skins").download(filePath);
      if (!existing) throw new Error(`No artwork at ${filePath} to thumbnail`);
      const bytes = new Uint8Array(await existing.arrayBuffer());
      const thumbBytes = await uploadThumb(bytes);
      return new Response(
        JSON.stringify({ thumbUrl: publicUrl(thumbPath), sourceBytes: bytes.length, thumbBytes }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // Turntable: reuse the front render as angle 0, derive the rest from it.
    if (turntable) {
      const slug = String(skinName).toLowerCase();
      const framePath = (deg: number) => `${styleKey}/turntable/${slug}/${deg}.png`;

      const { data: frontBlob } = await supabase.storage.from("navi-skins").download(filePath);
      if (!frontBlob) throw new Error(`No front render at ${filePath} to rotate`);
      const front = new Uint8Array(await frontBlob.arrayBuffer());

      // The viewer shows the model at ~300 px, so it loads these reduced frames
      // rather than eight 2 MB originals (which would be ~16 MB per rotation).
      const frameThumbPath = (deg: number) => `${styleKey}/turntable/${slug}/thumb/${deg}.png`;
      const FRAME_PX = 384;

      const frames: Record<number, string> = {};
      const errors: string[] = [];

      const storeFrame = async (deg: number, bytes: Uint8Array) => {
        const full = await supabase.storage.from("navi-skins")
          .upload(framePath(deg), bytes, { contentType: "image/png", upsert: true });
        if (full.error) throw new Error(full.error.message);
        const small = await supabase.storage.from("navi-skins")
          .upload(frameThumbPath(deg), await makeThumb(bytes, FRAME_PX), { contentType: "image/png", upsert: true });
        if (small.error) throw new Error(small.error.message);
        frames[deg] = publicUrl(frameThumbPath(deg));
      };

      // Angle 0 is the front render itself — copied, not regenerated.
      await storeFrame(0, front);

      for (const deg of TURNTABLE_ANGLES.slice(1)) {
        if (!force) {
          const { data: existing } = await supabase.storage.from("navi-skins").download(frameThumbPath(deg));
          if (existing) { frames[deg] = publicUrl(frameThumbPath(deg)); continue; }
        }
        const r = await generateViaLovable(turntablePrompt(skinName, deg), front);
        if (!r.bytes) { errors.push(`${deg}deg: ${r.error}`); continue; }
        try {
          await storeFrame(deg, await keyOutChroma(r.bytes));
        } catch (e) {
          errors.push(`${deg}deg store: ${e instanceof Error ? e.message : String(e)}`);
        }
      }

      return new Response(
        JSON.stringify({ frames, angles: TURNTABLE_ANGLES, errors: errors.length ? errors : undefined }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (!force) {
      const { data: fileData } = await supabase.storage.from("navi-skins").download(filePath);
      if (fileData) {
        return new Response(
          JSON.stringify({ imageUrl: `${supabaseUrl}/storage/v1/object/public/navi-skins/${filePath}`, cached: true }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }
    }

    // Prefer Lovable's gateway (Lovable credits) over OpenAI (per-image billing
    // on the OpenAI key). `provider` forces one or the other for comparison.
    const provider = String(providerRaw ?? "lovable").toLowerCase();
    let binaryData: Uint8Array | undefined;
    let lovableError: string | undefined;

    if (provider !== "openai") {
      // Gemini cannot emit alpha, so ask for a flat magenta plate and key it out.
      const r = await generateViaLovable(buildPrompt(skinName, category, skinColor, styleKey, "chroma"));
      binaryData = r.bytes;
      lovableError = r.error;
      if (!binaryData && provider === "lovable") {
        throw new Error(`Lovable image generation failed: ${lovableError}`);
      }
      // `rawChroma` skips keying so the un-processed plate can be inspected.
      if (binaryData && !rawChroma) binaryData = await keyOutChroma(binaryData);
    }

    if (!binaryData) {
      const apiKey = Deno.env.get("OPENAI_API");
      if (!apiKey) throw new Error(`OPENAI_API secret not set (lovable: ${lovableError ?? "skipped"})`);
      binaryData = await generateImage(apiKey, buildPrompt(skinName, category, skinColor, styleKey, "transparent"));
    }

    const { error: uploadError } = await supabase.storage
      .from("navi-skins")
      .upload(filePath, binaryData, { contentType: "image/png", upsert: true });
    if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

    // Always emit the grid thumbnail alongside the full render, so new skins
    // can never end up full-res-only the way the original 72 did.
    // Skipped for pathOverride previews, which are one-off and not shown in a grid.
    let thumbUrl: string | undefined;
    if (!pathOverride) {
      await uploadThumb(binaryData);
      thumbUrl = publicUrl(thumbPath);
    }

    return new Response(
      JSON.stringify({ imageUrl: publicUrl(filePath), thumbUrl, cached: false }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
