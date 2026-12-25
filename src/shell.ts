import { useEffect, useRef } from "react";

// Inside the iSmart mobile app the on-call screens run in a WebView. The app adds
// `?app=android|ios&lang=..` to the first URL and a `OncallApp` JavaScript channel:
// the page tells it when someone signs in / out (so the app opens straight into on-call
// mode next launch) and answers the Android back button. In a browser none of this runs.

declare global {
  interface Window {
    OncallApp?: { postMessage: (message: string) => void };
  }
}

const KEY = "oncall_app_shell";
const CAPS_KEY = "oncall_app_caps";
let shell: string | null = null;
// What this app version can do for the page beyond the basics, from `&caps=pdf,..` (2026-12-25:
// "pdf" = save / share a PDF the page made). Older apps send none, so the page knows to say "update".
let caps: string[] = [];
try {
  const q = new URLSearchParams(location.search);
  const p = q.get("app");
  if (p) sessionStorage.setItem(KEY, p);
  shell = p ?? sessionStorage.getItem(KEY);
  const c = q.get("caps");
  if (p) sessionStorage.setItem(CAPS_KEY, c ?? "");
  caps = (p ? c ?? "" : sessionStorage.getItem(CAPS_KEY) ?? "").split(",").filter(Boolean);
} catch {
  /* storage blocked: the channel check below still works */
}

export function inApp(): boolean {
  return !!shell || typeof window.OncallApp !== "undefined";
}

export type AppMessage = "signed_in" | "signed_out" | "exit";

export function notifyApp(type: AppMessage): void {
  try {
    window.OncallApp?.postMessage(JSON.stringify({ type }));
  } catch {
    /* not in the app */
  }
}

/** The app around the page can do `cap` (older app versions can't, and say nothing). */
export function appCan(cap: "pdf"): boolean {
  return caps.includes(cap) && typeof window.OncallApp !== "undefined";
}

/**
 * Hands a PDF the page made to the app: "download" saves it (Android: Downloads, iPhone: the
 * share sheet's Save to Files), "share" opens the share sheet. The app shows its own
 * confirmation; this resolves when it answers (or after 30 s), so the button can stop spinning.
 */
export function savePdfInApp(name: string, base64: string, mode: "download" | "share"): Promise<"saved" | "shared" | "dismissed" | "failed"> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  return new Promise((resolve) => {
    let done = false;
    const finish = (outcome: "saved" | "shared" | "dismissed" | "failed") => {
      if (done) return;
      done = true;
      window.removeEventListener("oncall-app-pdf", onReply);
      clearTimeout(timer);
      resolve(outcome);
    };
    const onReply = (e: Event) => {
      const d = (e as CustomEvent<{ id?: string; outcome?: string }>).detail;
      if (d?.id !== id) return;
      finish(d.outcome === "shared" || d.outcome === "dismissed" || d.outcome === "failed" ? d.outcome : "saved");
    };
    const timer = setTimeout(() => finish("saved"), 30_000);
    window.addEventListener("oncall-app-pdf", onReply);
    try {
      window.OncallApp?.postMessage(JSON.stringify({ type: "save_pdf", id, mode, name, data: base64 }));
    } catch {
      finish("failed");
    }
  });
}

// Back button: the newest open thing (sheet, camera, flow, tab) closes first; with nothing
// open the app is told to leave the screen.
const stack: Array<{ current: () => void }> = [];

if (typeof window !== "undefined") {
  window.addEventListener("oncall-app-back", () => {
    const top = stack[stack.length - 1];
    if (top) top.current();
    else notifyApp("exit");
  });
}

/** While `active`, the app's back button calls `handler` (latest version) instead of leaving. */
export function useBack(handler: () => void, active = true): void {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    if (!active) return;
    const entry = { current: () => ref.current() };
    stack.push(entry);
    return () => {
      const i = stack.lastIndexOf(entry);
      if (i >= 0) stack.splice(i, 1);
    };
  }, [active]);
}
