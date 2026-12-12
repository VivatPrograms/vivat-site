// Pulls fresh game data + images from the public Roblox APIs and writes
// data/games.json and assets/games/*.webp. No dependencies: needs Node 18+.
// Run:  node scripts/update-data.mjs
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(await fs.readFile(path.join(root, "site.config.json"), "utf8"));
const imgDir = path.join(root, "assets", "games");
await fs.mkdir(imgDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url, asJson = true) {
  let last;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { headers: { accept: asJson ? "application/json" : "*/*" } });
      if (r.ok) return asJson ? r.json() : Buffer.from(await r.arrayBuffer());
      last = new Error(`${r.status} ${url}`);
      if (r.status !== 429 && r.status < 500) break;
    } catch (e) { last = e; }
    await sleep(1500 * (i + 1));
  }
  throw last;
}

// Thumbnails can come back "Pending" the first time; retry those a few times.
async function thumbs(url, pick) {
  for (let i = 0; i < 4; i++) {
    const res = await get(url);
    if (!res.data.some((d) => pick(d)?.state === "Pending")) return res.data;
    await sleep(2000);
  }
  return (await get(url)).data;
}

async function save(url, file) {
  if (!url) return false;
  try {
    await fs.writeFile(path.join(imgDir, file), await get(url, false));
    return true;
  } catch (e) {
    console.warn("image failed:", file, e.message);
    return false;
  }
}
const exists = (f) => fs.access(f).then(() => true, () => false);

const cleanName = (s) =>
  s.replace(/\[[^\]]*\]/g, "")
   .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}]/gu, "")
   .replace(/\s+/g, " ").trim();

// 1. Which games: profile favorites + extra - hidden
const fav = await get(`https://games.roblox.com/v2/users/${cfg.robloxUserId}/favorite/games?limit=100&sortOrder=Desc`);
let ids = fav.data.map((g) => g.id);
for (const id of cfg.extra || []) if (!ids.includes(id)) ids.push(id);
for (const id of cfg.featured || []) if (!ids.includes(id)) ids.push(id);
ids = ids.filter((id) => !(cfg.hidden || []).includes(id));
const q = ids.join(",");

// 2. Stats
const [details, votes, icons, shots] = await Promise.all([
  get(`https://games.roblox.com/v1/games?universeIds=${q}`),
  get(`https://games.roblox.com/v1/games/votes?universeIds=${q}`),
  thumbs(`https://thumbnails.roblox.com/v1/games/icons?universeIds=${q}&size=512x512&format=Webp&isCircular=false`, (d) => d),
  thumbs(`https://thumbnails.roblox.com/v1/games/multiget/thumbnails?universeIds=${q}&countPerUniverse=1&size=768x432&format=Webp`, (d) => d.thumbnails?.[0]),
]);
const byId = (arr, key = "id") => Object.fromEntries(arr.map((x) => [x[key], x]));
const D = byId(details.data), V = byId(votes.data), I = byId(icons, "targetId"), T = byId(shots, "universeId");

// 3. Images (keep the old file if Roblox doesn't give a new one)
const games = [];
for (const id of ids) {
  const d = D[id];
  if (!d) { console.warn("no details for", id); continue; }
  const icon = `${id}-icon.webp`, thumb = `${id}-thumb.webp`;
  const iconUrl = I[id]?.state === "Completed" ? I[id].imageUrl : null;
  const thumbUrl = T[id]?.thumbnails?.[0]?.state === "Completed" ? T[id].thumbnails[0].imageUrl : null;
  const [hasIcon, hasThumb] = await Promise.all([
    save(iconUrl, icon).then((ok) => ok || exists(path.join(imgDir, icon))),
    save(thumbUrl, thumb).then((ok) => ok || exists(path.join(imgDir, thumb))),
  ]);
  const up = V[id]?.upVotes ?? 0, down = V[id]?.downVotes ?? 0;
  const extra = cfg.games?.[id] || {};
  games.push({
    universeId: id,
    placeId: d.rootPlaceId,
    name: extra.name || cleanName(d.name) || d.name,
    tag: extra.tag || d.genre || "Game",
    blurb: extra.blurb || (d.description || "").split("\n").find((l) => cleanName(l).length > 20)?.trim() || "",
    isNew: !!extra.isNew,
    peak: extra.peak || null, // most players at once ever, set by hand in site.config.json
    creator: d.creator?.name || "",
    created: d.created,
    updated: d.updated,
    visits: d.visits,
    playing: d.playing,
    favorites: d.favoritedCount,
    likes: up,
    rating: up + down ? Math.round((up / (up + down)) * 100) : null,
    icon: hasIcon ? `assets/games/${icon}` : null,
    thumb: hasThumb ? `assets/games/${thumb}` : null,
    url: `https://www.roblox.com/games/${d.rootPlaceId}`,
  });
}

// 4. Avatar for the About section
const av = await get(`https://thumbnails.roblox.com/v1/users/avatar?userIds=${cfg.robloxUserId}&size=720x720&format=Webp`);
await save(av.data[0]?.imageUrl, "../avatar.webp");
const head = await get(`https://thumbnails.roblox.com/v1/users/avatar-headshot?userIds=${cfg.robloxUserId}&size=150x150&format=Webp`);
await save(head.data[0]?.imageUrl, "../avatar-head.webp");

const sum = (k) => games.reduce((a, g) => a + (g[k] || 0), 0);
const out = {
  updated: new Date().toISOString(),
  featured: (cfg.featured || []).filter((id) => games.some((g) => g.universeId === id)),
  totals: { games: games.length, visits: sum("visits"), playing: sum("playing"), favorites: sum("favorites"), likes: sum("likes") },
  games,
};
await fs.mkdir(path.join(root, "data"), { recursive: true });
await fs.writeFile(path.join(root, "data", "games.json"), JSON.stringify(out, null, 1));
console.log(`OK: ${games.length} games, ${out.totals.visits.toLocaleString("en")} visits, ${out.totals.playing} playing`);
