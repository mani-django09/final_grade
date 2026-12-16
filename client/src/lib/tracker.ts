// First-party activity tracker feeding the /admin dashboard. No cookies, no
// third parties: a random visitor id in localStorage, a session id in
// sessionStorage, and batched beacons to /api/collect. Values typed into
// fields are never read: only which calculator field
// was used.
import type { ClientEvent, EventType } from "@shared/analytics";

const ENDPOINT = "/api/collect";
const SESSION_IDLE_MS = 30 * 60_000;
const HEARTBEAT_MS = 30_000;
const OPT_OUT_KEY = "fgc_notrack";

let started = false;
let vid = "";
let sid = "";
let currentPath = "";
let queue: Omit<ClientEvent, "vid" | "sid" | "ts">[] = [];
let flushTimer: number | undefined;

// per-page engagement
let activeMs = 0;
let activeSince = 0;
let maxScroll = 0;
let pvSeq = 0;
const fieldsTouched = new Set<string>();

const rid = () =>
  (crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g, "").slice(0, 20);

function store(kind: "local" | "session") {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function isTrackingDisabled() {
  if (typeof window === "undefined") return true;
  if (navigator.webdriver || /HeadlessChrome|Lighthouse|bot|crawl|spider/i.test(navigator.userAgent)) return true;
  if (location.pathname.startsWith("/admin")) return true;
  return store("local")?.getItem(OPT_OUT_KEY) === "1";
}

/** Called by the admin panel so the owner's own browsing is not counted. */
export function excludeThisBrowser(exclude = true) {
  const ls = store("local");
  if (exclude) ls?.setItem(OPT_OUT_KEY, "1");
  else ls?.removeItem(OPT_OUT_KEY);
}
export const isBrowserExcluded = () => store("local")?.getItem(OPT_OUT_KEY) === "1";

function send(final = false) {
  window.clearTimeout(flushTimer);
  flushTimer = undefined;
  if (!queue.length) return;
  const ts = Date.now();
  const body = JSON.stringify(queue.map(e => ({ ...e, vid, sid, ts })));
  queue = [];
  const blob = new Blob([body], { type: "text/plain" });
  if (navigator.sendBeacon?.(ENDPOINT, blob)) return;
  fetch(ENDPOINT, { method: "POST", body, keepalive: final, headers: { "Content-Type": "text/plain" } }).catch(
    () => {}
  );
}

function push(type: EventType, data: Partial<ClientEvent> = {}, immediate = false) {
  touchSession();
  queue.push({ type, path: currentPath || location.pathname, ...data });
  if (immediate || queue.length >= 20) send();
  else if (!flushTimer) flushTimer = window.setTimeout(send, 1500);
}

function touchSession() {
  const ss = store("session");
  const ls = store("local");
  const now = Date.now();
  const last = Number(ls?.getItem("fgc_last") || 0);
  const existing = ss?.getItem("fgc_sid");
  const isNew = !existing || now - last > SESSION_IDLE_MS;
  ls?.setItem("fgc_last", String(now));
  if (!isNew) {
    sid = existing!;
    return false;
  }
  sid = rid();
  ss?.setItem("fgc_sid", sid);
  return true;
}

function startSession(isNewVisitor: boolean) {
  queue.push({
    type: "session_start",
    path: location.pathname,
    ref: document.referrer || undefined,
    landing: location.href,
    newVisitor: isNewVisitor,
    screen: `${screen.width}x${screen.height}`,
    vp: `${innerWidth}x${innerHeight}`,
    lang: navigator.language,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

// ---- engagement clock: counts only while the tab is visible ----
function resumeClock() {
  if (!activeSince && document.visibilityState === "visible") activeSince = Date.now();
}
function pauseClock() {
  if (activeSince) activeMs += Date.now() - activeSince;
  activeSince = 0;
}
function scrollPct() {
  const doc = document.documentElement;
  const max = doc.scrollHeight - innerHeight;
  return max <= 0 ? 100 : Math.min(100, Math.round((scrollY / max) * 100));
}

function leavePage(final = false) {
  if (!currentPath) return;
  pauseClock();
  push("page_leave", { path: currentPath, activeMs, scroll: Math.max(maxScroll, scrollPct()), count: pvSeq });
  if (final) send(true);
  else resumeClock();
}

export function trackPageview(path: string) {
  if (!started || path === currentPath) return;
  if (path.startsWith("/admin")) return;
  leavePage();
  pvSeq++;
  currentPath = path;
  activeMs = 0;
  activeSince = 0;
  maxScroll = 0;
  fieldsTouched.clear();
  resumeClock();
  if (touchSession()) startSession(false);
  // wait a tick so useSeo can set the page title
  window.setTimeout(() => push("pageview", { path, title: document.title }), 50);
}

function labelOf(el: Element): string {
  const aria = el.getAttribute("aria-label");
  const text = aria || (el as HTMLElement).innerText || el.getAttribute("title") || el.getAttribute("name") || "";
  return text.replace(/\s+/g, " ").trim().slice(0, 80);
}

// "Assignment 3 grade percent" -> "Assignment # grade percent", so rows of a
// table roll up to one field.
const normalizeField = (s: string) => s.replace(/\d+/g, "#");

function onClick(e: MouseEvent) {
  const el = (e.target as Element | null)?.closest("a,button,[role=button],summary,[role=tab]");
  if (!el) return;
  const a = el.closest("a");
  if (a?.href) {
    const url = new URL(a.href, location.href);
    const outbound = url.origin !== location.origin;
    push("click", { label: labelOf(a) || url.pathname, href: outbound ? url.href : url.pathname, outbound }, outbound);
    return;
  }
  push("click", { label: labelOf(el) || el.tagName.toLowerCase() });
}

function recordField(el: HTMLInputElement | HTMLSelectElement) {
  if (el.closest("form[data-private], [data-no-track]")) return;
  const label = normalizeField(labelOf(el) || el.getAttribute("placeholder") || el.id || "field");
  fieldsTouched.add(label);
  // Only which field was used, never what was typed: the privacy policy
  // promises calculator inputs are not saved or sent anywhere.
  push("interact", { label, count: fieldsTouched.size });
}

const inputTimers = new Map<string, number>();
function onInput(e: Event) {
  // typing fires an input event per keystroke: record one interact per field
  // once the visitor pauses
  const el = e.target as HTMLInputElement;
  if (!(el instanceof HTMLInputElement) || !["number", "range"].includes(el.type)) return;
  const key = labelOf(el) || el.id;
  window.clearTimeout(inputTimers.get(key));
  inputTimers.set(key, window.setTimeout(() => recordField(el), 900));
}
function onChange(e: Event) {
  const el = e.target as Element;
  // number fields are handled by onInput; selects and toggles land here
  if (el instanceof HTMLSelectElement || (el instanceof HTMLInputElement && ["radio", "checkbox"].includes(el.type))) {
    recordField(el);
  }
}

export function startTracking() {
  if (started || isTrackingDisabled()) return;
  started = true;
  const ls = store("local");
  let isNewVisitor = false;
  vid = ls?.getItem("fgc_vid") || "";
  if (!vid) {
    vid = rid();
    isNewVisitor = true;
    ls?.setItem("fgc_vid", vid);
  }
  if (touchSession()) startSession(isNewVisitor);

  document.addEventListener("click", onClick, { capture: true, passive: true });
  document.addEventListener("change", onChange, { capture: true, passive: true });
  document.addEventListener("input", onInput, { capture: true, passive: true });
  document.addEventListener("copy", () => {
    const text = String(window.getSelection() ?? "").trim();
    push("copy", { label: text.slice(0, 60) || "copy" });
  });
  window.addEventListener(
    "scroll",
    () => {
      maxScroll = Math.max(maxScroll, scrollPct());
    },
    { passive: true }
  );
  window.addEventListener("error", e => {
    push("error", { label: `${e.message} @ ${(e.filename || "").split("/").pop()}:${e.lineno}` });
  });
  window.addEventListener("unhandledrejection", e => {
    push("error", { label: `Unhandled: ${String((e.reason as Error)?.message ?? e.reason)}` });
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      // Mobile browsers often discard hidden tabs without a pagehide, so
      // report engagement so far now. The server keeps only the latest
      // page_leave per page view (count = page view number).
      leavePage(true);
    } else resumeClock();
  });
  window.addEventListener("pagehide", () => leavePage(true));
  window.setInterval(() => {
    if (document.visibilityState === "visible") push("heartbeat");
  }, HEARTBEAT_MS);
}
