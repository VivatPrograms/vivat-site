// Refreshes hunt/ages.json, which the /hunt page uses to leave out players who joined
// EarthMC less than a day ago. Needs the secret EMC_API_KEY (an EarthMC API key).
//   at    = when it was made (minutes)
//   young = players who joined in the day before that: id -> minute they joined
//   old   = short ids of everyone else (the first 8 characters of the uuid, as uint32, base64)
// Without the key, or if EarthMC is down, the newest list we already have is published again.
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "hunt", "ages.json");
const API = "https://api.earthmc.net/v4";
const DAY = 86400e3;
const key = (process.env.EMC_API_KEY || "").trim();
const note = (level, text) => console.log(`::${level} title=Join dates::${text}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const short = (uuid) => uuid.replace(/-/g, "").slice(0, 8);

// The live site has a newer list than the repo after the first refresh.
let prev = JSON.parse(await fs.readFile(file, "utf8"));
try {
  const r = await fetch(`https://vivat.work/hunt/ages.json?t=${Date.now()}`, { signal: AbortSignal.timeout(15000) });
  const live = r.ok ? await r.json() : null;
  if (live?.old && live.at > prev.at) prev = live;
} catch {}
await fs.writeFile(file, JSON.stringify(prev));
const madeHoursAgo = ((Date.now() / 60000 - prev.at) / 60).toFixed(1);

async function api(route, ids) {
  await sleep(400); // stay well under 180 requests a minute
  return fetch(`${API}/${route}`, {
    method: ids ? "POST" : "GET",
    headers: { Accept: "application/json", "Content-Type": "application/json", ...(key && { Authorization: `Bearer ${key}` }) },
    body: ids && JSON.stringify({ query: ids }),
    signal: AbortSignal.timeout(30000),
  });
}

try {
  if (!key) {
    const r = await api("players");
    note("notice", `No EMC_API_KEY secret yet, so the list from ${madeHoursAgo} h ago stays. EarthMC answers with HTTP ${r.status}.`);
    process.exit(0);
  }
  const now = Date.now();
  const res = await api("players");
  if (!res.ok) throw new Error(`EarthMC answered with HTTP ${res.status}${res.status === 401 || res.status === 403 ? ", so check the EMC_API_KEY secret" : ""}`);
  const everyone = await res.json();
  if (!Array.isArray(everyone) || everyone.length < 20000) throw new Error("EarthMC sent an incomplete player list");

  const buf = Buffer.from(prev.old, "base64");
  const old = new Set(new Uint32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)));
  const known = new Set(everyone.map((p) => parseInt(short(p.uuid), 16)));
  const ask = everyone.filter((p) => !old.has(parseInt(short(p.uuid), 16))).map((p) => p.uuid);
  const young = {};
  let missed = 0;
  for (let i = 0, size = 100; i < ask.length; ) {
    const ids = ask.slice(i, i + size);
    const r = await api("players", ids);
    if (!r.ok) {
      if (r.status === 401 || r.status === 403 || r.status === 429) throw new Error(`EarthMC answered with HTTP ${r.status}`);
      if (size > 10) { size = Math.floor(size / 2); continue; }
      missed += ids.length; i += ids.length; continue;
    }
    for (const p of await r.json()) {
      const joined = p.timestamps?.registered;
      if (!joined) continue;
      if (now - joined < DAY) young[short(p.uuid)] = Math.floor(joined / 60000);
      else old.add(parseInt(short(p.uuid), 16));
    }
    i += ids.length;
  }
  if (missed > ask.length / 4) throw new Error(`EarthMC skipped ${missed} of ${ask.length} players`);
  const ids = Uint32Array.from([...old].filter((id) => known.has(id))).sort();
  await fs.writeFile(file, JSON.stringify({ at: Math.floor(now / 60000), young, old: Buffer.from(ids.buffer).toString("base64") }));
  note("notice", `Refreshed: ${everyone.length} players, asked about ${ask.length}, ${Object.keys(young).length} joined in the last day.`);
} catch (e) {
  note("warning", `Not refreshed, the list from ${madeHoursAgo} h ago stays. ${e.message}`);
}
