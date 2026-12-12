"""
Refresh data/colorio-trend.json (the Color.io "players online" chart) from Roblox analytics.

Run on your own PC, from the site folder:
    python scripts/update-colorio-trend.py

Needs the Open Cloud analytics key in a file (never printed, never saved here):
    ROBLOX_ANALYTICS_KEY_FILE, else C:\\Users\\PC\\Desktop\\analytics.txt, else ~/Desktop/analytics.txt

What it writes (players online only, no daily player counts):
    avg   average players online per day since 1 Oct 2026 = daily players x playtime per player / 1440
    peak  busiest hour of each day. Roblox keeps only 28 days of this.
Days that are still being counted (today and yesterday) are not fetched. Days already in the file are kept,
so a run only adds or updates days and never makes the chart shorter.
"""

import datetime as dt
import json
import os
import time
import urllib.error
import urllib.request

UNIVERSE = "7133320099"
START = "2026-10-01"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "data", "colorio-trend.json")
BASE = "https://apis.roblox.com/analytics-query-api/"


def key_file():
    for p in (os.environ.get("ROBLOX_ANALYTICS_KEY_FILE"), r"C:\Users\PC\Desktop\analytics.txt",
              os.path.join(os.path.expanduser("~"), "Desktop", "analytics.txt")):
        if p and os.path.exists(p):
            return p
    raise SystemExit("No analytics key file found. Set ROBLOX_ANALYTICS_KEY_FILE.")


with open(key_file(), encoding="utf-8-sig") as f:
    KEY = max(f.read().split(), key=len)


def call(method, url, body=None):
    time.sleep(2.2)  # API limit: 30 requests a minute
    req = urllib.request.Request(url, data=json.dumps(body).encode() if body else None, method=method)
    req.add_header("x-api-key", KEY)
    req.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Roblox API error {e.code}: {e.read()[:300]!r}")


def query(metric, granularity, start, end):
    res = call("POST", f"{BASE}v1/universes/{UNIVERSE}/metrics",
               {"metric": metric, "granularity": granularity, "startTime": f"{start}T00:00:00Z", "endTime": f"{end}T00:00:00Z"})
    for _ in range(30):
        if not (isinstance(res, dict) and res.get("done") is False and res.get("path")):
            break
        res = call("GET", BASE + res["path"])
    out = {}
    for v in ((res or {}).get("response") or {}).get("values", []):
        for p in v.get("dataPoints", []):
            out[p["time"]] = p.get("value")
    return out


def main():
    today = dt.datetime.now(dt.timezone.utc).date()
    last = today - dt.timedelta(days=1)          # exclusive end: up to the day before yesterday
    end = last.isoformat()
    dau = {k[:10]: v for k, v in query("DailyActiveUsers", "OneDay", START, end).items()}
    play = {k[:10]: v for k, v in query("AveragePlayTimeMinutesPerDAU", "OneDay", START, end).items()}
    old_avg, old_peak = {}, {}
    if os.path.exists(OUT):
        with open(OUT, encoding="utf-8") as f:
            prev = json.load(f)
        old_avg = {p["d"]: p["n"] for p in prev.get("avg", [])}
        old_peak = {p["d"]: p["n"] for p in prev.get("peak", [])}

    # fresh numbers win; days the API no longer returns (or hasn't finished yet) stay as they were
    old_avg.update({d: round(dau[d] * play[d] / 1440) for d in dau if play.get(d)})
    avg = [{"d": d, "n": old_avg[d]} for d in sorted(old_avg) if d >= START]

    hourly = query("PeakConcurrentPlayers", "OneHour", (today - dt.timedelta(days=27)).isoformat(), end)
    new = {}
    for t, v in hourly.items():
        new[t[:10]] = max(new.get(t[:10], 0), v or 0)
    # the oldest day in Roblox's 28-day window can be cut short, so never lower a day's busiest hour
    for d, v in new.items():
        old_peak[d] = max(old_peak.get(d, 0), round(v))
    peak = [{"d": d, "n": old_peak[d]} for d in sorted(old_peak)]

    data = {"_note": "Color.io players online per day, from Roblox analytics. avg: average players online (total playtime / 24 h). "
                     "peak: busiest hour of the day (Roblox keeps 28 days of this; older days kept from earlier runs).",
            "avg": avg, "peak": peak}
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"avg: {avg[0]['d']} to {avg[-1]['d']} ({len(avg)} days), last {avg[-1]['n']} online on average")
    print(f"peak: {peak[0]['d']} to {peak[-1]['d']} ({len(peak)} days), best {max(p['n'] for p in peak)} online at once")


if __name__ == "__main__":
    main()
