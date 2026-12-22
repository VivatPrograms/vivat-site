# vivat.work: Vivat Dev site

A fast static site (plain HTML/CSS/JS, no build step). A GitHub Action pulls fresh stats
from Roblox every 30 minutes (visits, players online, likes, icons, thumbnails) and republishes it.

```
index.html            the page
css/style.css         the look
js/main.js            renders games + stats; Discord button settings at the top
data/games.json       stats snapshot (the Action overwrites it on every deploy)
assets/               logo, avatar, share image, game icons/thumbnails
site.config.json      which games are featured, names, short blurbs
scripts/update-data.mjs   fetches everything from the Roblox API
.github/workflows/deploy.yml   refresh + publish every 30 min
og.html               source of assets/og.jpg (the link-preview image), not published
data/colorio-trend.json   Color.io players-online chart (refresh with scripts/update-colorio-trend.py)
hunt/ages.json            who joined EarthMC less than a day ago (scripts/update-ages.mjs, needs the EMC_API_KEY secret)
raid/towns.json           which EarthMC towns fall next and which ruins are open (scripts/update-raid.mjs, same secret)
robots.txt, sitemap.xml   tell Google the site exists and may be indexed
```

---

## Go live: step by step (about 15 minutes)

### 1. Put the site on GitHub
1. Go to https://github.com/new while logged in as **VivatPrograms**.
2. Repository name: `vivat-site`. Choose **Public** (GitHub Pages is free only on public repos).
   Don't add a README. Click **Create repository**.
3. Open PowerShell **in this folder** and run these one by one:
   ```powershell
   git init -b main
   git add .
   git commit -m "Vivat Dev site"
   git remote add origin https://github.com/VivatPrograms/vivat-site.git
   git push -u origin main
   ```

### 2. Turn on GitHub Pages
1. In the repo: **Settings → Pages**.
2. Under **Build and deployment → Source**, pick **GitHub Actions**.
3. Open the **Actions** tab. "Update stats & deploy" should be running (if not: click it → **Run workflow**).
   When it turns green, the site is live at `https://vivatprograms.github.io/vivat-site/`.

### 3. Point vivat.work at it (Namecheap)
1. Namecheap → **Domain List** → **vivat.work** → **Manage** → **Advanced DNS** tab.
2. Under **Host Records**, **delete** these if they're there (Namecheap's parking page):
   - `CNAME` `www` → `parkingpage.namecheap.com`
   - any `URL Redirect Record` for `@`
3. ⚠️ **Do NOT touch the `notify` record.** It runs the Roblox comeback notifications.
4. Click **Add New Record** and add these 5:

   | Type | Host | Value | TTL |
   |---|---|---|---|
   | A Record | `@` | `185.199.108.153` | Automatic |
   | A Record | `@` | `185.199.109.153` | Automatic |
   | A Record | `@` | `185.199.110.153` | Automatic |
   | A Record | `@` | `185.199.111.153` | Automatic |
   | CNAME Record | `www` | `vivatprograms.github.io.` | Automatic |

   Click the green ✓ after each one.

### 4. Tell GitHub about the domain
1. Repo → **Settings → Pages → Custom domain**: type `vivat.work` → **Save**.
2. Wait until it says **DNS check successful** (usually 5–30 min, sometimes up to a few hours).
3. Tick **Enforce HTTPS** (it may take a bit before the box can be ticked).

Done: **https://vivat.work** 🎉 (and `www.vivat.work` redirects to it).

### Optional but smart: verify the domain
Stops anyone else from ever using vivat.work on GitHub Pages.
GitHub → your profile picture → **Settings → Pages → Add a domain** → `vivat.work`.
GitHub shows a TXT record. Add it in Namecheap Advanced DNS (Type: TXT Record, Host and Value exactly as shown),
then click **Verify** on GitHub.

---

## Changing things later
- **Add a game:** favorite it on your Roblox profile. It shows up after the next refresh (max 30 min).
- **Hide a game:** put its universe id in `"hidden"` in `site.config.json`.
- **Biggest hits slider (right under the hero):** the `"featured"` list in `site.config.json` picks the games; the slider sorts them by visits by itself.
- **Name, tag or blurb of a game:** the `"games"` section in `site.config.json`.
- **Peak CCU on a hits slide:** `"peak"` on that game in `site.config.json` (most players at once ever; hidden under 1,000). Roblox has no public record of this, so it is set by hand.
- **Discord button:** top of `js/main.js`. Right now it copies `vivatdev` and opens Discord.
  If you paste your Discord **User ID** in `DISCORD_USER_ID`, it opens your profile with an Add Friend button directly.
  (Discord → Settings → Advanced → turn on Developer Mode → right-click yourself → Copy User ID.)
- **Color.io players-online chart:** this one is not automatic, because it needs your private analytics key.
  Run `python scripts/update-colorio-trend.py` on your PC (it reads the key from `Desktop\analytics.txt`,
  never prints or saves it), then commit `data/colorio-trend.json`. Run it at least every 4 weeks: Roblox keeps
  busiest-hour data for 28 days, and the script keeps every day it has already saved.
- **Link preview image (Discord, X):** edit `og.html`, open it at `http://localhost:5180/og.html`, then save a
  1200×630 screenshot as `assets/og.png` (Edge: `msedge --headless=new --window-size=1200,630 --screenshot=assets\og.png http://localhost:5180/og.html`),
  then shrink it to the file the site uses: `python -c "from PIL import Image; Image.open('assets/og.png').convert('RGB').save('assets/og.jpg', quality=86)"`.
- **Metric boxes (Color.io and Power a City):** in `index.html`, search for `class="cm"`. Keep 4 per case; the page reads better short.
- **"Usually a good fit" list (contact box):** in `index.html`, search for `class="fit"`.
- **Hero proof row (the 3 small cards under the buttons):** in `index.html`, search for `class="proof"`.
- **Live badges on the hero picture wall:** only games with 20+ players online get one. Change the number in `js/main.js` (search `playing >= 20`).
- After editing: `git add . ; git commit -m "update" ; git push`. It's live in about a minute.

Note: GitHub pauses timed workflows on repos with no commits for 60 days. If the stats stop updating,
open **Actions → Update stats & deploy → Enable workflow** (or push any small change).

## Preview on your PC
```powershell
python -m http.server 5180
```
Then open http://localhost:5180
