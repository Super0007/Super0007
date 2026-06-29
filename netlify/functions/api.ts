import type { Config } from "@netlify/functions";
import { eq } from "drizzle-orm";
import { db } from "../../db/index.js";
import { platformSettings, signals } from "../../db/schema.js";

const json = (body: unknown, init?: ResponseInit) => Response.json(body, init);

export default async (req: Request) => {
  const url = new URL(req.url);

  if (url.pathname.endsWith("/settings")) {
    if (req.method === "GET") {
      const rows = await db.select().from(platformSettings);
      return json(Object.fromEntries(rows.map((row) => [row.key, row.value])));
    }
    if (req.method === "POST") {
      const payload = await req.json();
      const entries = Object.entries(payload).filter(([, value]) => typeof value === "string");
      for (const [key, value] of entries) {
        await db.insert(platformSettings).values({ key, value: value as string }).onConflictDoUpdate({
          target: platformSettings.key,
          set: { value: value as string, updatedAt: new Date() },
        });
      }
      return json({ ok: true });
    }
  }

  if (url.pathname.endsWith("/signals")) {
    if (req.method === "GET") {
      const signalDate = url.searchParams.get("date");
      const session = url.searchParams.get("session");
      if (!signalDate || !session) return json({ error: "Missing date or session" }, { status: 400 });
      const rows = await db.select().from(signals).where(eq(signals.signalDate, signalDate));
      return json(rows.find((row) => row.session === session && row.active) ?? null);
    }
    if (req.method === "POST") {
      const payload = await req.json();
      const [row] = await db.insert(signals).values({
        code: payload.code,
        signalDate: payload.signalDate,
        session: payload.session,
        direction: payload.direction,
      }).returning();
      return json(row, { status: 201 });
    }
  }

  return json({ error: "Not found" }, { status: 404 });
};

export const config: Config = {
  path: "/api/*",
};
