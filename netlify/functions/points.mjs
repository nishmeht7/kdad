import { getStore } from "@netlify/blobs";

const TEAMS = ["AD", "KD"];
const ITEMS = {
  "Slap the groom": 50,
  "You get iced": 50,
  "Chug a beer": 100,
  "Take a shot with the villa chef (Oum)": 100,
  "Make Sid mad": 200,
  "Throw up": 200,
  "Get thrown out of a club": 200,
  "Get a chick to buy you a drink": 200,
  "Trade an item of clothing with a stranger and wear it all night": 300,
  "Get a LB to buy you a drink": 400,
  "Makeout with a chick": 400,
  "Win a kickboxing 1v1": 500,
  "Beat an opponent at Edward Fortyhands": 1000,
  "Win a call-out vs an opponent, small stakes": 100,
  "Win a call-out vs an opponent, medium stakes": 250,
  "Win a call-out vs an opponent, big stakes": 500,
  "Win a padel game": 150,
  "Win a Beerlympics challenge": 500,
  "Smoke a full doob, then 3 straight tequila shots within 30 mins": 1000,
  "Get slapped by a stranger": 1000,
  "Go home with a chick": 1000,
  "Win the final fight": 5000,
  "Makeout with LB": 5000,
  "Go home with a LB": 10000,
  "Say \"100%\"": -50,
  "Mention your fiancée or girlfriend before noon": -50,
  "Ask \"what's the plan?\"": -50,
  "Complain about the heat": -50,
  "Say \"I'm never drinking again\"": -100,
  "Skip breakfast": -100,
  "Lie about seeing an ice and don't drink": -200,
  "Caught checking work email, phone call or Slack": -200,
  "Last one in the van": -200,
  "Fall asleep at a venue": -300,
  "Lose your phone, wallet or passport for more than 30 mins, even if found": -300,
  "Leave a man behind": -500
};
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function readAll(store) {
  const { blobs } = await store.list({ prefix: "e/" });
  const out = [];
  for (let i = 0; i < blobs.length; i += 25) {
    const part = await Promise.all(
      blobs.slice(i, i + 25).map((b) => store.get(b.key, { type: "json" }).catch(() => null))
    );
    for (const e of part) if (e && !e.removed) out.push(e);
  }
  out.sort((a, b) => b.ts - a.ts);
  return out;
}

export default async (req) => {
  const store = getStore({ name: "points", consistency: "strong" });
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      if (url.searchParams.get("selftest")) {
        const key = "selftest/" + Date.now();
        await store.setJSON(key, { ok: true });
        const back = await store.get(key, { type: "json" });
        await store.delete(key);
        return json({ selftest: back && back.ok === true ? "write-read-delete ok" : "failed" });
      }
      return json({ entries: await readAll(store) });
    }
    if (req.method === "POST") {
      const b = await req.json().catch(() => null);
      if (!b) return json({ error: "Bad request" }, 400);
      const name = clean(b.name, 40);
      const team = clean(b.team, 4).toUpperCase();
      const item = clean(b.item, 120);
      const note = clean(b.note, 200);
      const amount = Object.prototype.hasOwnProperty.call(ITEMS, item) ? ITEMS[item] : null;
      if (!name) return json({ error: "Add your name" }, 400);
      if (!TEAMS.includes(team)) return json({ error: "Pick a team" }, 400);
      if (amount === null) return json({ error: "Pick an item from the list" }, 400);
      const ts = Date.now();
      const id = ts.toString(36) + Math.random().toString(36).slice(2, 8);
      const entry = { id, ts, name, team, item, amount, note };
      await store.setJSON("e/" + id, entry);
      return json({ entry }, 201);
    }
    if (req.method === "DELETE") {
      const id = clean(url.searchParams.get("id"), 40);
      if (!/^[a-z0-9]+$/.test(id)) return json({ error: "Bad id" }, 400);
      const e = await store.get("e/" + id, { type: "json" });
      if (!e) return json({ error: "Not found" }, 404);
      e.removed = Date.now();
      await store.setJSON("e/" + id, e);
      return json({ ok: true });
    }
    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    return json({ error: "Server error", detail: String(err && err.message || err) }, 500);
  }
};

export const config = { path: "/api/points" };
