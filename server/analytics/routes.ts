// /api/collect (public, receives tracker beacons) and /api/admin/* (password
// protected dashboard API).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Express, type Request, type Response, type NextFunction } from "express";
import type { ClientEvent, EventType, StoredEvent } from "@shared/analytics";
import { classifySource, countryFrom, isBot, parseUserAgent } from "./classify";
import {
  DATA_DIR,
  TZ,
  exportDays,
  live,
  overview,
  record,
  sessionDetail,
  sessionsFor,
  shiftDay,
  todayKey,
} from "./store";

const TYPES = new Set<EventType>([
  "session_start",
  "pageview",
  "page_leave",
  "click",
  "interact",
  "copy",
  "error",
  "heartbeat",
]);
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const str = (v: unknown, n: number) => (typeof v === "string" && v ? v.slice(0, n) : undefined);
const num = (v: unknown, min: number, max: number) =>
  typeof v === "number" && Number.isFinite(v) ? Math.max(min, Math.min(max, Math.round(v))) : undefined;

function sanitize(raw: unknown, req: Request): StoredEvent | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const type = r.type as EventType;
  if (!TYPES.has(type) || typeof r.vid !== "string" || typeof r.sid !== "string") return null;
  if (!ID_RE.test(r.vid) || !ID_RE.test(r.sid)) return null;
  const path = str(r.path, 200);
  if (!path || !path.startsWith("/") || path.startsWith("/admin")) return null;

  const ev: StoredEvent = {
    type,
    vid: r.vid,
    sid: r.sid,
    path: path.split("?")[0],
    ts: num(r.ts, 0, 9e15) ?? Date.now(),
    t: Date.now(),
  };
  const title = str(r.title, 120);
  if (title && type === "pageview") ev.title = title;
  if (type === "page_leave") {
    ev.activeMs = num(r.activeMs, 0, 6 * 3600_000);
    ev.scroll = num(r.scroll, 0, 100);
    ev.count = num(r.count, 0, 10000);
  }
  if (type === "click" || type === "interact" || type === "copy" || type === "error") {
    ev.label = str(r.label, 160);
    ev.href = str(r.href, 300);
    if (r.outbound === true) ev.outbound = true;
    // typed values are never stored (see the privacy policy)
    ev.count = num(r.count, 0, 10000);
  }
  if (type === "session_start") {
    const ref = str(r.ref, 500);
    const landing = str(r.landing, 800);
    const ua = String(req.headers["user-agent"] || "");
    const tz = str(r.tz, 60);
    Object.assign(
      ev,
      { ref, landing, tz, newVisitor: r.newVisitor === true },
      { screen: str(r.screen, 20), vp: str(r.vp, 20), lang: str(r.lang, 20) },
      classifySource(ref, landing),
      parseUserAgent(ua),
      countryFrom(req.headers, tz)
    );
  }
  for (const k of Object.keys(ev) as (keyof StoredEvent)[]) if (ev[k] === undefined) delete ev[k];
  return ev;
}

// Tiny in-memory rate limiter keyed by IP.
function limiter(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of Array.from(hits)) if (v.reset < now) hits.delete(k);
  }, windowMs).unref();
  return (req: Request) => {
    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const now = Date.now();
    const h = hits.get(ip);
    if (!h || h.reset < now) {
      hits.set(ip, { n: 1, reset: now + windowMs });
      return true;
    }
    return ++h.n <= max;
  };
}

// ---------- admin auth ----------
const COOKIE = "fgc_admin";
const MAX_AGE_MS = 7 * 86400_000;
function envPassword(): string | null {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  return process.env.NODE_ENV === "development" ? "admin" : null;
}
const fingerprint = (v: string | null) => crypto.createHash("sha256").update(`fgc:${v}`).digest("hex").slice(0, 16);

// A password changed from the dashboard is stored (scrypt-hashed) next to the
// analytics data. It wins until ADMIN_PASSWORD itself is changed: whichever
// was changed last is the one that works.
const ADMIN_FILE = path.join(DATA_DIR, "admin.json");
interface StoredPassword {
  salt: string;
  hash: string;
  envFp: string;
}
function storedPassword(): StoredPassword | null {
  try {
    const s = JSON.parse(fs.readFileSync(ADMIN_FILE, "utf-8")) as StoredPassword;
    return s.envFp === fingerprint(envPassword()) ? s : null;
  } catch {
    return null;
  }
}
const scrypt = (pw: string, salt: string) => crypto.scryptSync(pw, salt, 32).toString("hex");
function isConfigured() {
  return !!(storedPassword() || envPassword());
}
function checkPassword(given: string) {
  const stored = storedPassword();
  const a = stored ? Buffer.from(scrypt(given, stored.salt), "hex") : crypto.createHash("sha256").update(given).digest();
  const b = stored ? Buffer.from(stored.hash, "hex") : crypto.createHash("sha256").update(envPassword() ?? crypto.randomUUID()).digest();
  return !!(stored || envPassword()) && crypto.timingSafeEqual(a, b);
}
function secret() {
  // Changing the password signs every existing session out.
  const basis = storedPassword()?.hash ?? envPassword();
  return crypto
    .createHash("sha256")
    .update(`${basis}::${process.env.JWT_SECRET || "fgc-analytics"}`)
    .digest();
}
function sign(exp: number) {
  const mac = crypto.createHmac("sha256", secret()).update(String(exp)).digest("base64url");
  return `${exp}.${mac}`;
}
function verify(token: string | undefined) {
  if (!token || !isConfigured()) return false;
  const [expStr, mac] = token.split(".");
  const exp = Number(expStr);
  if (!exp || exp < Date.now() || !mac) return false;
  const want = sign(exp).split(".")[1];
  return mac.length === want.length && crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want));
}
function readCookie(req: Request, name: string) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}
function isSecure(req: Request) {
  return req.protocol === "https" || String(req.headers["x-forwarded-proto"] || "").includes("https");
}
function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (verify(readCookie(req, COOKIE))) return next();
  res.status(401).json({ error: "unauthorized" });
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
function rangeFrom(req: Request) {
  const today = todayKey();
  let to = String(req.query.to || today);
  let from = String(req.query.from || shiftDay(today, -6));
  if (!DAY_RE.test(to)) to = today;
  if (!DAY_RE.test(from)) from = shiftDay(to, -6);
  if (from > to) [from, to] = [to, from];
  if (to > today) to = today;
  const maxFrom = shiftDay(to, -365);
  if (from < maxFrom) from = maxFrom;
  return { from, to };
}

