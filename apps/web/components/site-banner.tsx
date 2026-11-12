"use client";
import { useEffect, useState } from "react";
import { API } from "@/lib/api";

/** Announcement / maintenance notice set by an admin. Renders nothing when empty or unreachable. */
export function SiteBanner() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    fetch(`${API}/v1/site-banner`).then((r) => (r.ok ? r.json() : null)).then((d) => typeof d?.message === "string" && setMsg(d.message)).catch(() => {});
  }, []);
  if (!msg) return null;
  return <div role="status" className="bg-amber-100 text-amber-950 dark:bg-amber-900/40 dark:text-amber-100 px-4 py-2 text-center text-sm">{msg}</div>;
}
