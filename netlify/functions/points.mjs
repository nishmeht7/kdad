import { getStore } from "@netlify/blobs";

const TEAMS = ["AD", "KD"];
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
      const amount = Math.round(Number(b.amount));
      if (!name) return json({ error: "Add your name" }, 400);
      if (!TEAMS.includes(team)) return json({ error: "Pick a team" }, 400);
      if (!item) return json({ error: "Pick what it's for" }, 400);
      if (!Number.isFinite(amount) || amount === 0 || Math.abs(amount) > 20000)
        return json({ error: "Amount must be between -20000 and 20000" }, 400);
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
