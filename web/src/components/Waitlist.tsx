"use client";

import { useState } from "react";
import { X_URL } from "@/lib/config";

/** Posts to /api/waitlist, which forwards to the webhook set in WAITLIST_WEBHOOK_URL. Without one, it points to X. */
export function Waitlist() {
  const [contact, setContact] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "off" | "error">("idle");

  const send = async () => {
    setState("sending");
    try {
      const r = await fetch("/api/waitlist", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ contact }) });
      setState(r.status === 503 ? "off" : r.ok ? "done" : "error");
    } catch {
      setState("error");
    }
  };

  if (state === "done") return <p className="text-up">You&apos;re on the list.</p>;
  if (state === "off")
    return (
      <p className="text-soft">
        The waitlist isn&apos;t open yet. Follow{" "}
        <a href={X_URL} target="_blank" rel="noreferrer" className="text-accent hover:underline">
          @AetherisOnInk
        </a>{" "}
        for the opening.
      </p>
    );
  const ok = /^(@?[A-Za-z0-9_]{2,15}|[^\s@]+@[^\s@]+\.[^\s@]+)$/.test(contact.trim());
  return (
    <form
      className="mx-auto flex max-w-lg flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) send();
      }}
    >
      <label className="field flex-1 px-4 py-3">
        <span className="sr-only">Email or X handle</span>
        <input className="w-full bg-transparent outline-none placeholder:text-mute" placeholder="Email or @handle" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} />
      </label>
      <button className="btn btn-accent" disabled={!ok || state === "sending"}>
        {state === "sending" ? "Joining…" : "Join"}
      </button>
      {state === "error" && <p className="text-sm text-down sm:hidden">Something went wrong. Try again.</p>}
    </form>
  );
}
