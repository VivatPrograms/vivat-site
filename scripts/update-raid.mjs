// Works out which EarthMC towns fall at the next three new days and which ruins are open, and
// writes raid/towns.json for the /raid page. Needs the secret EMC_API_KEY. No dependencies.
// Without the key, or if EarthMC is down, the newest list we already have is published again.
//   node scripts/update-raid.mjs [--force]     (skips itself if the list is under 90 minutes old)
import fs from "node:fs/promises";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "raid", "towns.json");
const API = "https://api.earthmc.net/v4";
const TILES = "https://map.earthmc.net/tiles";
const HOUR = 3600e3, DAY = 24 * HOUR;
const key = (process.env.EMC_API_KEY || "").trim();
const note = (level, text) => console.log(`::${level} title=Raid list::${text}`);
const tag = (name) => createHash("sha256").update(name).digest("hex").slice(0, 12);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let prev = null;
try { prev = JSON.parse(await fs.readFile(file, "utf8")); } catch {}
try {
  const r = await fetch(`https://vivat.work/raid/towns.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
  const live = r.ok ? await r.json() : null;
  if (live?.towns && live.at > (prev?.at || 0)) prev = live;
} catch {}
if (prev) await fs.writeFile(file, JSON.stringify(prev));
const now = Date.now();
const old = prev ? `the list from ${((now - prev.at) / HOUR).toFixed(1)} h ago stays` : "there is no list yet";

let last = 0;
async function api(route, ids) {
  await sleep(Math.max(0, last + 380 - Date.now())); // under 180 requests a minute
  last = Date.now();
  return fetch(`${API}/${route}`, {
    method: ids ? "POST" : "GET",
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: ids && JSON.stringify({ query: ids }),
    signal: AbortSignal.timeout(30000),
  });
}
async function get(route) {
  const r = await api(route);
  if (!r.ok) throw new Error(`EarthMC answered with HTTP ${r.status}${r.status === 401 || r.status === 403 ? ", so check the EMC_API_KEY secret" : ""}`);
  return r.json();
}
async function query(route, ids) {
  const out = [], batches = [];
  for (let i = 0; i < ids.length; i += 100) batches.push(ids.slice(i, i + 100));
  // Requests start 0.38 s apart but don't wait for each other's answers.
  const jobs = [];
  for (const b of batches) {
    const wait = Math.max(0, last + 380 - Date.now());
    if (wait) await sleep(wait);
    jobs.push(api(route, b).then(async (r) => {
      if (r.status === 404 || r.status === 400) return;
      if (!r.ok) throw new Error(`EarthMC answered with HTTP ${r.status}`);
      out.push(...(await r.json()));
    }));
    await sleep(0);
  }
  await Promise.all(jobs);
  return out;
}

// ---- map tiles: 1 pixel = 1 block at zoom 5
function png(buf) {
  let p = 8, w = 0, h = 0, type = 0, pal = null; const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString("latin1", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); type = d[9]; if (d[8] !== 8 || d[12]) throw new Error("unsupported PNG"); }
    if (t === "PLTE") pal = d;
    if (t === "IDAT") idat.push(d);
    p += 12 + n;
  }
  const bpp = { 2: 3, 6: 4, 3: 1, 0: 1 }[type], raw = zlib.inflateSync(Buffer.concat(idat)), row = w * bpp, px = new Uint32Array(w * h), cur = Buffer.alloc(row), up = Buffer.alloc(row);
  for (let y = 0, s = 0; y < h; y++) {
    const f = raw[s++];
    for (let i = 0; i < row; i++, s++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = up[i], c = i >= bpp ? up[i - bpp] : 0;
      let v = raw[s];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, x = Math.abs(q - a), y2 = Math.abs(q - b), z = Math.abs(q - c); v += x <= y2 && x <= z ? a : y2 <= z ? b : c; }
      cur[i] = v;
    }
    for (let x = 0; x < w; x++) {
      const i = x * bpp;
      px[y * w + x] = type === 3 ? (pal[cur[i] * 3] << 16) | (pal[cur[i] * 3 + 1] << 8) | pal[cur[i] * 3 + 2] : type === 0 ? cur[i] * 65793 : (cur[i] << 16) | (cur[i + 1] << 8) | cur[i + 2];
    }
    cur.copy(up);
  }
  return px;
}
const tiles = new Map();
function tile(tx, tz) {
  const k = `${tx}_${tz}`;
  if (!tiles.has(k)) tiles.set(k, (async () => {
    for (let i = 0; i < 3; i++) try {
      const r = await fetch(`${TILES}/minecraft_overworld/5/${k}.png`, { signal: AbortSignal.timeout(20000) });
      if (r.status === 404) return null;
      if (r.ok) return png(Buffer.from(await r.arrayBuffer()));
    } catch { await sleep(800); }
    return null;
  })());
  return tiles.get(k);
}
const shades = (r, g, b) => [255, 220, 180, 135].map((s) => (Math.floor((r * s) / 255) << 16) | (Math.floor((g * s) / 255) << 8) | Math.floor((b * s) / 255));
const LOOT = { gold: [shades(250, 238, 77), 1], diamond: [shades(92, 219, 213), 0.5], emerald: [shades(0, 217, 58), 0.3], lapis: [shades(74, 128, 255), 0.3] };
const kindOf = new Map(Object.entries(LOOT).flatMap(([k, [c]]) => c.map((x) => [x, k])));
// Colours that are probably untouched land: stone, grass, trees, water, sand, dirt.
function natural(c) {
  const r = c >> 16, g = (c >> 8) & 255, b = c & 255, rr = Math.max(r, 1);
  return Math.max(r, g, b) - Math.min(r, g, b) < 14 || (g > r && g >= b) || (b > r + 10 && b + 10 > g) ||
    (r >= g && g > b && r - g < 0.09 * rr && r - b > 0.2 * rr && r - b < 0.42 * rr) || (r - g > 0.24 * rr && r - g < 0.33 * rr && r - b > 0.42 * rr && r - b < 0.56 * rr);
}
// How many blocks of the claim look built on, and the valuable blocks visible from above.
async function look(chunks) {
  const claim = new Set(chunks.map((c) => c.join())), xs = chunks.map((c) => c[0]), zs = chunks.map((c) => c[1]);
  const x0 = Math.min(...xs) - 3, x1 = Math.max(...xs) + 3, z0 = Math.min(...zs) - 3, z1 = Math.max(...zs) + 3, around = new Map(), inside = new Map(), loot = {};
  let ring = 0;
  const wide = x1 - x0 > 60 || z1 - z0 > 60; // very spread out: only look at the claimed chunks
  const list = wide ? chunks : [];
  if (!wide) for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) list.push([x, z]);
  for (const [cx, cz] of list) {
    const px = await tile(Math.floor(cx / 32), Math.floor(cz / 32));
    if (!px) continue;
    const mine = claim.has(cx + "," + cz), ox = (((cx % 32) + 32) % 32) * 16, oz = (((cz % 32) + 32) % 32) * 16;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const c = px[(oz + z) * 512 + ox + x];
      if (!c) continue;
      if (!mine) { ring++; around.set(c, (around.get(c) || 0) + 1); continue; }
      inside.set(c, (inside.get(c) || 0) + 1);
      const k = kindOf.get(c);
      if (k) (loot[k] ||= []).push([cx * 16 + x, cz * 16 + z]);
    }
  }
  let built = 0;
  for (const [c, n] of inside) if (!natural(c) && !(ring > 500 && (around.get(c) || 0) > 0.002 * ring)) built += n;
  return { built, loot };
}

const compass = (dx, dz) => ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][Math.floor((((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360 + 22.5) / 45) % 8];

try {
  if (!key) { note("notice", `No EMC_API_KEY secret yet, so ${old}.`); process.exit(0); }
  const fellSince = prev?.towns.some((t) => t.f && t.f < now && t.f > prev.at);
  if (prev && now - prev.at < 90 * 60e3 && !fellSince && !process.argv.includes("--force")) { note("notice", `Still fresh, ${old}.`); process.exit(0); }

  const ts = (await get("")).timestamps, next = Math.round((now + (((ts.newDayTime - ts.serverTimeOfDay) % 86400) + 86400) % 86400 * 1000) / 60e3) * 60e3;
  const newDay = (ms) => next + Math.ceil((ms - next) / DAY) * DAY; // first new day at or after ms
  const names = await get("towns");
  const towns = await query("towns", names.map((t) => t.uuid || t.name));
  if (names.length < 1000 || towns.length < names.length * 0.95) throw new Error(`EarthMC sent ${towns.length} of ${names.length} towns`);

  // Who was online when. A player without a last login hides it. `seen` = hidden ones who were on the live map.
  const people = new Map(), seen = Object.fromEntries(Object.entries(prev?.seen || {}).filter(([, t]) => now - t < 42 * DAY));
  const ask = async (ids) => { for (const p of await query("players", [...new Set(ids)].filter((u) => u && !people.has(u)))) people.set(p.uuid, p); };
  const map = await (await fetch(`${TILES}/players.json`, { signal: AbortSignal.timeout(15000) })).json();
  const onMap = new Set(map.players.map((p) => p.name));
  const lastOf = (r) => {
    const p = people.get(r.uuid), n = p?.name || r.name;
    if (p?.status?.isNPC) return -1;
    if (p?.status?.isOnline || onMap.has(n)) { if (!p?.timestamps?.lastOnline) seen[tag(n)] = now; return now; }
    return p?.timestamps?.lastOnline || seen[tag(n)] || null;
  };
  const standing = towns.filter((t) => !t.status.isRuined), ruins = towns.filter((t) => t.status.isRuined);
  await ask(standing.map((t) => t.mayor?.uuid));
  const could = standing.filter((t) => { const l = t.mayor ? lastOf(t.mayor) : null; return l === null || now - l > 38 * DAY; });
  await ask(could.flatMap((t) => t.residents.map((r) => r.uuid)));

  // The map also lists members who have been away so long that the API leaves them out of the town.
  // They still save the town if they log in, and the page needs them to tell who is really new.
  const members = new Map();
  for (const layer of await (await fetch(`${TILES}/minecraft_overworld/markers.json`, { signal: AbortSignal.timeout(60000) })).json())
    for (const m of layer.markers || []) {
      const n = /<b>([^<]*)<\/b>/.exec(m.tooltip || "")?.[1], q = /Residents: (\d+) (.*?)\s*$/.exec((m.popup || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " "));
      if (n && q) members.set(n, q[2].split(/,\s*/).map((e) => e.trim()).filter(Boolean).slice(0, +q[1]));
    }
  const byName = new Map();
  const quiet = (t) => t.residents.every((r) => { const l = lastOf(r); return l === null || now - l > 38 * DAY; });
  const extra = [...new Set(could.filter(quiet).flatMap((t) => (members.get(t.name) || []).filter((n) => !t.residents.some((r) => r.name === n))))];
  for (const p of await query("players", extra)) { people.set(p.uuid, p); byName.set(p.name, { uuid: p.uuid, name: p.name }); }

  const found = [];
  for (const t of could) {
    t.all = [...t.residents, ...(members.get(t.name) || []).filter((n) => !t.residents.some((r) => r.name === n)).map((n) => byName.get(n) || { name: n })];
    const L = t.all.map((r) => [lastOf(r), people.get(r.uuid)?.name || r.name]), known = L.map((l) => l[0]).filter((l) => l > 0);
    if (!known.length) continue;
    const due = newDay(Math.max(...known) + 42 * DAY);
    if (due < next || due > next + 2 * DAY) continue; // earlier: should have fallen long ago but the server keeps it
    found.push({ t, f: due, h: L.filter((l) => l[0] === null).map((l) => l[1]) });
  }
  const founders = new Map((await query("players", [...new Set(ruins.map((t) => t.founder).filter(Boolean))])).map((p) => [p.name.toLowerCase(), p]));
  for (const t of ruins) {
    const at = t.timestamps.ruinedAt || now, cl = Math.max(newDay(at + 71.5 * HOUR), next), founder = founders.get((t.founder || "").toLowerCase());
    if (founder && at - (founder.timestamps?.lastOnline || 0) <= 30 * DAY) continue; // the owner deleted it, it didn't fall
    found.push({ t, f: 0, fell: at, cl, h: [] });
  }

  const xy = (t) => (t.coordinates?.spawn?.x == null ? null : [Math.round(t.coordinates.spawn.x), Math.round(t.coordinates.spawn.z)]);
  const tps = standing.filter((t) => t.status.canOutsidersSpawn && xy(t)).map((t) => [t.name, ...xy(t)]);
  const list = [];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let q; (q = found.pop()); ) {
      const { t, f, fell, cl, h } = q, c = t.coordinates?.townBlocks || [];
      if (!c.length) continue;
      const s = xy(t) || [c[0][0] * 16 + 8, c[0][1] * 16 + 8], { built, loot } = await look(c);
      const tp = tps.filter((e) => e[0] !== t.name).map(([n, x, z]) => [n, Math.round(Math.hypot(s[0] - x, s[1] - z)), compass(s[0] - x, s[1] - z)]).sort((a, b) => a[1] - b[1]).slice(0, 10);
      // Best first: buildings (= chests), freshly fallen, far from teleports (fewer rivals), old towns, valuable blocks.
      const age = (now - (t.timestamps.registered || now)) / DAY, bonus = Object.entries(loot).reduce((n, [k, v]) => n + (v.length > (k === "lapis" ? 10 : 0) ? LOOT[k][1] : 0), 0);
      const score = built * (f ? 1 : 1 / (1 + (now - fell) / HOUR / 18)) * (0.6 + (0.4 * Math.min(tp[0]?.[1] ?? 6000, 2000)) / 2000) * (1 + 0.3 * Math.min(age / 150, 1)) * (1 + bonus);
      list.push({ n: t.name, na: t.nation?.name || "", f, ...(cl && { cl, fell }), s, c, r: (t.all || t.residents).map((r) => r.name), ...(h.length && { h }), tp, b: built, score: Math.round(score), v: Object.fromEntries(Object.entries(loot).map(([k, v]) => [k, { n: v.length, at: v.slice(0, 60) }])) });
    }
  }));
  list.sort((a, b) => b.score - a.score);
  if (list.length < 5) throw new Error(`Only ${list.length} towns found, that can't be right`);
  await fs.writeFile(file, JSON.stringify({ at: now, next, seen, towns: list }));
  const per = (d) => list.filter((t) => t.f === next + d * DAY).length;
  note("notice", `Refreshed: ${towns.length} towns checked, ${per(0)} fall at the next new day, ${per(1)} the day after, ${per(2)} after that, ${list.filter((t) => !t.f).length} open ruins.`);
} catch (e) {
  note("warning", `Not refreshed, ${old}. ${e.message}`);
}
