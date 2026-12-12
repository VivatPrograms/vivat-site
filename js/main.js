// Vivat Studios site. Data comes from data/games.json (refreshed by a GitHub Action).
(() => {
  "use strict";
  window.__vdOK = true; // tells the inline failsafe in <head> that the script is running

  // Discord: if you ever get your Discord user ID (Settings > Advanced > Developer Mode,
  // then right-click your name > Copy User ID), paste it here and the button opens
  // your profile with an "Add Friend" button directly.
  const DISCORD_USERNAME = "vivatdev";
  const DISCORD_USER_ID = "";

  // Before the first Roblox release. Shown under the game years in the About timeline.
  const EARLY_YEARS = [
    { y: "2023", title: "Moved to Roblox", text: "Learned Luau, the language Roblox games are coded in, and started making my own games." },
    { y: "2020", title: "Started coding at 13", text: "Courses, then Python, Pygame and Godot, plus some C++ and HTML, CSS and JavaScript." },
  ];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const fmt = (n) => {
    if (n == null) return "—";
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, "") + "M";
    if (n >= 1e4) return Math.round(n / 1e3) + "K";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K";
    return String(n);
  };
  const full = (n) => (n ?? 0).toLocaleString("en-US");
  const ago = (iso) => {
    const m = Math.round((Date.now() - new Date(iso)) / 6e4);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
  };

  /* ---------- toast + discord ---------- */
  const toast = $(".toast");
  let toastT;
  const showToast = (msg) => {
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastT);
    toastT = setTimeout(() => toast.classList.remove("show"), 4200);
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; }
    catch {
      const t = Object.assign(document.createElement("textarea"), { value: text });
      document.body.append(t); t.select();
      const ok = document.execCommand("copy"); t.remove(); return ok;
    }
  };
  $$(".js-discord").forEach((b) =>
    b.addEventListener("click", async () => {
      if (DISCORD_USER_ID) {
        window.open(`https://discord.com/users/${DISCORD_USER_ID}`, "_blank", "noopener");
        return;
      }
      const ok = await copy(DISCORD_USERNAME);
      showToast(ok
        ? `Copied "${DISCORD_USERNAME}". In Discord, go to Friends > Add Friend and paste it.`
        : `Add me on Discord: ${DISCORD_USERNAME}`);
      setTimeout(() => window.open("https://discord.com/channels/@me", "_blank", "noopener"), 900);
    })
  );

  $(".js-year").textContent = new Date().getFullYear();

  const nav = $(".nav");
  // highlight the section being read in the top nav
  const links = $$(".nav-links a[href^='#']");
  const secs = links.map((a) => document.getElementById(a.getAttribute("href").slice(1))).filter(Boolean);
  const spy = () => {
    const y = scrollY + innerHeight * 0.35;
    let cur = null;
    for (const s of secs) if (s.offsetTop <= y) cur = s;
    links.forEach((a) => {
      const on = !!cur && a.getAttribute("href") === `#${cur.id}`;
      a.classList.toggle("on", on);
      if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    });
  };
  addEventListener("scroll", spy, { passive: true });
  addEventListener("resize", spy);
  spy();
  const onScroll = () => nav.classList.toggle("scrolled", scrollY > 8);
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Color.io case: the "after" number climbs from the "before" one ---------- */
  const caseTo = $(".case-to span");
  if (caseTo && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const target = parseInt(caseTo.textContent, 10), from = 10;
    if (target > from) {
      caseTo.textContent = String(from);
      const seen = new IntersectionObserver((es) => {
        if (!es.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        setTimeout(() => {
          const t0 = performance.now(), dur = 1700;
          const step = (t) => {
            const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
            caseTo.textContent = String(Math.round(from + (target - from) * e));
            if (p < 1) requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        }, 300);
      }, { threshold: 0.6 });
      seen.observe(caseTo);
    }
  }

  /* ---------- count-up ---------- */
  const countUp = (el, to, format, dur = 1400) => new Promise((done) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = format(to); done(); return; }
    const start = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - start) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = format(Math.round(to * e));
      if (p < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });

  /* ---------- intro ---------- */
  const root = document.documentElement;
  const intro = $(".intro");
  const skipIntro = !intro || root.classList.contains("no-intro");
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let introDone = false;

  // the pfp in the loader flies up into the nav logo while the curtain lifts
  function flyPfp() {
    const from = $(".js-intro-pfp"), logo = $(".nav .brand img");
    if (!from || !logo) return;
    const a = from.getBoundingClientRect(), b = logo.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const fly = from.cloneNode();
    fly.className = "intro-fly";
    Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.append(fly);
    from.style.visibility = "hidden";
    logo.style.opacity = "0";
    requestAnimationFrame(() => requestAnimationFrame(() => {
      fly.style.transform = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width})`;
    }));
    setTimeout(() => { logo.style.opacity = ""; fly.remove(); }, 950);
  }

  function finishIntro() {
    if (introDone) return;
    introDone = true;
    if (skipIntro) { root.classList.add("ready"); return; }
    flyPfp();
    intro.classList.add("out");
    setTimeout(() => root.classList.add("ready"), 250); // hero comes in as the curtain lifts
    setTimeout(() => intro.remove(), 1100);
  }

  // odometer digits: each column holds 0-9 twice so it visibly spins before it lands
  function setOdo(el, text) {
    el.innerHTML = [...text].map((ch, i) => {
      const digits = Array.from({ length: 20 }, (_, k) => `<span>${k % 10}</span>`).join("");
      return `<span class="odo-d"><span class="odo-col" style="--i:${i}">${digits}</span></span>`;
    }).join("");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      $$(".odo-col", el).forEach((col, i) => col.style.setProperty("--n", 10 + Number(text[i])));
    }));
  }

  if (!skipIntro) {
    $(".js-odo").innerHTML = '<span class="odo-d"><span class="odo-col"><span>0</span></span></span>';
    setTimeout(finishIntro, 2500); // never keep people waiting
    intro.addEventListener("pointerdown", finishIntro); // click, tap, Esc, Space or Enter skips it
    addEventListener("keydown", (e) => { if (["Escape", " ", "Enter"].includes(e.key)) finishIntro(); });
  }

  // Short and real: the counter rolls to the true visit total while the thumbnails you are about
  // to see drop onto a pile, each only once it has actually loaded.
  async function playIntro(data) {
    if (skipIntro) return finishIntro();
    const t0 = performance.now();
    setOdo($(".js-odo"), String(Math.max(1, Math.round(data.totals.visits / 1e6))));
    const pile = $(".js-intro-pile");
    const featured = (data.featured || []).map((id) => data.games.find((g) => g.universeId === id)).filter(Boolean);
    const rest = [...data.games].sort((a, b) => b.visits - a.visits).filter((g) => !featured.includes(g));
    const srcs = [...rest.slice(0, 4).reverse(), ...featured.reverse()].map((g) => g.thumb || g.icon).filter(Boolean).slice(-8);
    const imgs = srcs.map((src) => { const im = new Image(); im.src = src; return im; });
    let dropped = 0;
    for (const im of imgs) {
      if (introDone) return;
      await Promise.race([im.decode().catch(() => {}), wait(450)]);
      if (!im.naturalWidth) continue;
      const r = (Math.random() * 12 - 6).toFixed(1);
      im.alt = "";
      im.style.setProperty("--r", r);
      im.style.zIndex = String(++dropped);
      pile.append(im);
      await wait(115);
    }
    const left = 1500 - (performance.now() - t0); // let the counter finish rolling
    await wait(Math.max(280, left));
    finishIntro();
  }

  /* ---------- scroll reveals ---------- */
  const revealIO = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      revealIO.unobserve(e.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$("[data-reveal]").forEach((el) => {
    const sibs = [...el.parentElement.children].filter((c) => c.hasAttribute("data-reveal"));
    const i = sibs.indexOf(el);
    if (sibs.length > 2) el.style.setProperty("--rd", `${(i % 3) * 90}ms`);
    revealIO.observe(el);
  });

  /* ---------- tech cards: glow follows the mouse ---------- */
  $$(".tech").forEach((card) => card.addEventListener("pointermove", (e) => {
    const r = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${e.clientX - r.left}px`);
    card.style.setProperty("--my", `${e.clientY - r.top}px`);
  }));

  /* ---------- render ---------- */
  const playLabel = (n) => `<span class="live"><span class="dot"></span>${full(n)} playing</span>`;

  function renderHero(data) {
    const t = data.totals;
    $(".js-playing-text").textContent = t.playing > 0
      ? `${full(t.playing)} people playing my games right now`
      : "Live on Roblox";
    const end = $(".js-playing-end");
    if (end && t.playing > 0) end.textContent = `${full(t.playing)} people are in my games as you read this`;
    $(".js-total-visits-text").textContent = `${fmt(t.visits)}+ visits across ${t.games} games`;
    $(".js-total-visits-short").textContent = `${fmt(t.visits)}+`;
    // thumbnail wall: every game icon, spread over columns that slowly drift
    const icons = [...data.games].filter((g) => g.icon).sort((a, b) => b.visits - a.visits);
    // as many columns as the CSS grid has at this screen size (4 on tablets, 3 elsewhere)
    const wallIn = $(".js-wall");
    const cols = Math.max(1, getComputedStyle(wallIn).gridTemplateColumns.split(" ").filter(Boolean).length);
    wallIn.dataset.cols = cols;
    const colHtml = Array.from({ length: cols }, (_, c) => {
      const mine = icons.filter((_, i) => i % cols === c);
      // games with a real crowd in them right now get a small live badge (tiny counts would only dilute it)
      const imgs = mine.map((g) => `<div class="wall-tile"><img src="${esc(g.icon)}" alt="" decoding="async" width="256" height="256">${
        g.playing >= 20 ? `<span class="live" title="${full(g.playing)} playing ${esc(g.name)} right now"><span class="dot"></span>${full(g.playing)}</span>` : ""}</div>`).join("");
      return `<div class="wall-col" style="--t:${48 + c * 10}s">${imgs}${imgs}</div>`;
    });
    wallIn.innerHTML = colHtml.join("");
  }

  function renderStats(data) {
    const t = data.totals;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const k = e.target.dataset.stat;
        if (k === "visits") countUp(e.target, t.visits, (n) => fmt(n) + "+");
        else if (k === "playing") countUp(e.target, t.playing, full);
        else if (k === "likes") countUp(e.target, t.likes, (n) => fmt(n));
        else if (k === "peak") countUp(e.target, Math.max(0, ...data.games.map(peakOf)), fmt);
        else if (k === "million") countUp(e.target, data.games.filter((g) => g.visits >= 1e6).length, String);
        else countUp(e.target, t.games, String);
      });
    }, { threshold: 0.4 });
    $$("[data-stat]").forEach((el) => io.observe(el));
    const fresh = data.updated && Date.now() - new Date(data.updated) < 24 * 36e5;
    $(".js-updated").textContent = fresh ? `Live from Roblox · updated ${ago(data.updated)}` : "From Roblox's public stats";
    const lr = $(".js-last-run");
    // only brag about the refresh while it's fresh; a stale date would undercut the claim
    if (lr && data.updated && Date.now() - new Date(data.updated) < 3 * 36e5) {
      lr.textContent = ago(data.updated); lr.closest(".last-run").hidden = false;
    }
  }

  // "11.8M visits in 6 months" - how fast a game grew since release
  const growth = (g, now) => {
    const m = Math.max(1, Math.round((now - new Date(g.created)) / 2.63e9));
    const when = m < 24 ? `${m} month${m > 1 ? "s" : ""}` : `under ${Math.ceil(m / 12)} years`;
    return `${fmt(g.visits)} visits in ${when}`;
  };

  // peak players at once: the hand-set record from site.config.json, or today's crowd if that's bigger
  const peakOf = (g) => Math.max(g.peak || 0, g.playing || 0);

  function renderFeatured(data) {
    const now = new Date(data.updated);
    const byId = Object.fromEntries(data.games.map((g) => [g.universeId, g]));
    // biggest first, so the order keeps itself right as the numbers change
    const list = data.featured.map((id) => byId[id]).filter(Boolean).sort((a, b) => b.visits - a.visits);
    const track = $(".js-featured");
    track.innerHTML = list.map((g, i) => `
      <a class="hit" href="${esc(g.url)}" target="_blank" rel="noopener" aria-roledescription="slide" aria-label="${i + 1} of ${list.length}: play ${esc(g.name)} on Roblox">
        <div class="hit-media">${g.thumb ? `<img src="${esc(g.thumb)}" alt="" decoding="async" width="768" height="432">` : ""}</div>
        <div class="hit-info">
          <div class="hit-txt">
            <span class="hit-rank">#${i + 1} · ${esc(g.tag)}</span>
            <h3>${g.icon ? `<img src="${esc(g.icon)}" alt="" width="40" height="40" decoding="async">` : ""}${esc(g.name)}</h3>
            <ul class="hit-chips">
              ${peakOf(g) >= 1000 ? `<li class="hit-peak" title="Most people playing at the same time">${fmt(peakOf(g))} peak CCU</li>` : ""}
              ${g.playing >= 20 ? `<li><span class="dot"></span>${full(g.playing)} playing</li>` : ""}
              <li>${growth(g, now)}</li>
              ${g.rating >= 70 ? `<li>${g.rating}% liked</li>` : ""}
            </ul>
          </div>
          <span class="hit-play">Play<svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16"><path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M7 17 17 7M9 7h8v8"/></svg></span>
        </div>
      </a>`).join("");
    setupHits(track, list);
  }

  // The hits slider: swipe, arrows or dots. It moves on its own every few seconds while it's
  // on screen, pauses under the mouse, and stops for good once the visitor takes over.
  function setupHits(track, list) {
    const slides = [...track.children];
    const dotsEl = $(".js-hits-dots");
    if (slides.length < 2) return;
    dotsEl.innerHTML = list.map((g) => `<button type="button" aria-label="Show ${esc(g.name)}"></button>`).join("");
    const dots = [...dotsEl.children];
    const prev = $(".js-hits-prev"), next = $(".js-hits-next");
    prev.hidden = next.hidden = false;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let cur = 0;
    const mark = () => dots.forEach((d, k) => d.setAttribute("aria-current", String(k === cur)));
    const go = (i) => {
      cur = (i + slides.length) % slides.length;
      track.scrollTo({ left: slides[cur].offsetLeft, behavior: still ? "auto" : "smooth" });
      mark();
    };
    let raf = 0;
    track.addEventListener("scroll", () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const step = slides[1].offsetLeft - slides[0].offsetLeft;
        cur = Math.min(slides.length - 1, Math.max(0, Math.round(track.scrollLeft / step)));
        mark();
      });
    }, { passive: true });
    mark();

    let auto = !still, paused = false, seen = false;
    const timer = setInterval(() => { if (auto && !paused && seen && !document.hidden) go(cur + 1); }, 5000);
    const stop = () => { auto = false; clearInterval(timer); };
    prev.addEventListener("click", () => { stop(); go(cur - 1); });
    next.addEventListener("click", () => { stop(); go(cur + 1); });
    dots.forEach((d, k) => d.addEventListener("click", () => { stop(); go(k); }));
    track.addEventListener("touchstart", stop, { passive: true });
    track.addEventListener("wheel", (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) stop(); }, { passive: true });
    track.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); stop(); go(cur + (e.key === "ArrowRight" ? 1 : -1)); }
    });
    const box = $(".hits");
    box.addEventListener("pointerenter", () => (paused = true));
    box.addEventListener("pointerleave", () => (paused = false));
    box.addEventListener("focusin", () => (paused = true));
    box.addEventListener("focusout", () => (paused = false));
    new IntersectionObserver(([e]) => (seen = e.isIntersecting), { threshold: 0.5 }).observe(box);
  }

  let sortKey = "visits", query = "";
  function renderGrid(data) {
    const q = query.trim().toLowerCase();
    const sorters = {
      visits: (a, b) => b.visits - a.visits,
      playing: (a, b) => b.playing - a.playing || b.visits - a.visits,
      rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.visits - a.visits,
      created: (a, b) => new Date(b.created) - new Date(a.created),
    };
    const list = data.games.filter((g) => !q || (g.name + " " + g.tag).toLowerCase().includes(q)).sort(sorters[sortKey]);
    $(".js-empty").hidden = list.length > 0;
    $(".js-grid").innerHTML = list.map((g, i) => `
      <a class="card" style="--i:${i}" href="${esc(g.url)}" target="_blank" rel="noopener" title="${esc(g.blurb)}">
        <div class="card-img">
          ${g.icon ? `<img src="${esc(g.icon)}" alt="" loading="lazy" decoding="async" width="512" height="512">` : ""}
          ${g.isNew ? `<span class="new">NEW</span>` : ""}
          ${g.playing > 0 ? playLabel(g.playing) : ""}
        </div>
        <h3>${esc(g.name)}</h3>
        <p class="card-meta">${fmt(g.visits)} visits${g.rating >= 70 ? ` · ${g.rating}%` : ""}</p>
      </a>`).join("");
  }

  function renderAbout(data) {
    const years = {};
    data.games.forEach((g) => (years[new Date(g.created).getFullYear()] ||= []).push(g));
    const keys = Object.keys(years).sort().reverse();
    $(".js-timeline").innerHTML = keys.map((y) => {
      const gs = years[y].sort((a, b) => new Date(a.created) - new Date(b.created));
      const v = gs.reduce((s, g) => s + g.visits, 0);
      const best = [...gs].sort((a, b) => b.visits - a.visits)[0];
      return `<li class="year"><h4>${y}</h4><div><p class="ysum">${gs.length} game${gs.length > 1 ? "s" : ""} · ${fmt(v)} visits · biggest: ${esc(best.name)}</p>
        <ul>${gs.map((g) => `<li><a href="${esc(g.url)}" target="_blank" rel="noopener" title="${esc(g.name)}">${g.icon ? `<img src="${esc(g.icon)}" alt="${esc(g.name)}" loading="lazy" decoding="async">` : esc(g.name)}</a></li>`).join("")}</ul></div></li>`;
    }).join("") + EARLY_YEARS.map((e) => `<li class="year year-early"><h4>${e.y}</h4><div><p class="ytitle">${esc(e.title)}</p><p class="ysum">${esc(e.text)}</p></div></li>`).join("");
  }


  /* ---------- Color.io chart: players online, real numbers from Roblox analytics ---------- */
  function renderTrend() {
    const box = $(".js-trend");
    if (!box) return;
    fetch("data/colorio-trend.json").then((r) => r.json()).then((t) => {
      const asDay = (k) => new Date(k + "T00:00:00Z");
      const day = (d) => d.toLocaleString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
      const peakBy = Object.fromEntries(t.peak.map((o) => [o.d, o.n]));
      const days = t.avg.map((o) => ({ key: o.d, d: asDay(o.d), a: o.n, p: peakBy[o.d] }));
      const n = days.length;
      const p0 = days.findIndex((x) => x.p != null);
      const low = days.slice(0, p0 > 0 ? p0 : n).reduce((b, x, i) => (x.a < days[b].a ? i : b), 0);
      const tip = document.createElement("div");
      tip.className = "trend-tip";
      box.append(tip);
      box.setAttribute("aria-label", `Color.io players online. October: about ${days[low].a} on average (${day(days[low].d)}). After A/B testing went live on 8 November and Roblox started recommending it on 21 November, the busiest hour reached ${full(Math.max(...days.map((x) => x.p ?? 0)))} players online at once.`);

      let ac;
      const draw = () => {
        if (ac) ac.abort();
        ac = new AbortController();
        const W = box.clientWidth, H = box.clientHeight;
        const narrow = W < 520;
        const m = { l: 40, r: narrow ? 40 : 54, t: 46, b: 26 };
        const iw = W - m.l - m.r, ih = H - m.t - m.b, yMax = 900;
        const X = (i) => m.l + (i / (n - 1)) * iw;
        const Y = (v) => m.t + ih - (Math.min(v, yMax) / yMax) * ih;
        const idx = (k) => days.findIndex((x) => x.key === k);
        const ticks = [0, 200, 400, 600, 800];
        const area = `M${X(0)},${Y(0)} ` + days.map((x, i) => `L${X(i).toFixed(1)},${Y(x.a).toFixed(1)}`).join(" ") + ` L${X(n - 1)},${Y(0)} Z`;
        const avgLine = days.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x.a).toFixed(1)}`).join(" ");
        const peakLine = days.map((x, i) => (x.p == null ? "" : `${i === p0 ? "M" : "L"}${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`)).join(" ");
        const months = days.map((x, i) => (x.d.getUTCDate() === 1 ? `<text x="${X(i)}" y="${H - 6}" text-anchor="middle">${x.d.toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>` : "")).join("");
        const anns = [
          { k: "2026-11-21", text: "Roblox starts recommending it", short: "Recommended", y: 14 },
          { k: "2026-11-08", text: "A/B testing goes live", short: "A/B tests live", y: 32 },
        ].map((a) => ({ ...a, i: idx(a.k) })).filter((a) => a.i >= 0)
          .map((a) => `<line x1="${X(a.i)}" x2="${X(a.i)}" y1="${a.y + 4}" y2="${Y(0)}"/><text x="${X(a.i) - 6}" y="${a.y}" text-anchor="end">${narrow ? a.short : a.text}</text>`).join("");
        const last = days[n - 1], L = days[low];
        const bi = days.reduce((b, x, i) => ((x.p ?? -1) > (days[b].p ?? -1) ? i : b), 0), best = days[bi];
        const bestAtEnd = bi >= n - 2;
        box.querySelector("svg")?.remove();
        box.insertAdjacentHTML("afterbegin", `
          <svg viewBox="0 0 ${W} ${H}" aria-hidden="true">
            <g class="grid">${ticks.map((v) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/>`).join("")}</g>
            <g class="axis">${ticks.map((v) => `<text x="${m.l - 8}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`).join("")}${months}</g>
            <g class="ann">${anns}</g>
            <path d="${area}" fill="rgba(47,91,255,.13)"/>
            <path d="${avgLine}" fill="none" stroke="rgba(47,91,255,.45)" stroke-width="1.5" stroke-linejoin="round"/>
            <path d="${peakLine}" fill="none" stroke="#2f5bff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
            <circle cx="${X(low)}" cy="${Y(L.a)}" r="4" fill="#fff" stroke="#2f5bff" stroke-width="2"/>
            <text class="lbl-sm" x="${X(low)}" y="${Y(L.a) - 14}" text-anchor="middle">${narrow ? L.a : `${L.a} on average`}</text>
            ${best.p != null ? `<circle cx="${X(bi)}" cy="${Y(best.p)}" r="4.5" fill="#2f5bff" stroke="#fff" stroke-width="2"/>
            <text class="lbl" x="${bestAtEnd ? X(bi) + 9 : X(bi)}" y="${bestAtEnd ? Y(best.p) + 6 : Y(best.p) - 12}" text-anchor="${bestAtEnd ? "start" : "middle"}">${full(best.p)}</text>` : ""}
            <text class="lbl-sm" x="${X(n - 1) + 9}" y="${Y(last.a) + 4}">${last.a}</text>
            <g class="hov" style="display:none">
              <line class="xh" y1="${m.t}" y2="${Y(0)}"/>
              <circle class="ha" r="4" fill="#fff" stroke="#2f5bff" stroke-width="2"/>
              <circle class="hp" r="4.5" fill="#2f5bff" stroke="#fff" stroke-width="2"/>
            </g>
          </svg>`);
        const svg = box.querySelector("svg"), hov = svg.querySelector(".hov");
        const hp = hov.querySelector(".hp"), ha = hov.querySelector(".ha"), xh = hov.querySelector(".xh");
        const move = (e) => {
          const r = svg.getBoundingClientRect();
          const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) - m.l) / iw * (n - 1))));
          const x = days[i], cx = X(i);
          hov.style.display = "";
          xh.setAttribute("x1", cx); xh.setAttribute("x2", cx);
          ha.setAttribute("cx", cx); ha.setAttribute("cy", Y(x.a));
          hp.style.display = x.p == null ? "none" : "";
          if (x.p != null) { hp.setAttribute("cx", cx); hp.setAttribute("cy", Y(x.p)); }
          tip.innerHTML = `<b>${day(x.d)}</b><span>${x.p != null ? `Busiest hour ${full(x.p)} · ` : ""}average ${full(x.a)}</span>`;
          const tw = tip.offsetWidth;
          tip.style.left = `${Math.max(tw / 2, Math.min(W - tw / 2, cx))}px`;
          tip.style.top = `${Y(x.p ?? x.a) - 12}px`;
          tip.style.opacity = 1;
        };
        const hide = () => { hov.style.display = "none"; tip.style.opacity = 0; };
        svg.addEventListener("pointermove", move);
        svg.addEventListener("pointerdown", move);
        // a mouse leaving hides it; on touch the tip stays until you tap somewhere else
        svg.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hide(); });
        document.addEventListener("pointerdown", (e) => { if (!svg.contains(e.target)) hide(); }, { signal: ac.signal });
      };
      draw();
      let rt;
      addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(draw, 150); });
    }).catch((e) => console.error(e));
  }
  renderTrend();

  /* ---------- boot ---------- */
  // the page head already started this request; fall back to a fresh one if that failed
  (window.__vdData || Promise.reject())
    .catch(() => fetch(`data/games.json?v=${Math.floor(Date.now() / 3e5)}`).then((r) => r.json()))
    .then((data) => {
      renderHero(data);
      let wt;
      addEventListener("resize", () => {
        clearTimeout(wt);
        wt = setTimeout(() => {
          const w = $(".js-wall");
          const n = getComputedStyle(w).gridTemplateColumns.split(" ").filter(Boolean).length;
          if (String(n) !== w.dataset.cols) renderHero(data);
        }, 200);
      });
      renderStats(data);
      renderFeatured(data);
      renderGrid(data);
      $(".js-games-count").textContent = `${data.games.length} games I've worked on.`;
      renderAbout(data);
      const pac = data.games.find((g) => g.universeId === 10340721921);
      if (pac) {
        const [v, ...rest] = growth(pac, new Date(data.updated)).split(" visits ");
        $(".js-pac-visits").textContent = v;
        $(".js-pac-time").textContent = rest.join(" visits ");
        if (peakOf(pac) >= 1000) $(".js-pac-peak").textContent = fmt(peakOf(pac));
      }
      // main project (BloxNote): live numbers
      const bn = data.games.find((g) => g.universeId === 10765158336);
      if (bn) {
        $$(".js-now-link").forEach((el) => (el.href = bn.url));
        $(".js-now-visits").textContent = fmt(bn.visits);
        $(".js-now-favs").textContent = fmt(bn.favorites);
        if (bn.rating >= 70) $(".js-now-liked").textContent = `${bn.rating}%`;
        else $(".js-now-liked").parentElement.hidden = true;
        $(".js-now-grow").textContent = growth(bn, new Date(data.updated));
        $(".js-now-live").outerHTML = bn.playing > 0 ? playLabel(bn.playing) : "";
      }
      // case studies: real icon + a live, clickable player count anyone can check on Roblox
      $$(".js-gicon").forEach((img) => {
        const g = data.games.find((x) => String(x.universeId) === img.dataset.u);
        if (g && g.icon) img.src = g.icon; else img.hidden = true;
      });
      $$(".js-glive").forEach((el) => {
        const g = data.games.find((x) => String(x.universeId) === el.dataset.u);
        if (!g) { el.hidden = true; return; }
        el.href = g.url;
        el.innerHTML = g.playing > 0 ? `<span class="dot"></span>${full(g.playing)} playing right now` : "Play it on Roblox";
      });
      playIntro(data);
      $$(".sort").forEach((b) => b.addEventListener("click", () => {
        $$(".sort").forEach((x) => x.classList.toggle("is-on", x === b));
        sortKey = b.dataset.sort; renderGrid(data);
      }));
      $(".js-search").addEventListener("input", (e) => { query = e.target.value; renderGrid(data); });
    })
    .catch((e) => {
      console.error(e);
      finishIntro();
      $(".js-featured").innerHTML = `<p>Couldn't load the games right now. <a href="https://www.roblox.com/users/427702746/profile">See them on Roblox</a>.</p>`;
    });
})();