export function registerAnalyticsRoutes(app: Express) {
  const collectLimit = limiter(240, 60_000);
  const loginLimit = limiter(8, 15 * 60_000);

  // sendBeacon posts text/plain to avoid a CORS preflight.
  app.post("/api/collect", express.text({ type: "*/*", limit: "32kb" }), (req, res) => {
    res.status(204).end();
    if (!collectLimit(req) || isBot(req.headers["user-agent"])) return;
    let body: unknown = req.body;
    if (typeof body === "string") {
      try {
        body = JSON.parse(body);
      } catch {
        return;
      }
    }
    const list = Array.isArray(body) ? body.slice(0, 50) : [body];
    for (const raw of list as ClientEvent[]) {
      const ev = sanitize(raw, req);
      if (ev) record(ev);
    }
  });

  app.post("/api/admin/login", (req, res) => {
    if (!isConfigured()) return res.status(503).json({ error: "Set ADMIN_PASSWORD in .env.deploy and run npm run deploy to enable the admin panel." });
    if (!loginLimit(req)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    if (!checkPassword(String(req.body?.password ?? ""))) return res.status(401).json({ error: "Wrong password." });
    const exp = Date.now() + MAX_AGE_MS;
    res.cookie(COOKIE, sign(exp), {
      httpOnly: true,
      sameSite: "strict",
      secure: isSecure(req),
      path: "/api/admin",
      maxAge: MAX_AGE_MS,
    });
    res.json({ ok: true });
  });

  app.post("/api/admin/password", requireAdmin, (req, res) => {
    if (!loginLimit(req)) return res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." });
    const current = String(req.body?.current ?? "");
    const next = String(req.body?.next ?? "");
    if (!checkPassword(current)) return res.status(400).json({ error: "Current password is wrong." });
    if (next.length < 6 || next.length > 200) return res.status(400).json({ error: "New password needs at least 6 characters." });
    const salt = crypto.randomBytes(16).toString("hex");
    const stored: StoredPassword = { salt, hash: scrypt(next, salt), envFp: fingerprint(envPassword()) };
    fs.writeFileSync(ADMIN_FILE, JSON.stringify(stored), { mode: 0o600 });
    // the secret changed, so re-issue this browser's session
    const exp = Date.now() + MAX_AGE_MS;
    res.cookie(COOKIE, sign(exp), {
      httpOnly: true,
      sameSite: "strict",
      secure: isSecure(req),
      path: "/api/admin",
      maxAge: MAX_AGE_MS,
    });
    res.json({ ok: true });
  });

  app.post("/api/admin/logout", (req, res) => {
    res.clearCookie(COOKIE, { path: "/api/admin" });
    res.json({ ok: true });
  });

  app.get("/api/admin/me", (req, res) => {
    res.set("Cache-Control", "no-store");
    res.json({ authed: verify(readCookie(req, COOKIE)), configured: isConfigured(), timezone: TZ, today: todayKey() });
  });

  const admin = express.Router();
  admin.use(requireAdmin, (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  admin.get("/overview", (req, res) => {
    const { from, to } = rangeFrom(req);
    res.json(overview(from, to));
  });
  admin.get("/live", (_req, res) => res.json(live()));
  admin.get("/sessions", (req, res) => {
    const day = DAY_RE.test(String(req.query.day)) ? String(req.query.day) : todayKey();
    res.json(
      sessionsFor(day, {
        source: req.query.source ? String(req.query.source) : undefined,
        q: req.query.q ? String(req.query.q).slice(0, 80) : undefined,
      })
    );
  });
  admin.get("/session/:sid", (req, res) => {
    const day = DAY_RE.test(String(req.query.day)) ? String(req.query.day) : todayKey();
    if (!ID_RE.test(req.params.sid)) return res.status(400).json({ error: "bad id" });
    const detail = sessionDetail(req.params.sid, day);
    if (!detail) return res.status(404).json({ error: "not found" });
    res.json(detail);
  });
  admin.get("/export", (req, res) => {
    const { from, to } = rangeFrom(req);
    res.setHeader("Content-Type", "application/x-ndjson");
    res.setHeader("Content-Disposition", `attachment; filename="activity-${from}_${to}.ndjson"`);
    for (const file of exportDays(from, to)) res.write(fs.readFileSync(file));
    res.end();
  });
  app.use("/api/admin", admin);
}
