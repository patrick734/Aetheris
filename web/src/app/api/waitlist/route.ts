import { NextResponse } from "next/server";

/** Forwards a waitlist entry to WAITLIST_WEBHOOK_URL (for example a form or sheet service). Nothing is stored here. */
export async function POST(req: Request) {
  const hook = (process.env.WAITLIST_WEBHOOK_URL ?? "").trim();
  if (!hook) return NextResponse.json({ error: "Waitlist not configured" }, { status: 503 });
  let contact = "";
  try {
    contact = String(((await req.json()) as { contact?: unknown }).contact ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!/^(@?[A-Za-z0-9_]{2,15}|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(contact) || contact.length > 120) {
    return NextResponse.json({ error: "Enter an email or X handle" }, { status: 400 });
  }
  const r = await fetch(hook, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ contact, source: "aetheris-waitlist", at: new Date().toISOString() }),
  }).catch(() => null);
  return r && r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "Couldn't save" }, { status: 502 });
}
