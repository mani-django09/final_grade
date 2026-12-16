// Append-only event store: one NDJSON file per day (in ANALYTICS_TZ), plus a
// cached JSON roll-up per finished day so ranges of months stay cheap.
// Dependency-free on purpose: the VPS gets dist/ only, no new node_modules.
import fs from "node:fs";
import path from "node:path";
import type {
  CountRow,
  Kpis,
  LiveSnapshot,
  Overview,
  PageRow,
  SeriesPoint,
  SessionSummary,
  SourceKind,
  SourceRow,
  StoredEvent,
} from "@shared/analytics";
import { SOURCE_KINDS } from "@shared/analytics";

export const TZ = process.env.ANALYTICS_TZ || "Asia/Kolkata";
const AGG_VERSION = 2;
const LIVE_WINDOW_MS = 3 * 60_000;
const DAY_CACHE = 8;

export const DATA_DIR =
  process.env.ANALYTICS_DIR ||
  (process.env.NODE_ENV === "production"
    ? path.resolve(import.meta.dirname, "..", "data", "analytics")
    : path.resolve(process.cwd(), "data", "analytics"));

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------- time helpers ----------
const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function partsOf(t: number) {
  const p: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(t)) p[type] = value;
  return {
    day: `${p.year}-${p.month}-${p.day}`,
    hour: Number(p.hour) % 24,
    weekday: WEEKDAYS.indexOf(p.weekday),
  };
}
export const todayKey = () => partsOf(Date.now()).day;

export function shiftDay(day: string, delta: number) {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
export function dayRange(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 400; d = shiftDay(d, 1)) out.push(d);
  return out;
}

// ---------- raw events ----------
const fileOf = (day: string) => path.join(DATA_DIR, `events-${day}.ndjson`);
const aggFileOf = (day: string) => path.join(DATA_DIR, `agg-${day}.json`);

const dayEvents = new Map<string, StoredEvent[]>();
const pending = new Map<string, string[]>();
let flushTimer: NodeJS.Timeout | null = null;

function loadDay(day: string): StoredEvent[] {
  let events = dayEvents.get(day);
  if (events) {
    // refresh LRU position
    dayEvents.delete(day);
    dayEvents.set(day, events);
    return events;
  }
  events = [];
  const file = fileOf(day);
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, "utf-8").split("\n")) {
      if (!line) continue;
      try {
        events.push(JSON.parse(line));
      } catch {
        /* torn line from a crash: skip */
      }
    }
  }
  dayEvents.set(day, events);
  const keep = new Set([todayKey(), shiftDay(todayKey(), -1)]);
  for (const key of Array.from(dayEvents.keys())) {
    if (dayEvents.size <= DAY_CACHE) break;
    if (!keep.has(key)) dayEvents.delete(key);
  }
  return events;
}

export function flush() {
  for (const [day, lines] of Array.from(pending)) {
    if (lines.length) fs.appendFileSync(fileOf(day), lines.join("\n") + "\n");
  }
  pending.clear();
  flushTimer = null;
}
process.once("SIGTERM", () => {
  flush();
  process.exit(0);
});
process.once("SIGINT", () => {
  flush();
  process.exit(0);
});

export function record(ev: StoredEvent) {
  const day = partsOf(ev.t).day;
  loadDay(day).push(ev);
  if (!pending.has(day)) pending.set(day, []);
  pending.get(day)!.push(JSON.stringify(ev));
  if (ev.type === "session_start") sessionCtx.set(ev.sid, ev);
  if (!flushTimer) flushTimer = setTimeout(flush, 2000);
}

// Session context (source, device, country) for recent sessions, so later
// events of a session can be labelled without re-scanning files.
const sessionCtx = new Map<string, StoredEvent>();
function ctxFor(sid: string): StoredEvent | undefined {
  let ctx = sessionCtx.get(sid);
  if (ctx) return ctx;
  for (const day of [todayKey(), shiftDay(todayKey(), -1)]) {
    for (const e of loadDay(day)) if (e.type === "session_start") sessionCtx.set(e.sid, e);
  }
  ctx = sessionCtx.get(sid);
  return ctx;
}
setInterval(() => {
  // drop context for sessions idle > 2 days
  const cutoff = Date.now() - 2 * 86400_000;
  for (const [sid, e] of Array.from(sessionCtx)) if (e.t < cutoff) sessionCtx.delete(sid);
}, 3600_000).unref();

// ---------- per-day roll-up ----------
type Counts = Record<string, number>;
interface SrcAgg {
  sessions: number;
  visitors: string[];
  bounces: number;
  durSum: number;
  pv: number;
  calc: number;
}
interface PageAgg {
  views: number;
  visitors: string[];
  entries: number;
  exits: number;
  activeSum: number;
  activeN: number;
  scrollSum: number;
  scrollN: number;
  interactions: number;
}
const MAP_KEYS = [
  "sourceNames",
  "referrers",
  "campaigns",
  "landing",
  "exits",
  "countries",
  "devices",
  "browsers",
  "os",
  "screens",
  "languages",
  "clicks",
  "outbound",
  "fields",
  "errors",
] as const;
type MapKey = (typeof MAP_KEYS)[number];

interface DayAgg {
  v: number;
  day: string;
  weekday: number;
  eventCount: number;
  visitors: string[];
  newVisitors: number;
  sessions: number;
  pageviews: number;
  bounces: number;
  durSum: number;
  calc: number;
  multiCalc: number;
  hours: { sessions: number; pageviews: number; visitors: string[]; bySource: Counts }[];
  sources: Record<string, SrcAgg>;
  maps: Record<MapKey, Counts>;
  pages: Record<string, PageAgg>;
}

const inc = (m: Counts, k: string | undefined, n = 1) => {
  if (!k) return;
  m[k] = (m[k] || 0) + n;
};
const isCalcPath = (p: string) => p === "/" || p.endsWith("-calculator");

interface Sess {
  ctx?: StoredEvent;
  vid: string;
  sid: string;
  events: StoredEvent[];
}

function groupSessions(events: StoredEvent[]) {
  const map = new Map<string, Sess>();
  for (const e of events) {
    let s = map.get(e.sid);
    if (!s) map.set(e.sid, (s = { sid: e.sid, vid: e.vid, events: [] }));
    s.events.push(e);
    if (e.type === "session_start") s.ctx = e;
  }
  for (const s of Array.from(map.values())) s.events.sort((a, b) => a.t - b.t);
  return map;
}

function sessionStats(s: Sess) {
  const pvs = s.events.filter(e => e.type === "pageview");
  const start = s.events[0].t;
  const end = s.events[s.events.length - 1].t;
  const durSec = Math.min(4 * 3600, Math.max(0, (end - start) / 1000));
  const interactions = s.events.filter(e => e.type === "interact");
  const calcPaths = new Set(interactions.map(e => e.path));
  const clicks = s.events.filter(e => e.type === "click").length;
  const engaged = durSec >= 10 || pvs.length >= 2 || interactions.length > 0 || clicks > 0;
  return {
    pvs,
    start,
    end,
    durSec,
    interactions: interactions.length,
    calcPaths,
    bounce: !engaged,
    landing: pvs[0]?.path ?? s.ctx?.path ?? "/",
    exit: pvs[pvs.length - 1]?.path ?? s.ctx?.path ?? "/",
  };
}

function emptyAgg(day: string): DayAgg {
  return {
    v: AGG_VERSION,
    day,
    weekday: partsOf(new Date(day + "T12:00:00Z").getTime()).weekday,
    eventCount: 0,
    visitors: [],
    newVisitors: 0,
    sessions: 0,
    pageviews: 0,
    bounces: 0,
    durSum: 0,
    calc: 0,
    multiCalc: 0,
    hours: Array.from({ length: 24 }, () => ({ sessions: 0, pageviews: 0, visitors: [], bySource: {} })),
    sources: {},
    maps: Object.fromEntries(MAP_KEYS.map(k => [k, {}])) as Record<MapKey, Counts>,
    pages: {},
  };
}

function buildAgg(day: string, events: StoredEvent[]): DayAgg {
  const agg = emptyAgg(day);
  agg.eventCount = events.length;
  const visitors = new Set<string>();
  const hourVisitors = Array.from({ length: 24 }, () => new Set<string>());
  const srcVisitors = new Map<string, Set<string>>();
  const pageVisitors = new Map<string, Set<string>>();
  const page = (p: string) =>
    (agg.pages[p] ||= {
      views: 0,
      visitors: [],
      entries: 0,
      exits: 0,
      activeSum: 0,
      activeN: 0,
      scrollSum: 0,
      scrollN: 0,
      interactions: 0,
    });

  // page_leave is re-sent each time the tab is hidden: keep the last one per page view
  const lastLeave = new Map<string, StoredEvent>();
  for (const e of events) if (e.type === "page_leave") lastLeave.set(`${e.sid}|${e.count ?? e.t}|${e.path}`, e);
  const keptLeaves = new Set(lastLeave.values());

  for (const e of events) {
    const { hour } = partsOf(e.t);
    if (e.type === "pageview") {
      agg.pageviews++;
      agg.hours[hour].pageviews++;
      hourVisitors[hour].add(e.vid);
      visitors.add(e.vid);
      page(e.path).views++;
      if (!pageVisitors.has(e.path)) pageVisitors.set(e.path, new Set());
      pageVisitors.get(e.path)!.add(e.vid);
    } else if (e.type === "page_leave") {
      if (!keptLeaves.has(e)) continue;
      const p = page(e.path);
      if (typeof e.activeMs === "number") {
        p.activeSum += Math.min(e.activeMs, 3600_000) / 1000;
        p.activeN++;
      }
      if (typeof e.scroll === "number") {
        p.scrollSum += e.scroll;
        p.scrollN++;
      }
    } else if (e.type === "interact") {
      page(e.path).interactions++;
      inc(agg.maps.fields, `${e.path}|${e.label || "field"}`);
    } else if (e.type === "click") {
      if (e.outbound && e.href) {
        try {
          inc(agg.maps.outbound, new URL(e.href).hostname.replace(/^www\./, ""));
        } catch {
          inc(agg.maps.outbound, e.href.slice(0, 80));
        }
      } else inc(agg.maps.clicks, `${e.label || e.href || "?"}`.slice(0, 80));
    } else if (e.type === "error") {
      inc(agg.maps.errors, (e.label || "error").slice(0, 140));
    }
  }

  for (const s of Array.from(groupSessions(events).values())) {
    if (!s.ctx) continue; // continued from the previous day: counted there
    const ctx = s.ctx;
    const st = sessionStats(s);
    const src = ctx.source || "Direct";
    const { hour } = partsOf(ctx.t);
    agg.sessions++;
    visitors.add(s.vid);
    if (ctx.newVisitor) agg.newVisitors++;
    if (st.bounce) agg.bounces++;
    agg.durSum += st.durSec;
    if (st.calcPaths.size) agg.calc++;
    if (st.calcPaths.size >= 2) agg.multiCalc++;
    agg.hours[hour].sessions++;
    hourVisitors[hour].add(s.vid);
    inc(agg.hours[hour].bySource, src);

    const sa = (agg.sources[src] ||= { sessions: 0, visitors: [], bounces: 0, durSum: 0, pv: 0, calc: 0 });
    sa.sessions++;
    sa.bounces += st.bounce ? 1 : 0;
    sa.durSum += st.durSec;
    sa.pv += st.pvs.length;
    sa.calc += st.calcPaths.size ? 1 : 0;
    if (!srcVisitors.has(src)) srcVisitors.set(src, new Set());
    srcVisitors.get(src)!.add(s.vid);

    inc(agg.maps.sourceNames, `${src}|${ctx.sourceName || src}`);
    inc(agg.maps.referrers, ctx.refHost);
    inc(agg.maps.campaigns, ctx.utmCampaign);
    inc(agg.maps.landing, st.landing);
    inc(agg.maps.exits, st.exit);
    inc(agg.maps.countries, ctx.country || "??");
    inc(agg.maps.devices, ctx.device);
    inc(agg.maps.browsers, ctx.browser);
    inc(agg.maps.os, ctx.os);
    inc(agg.maps.screens, ctx.screen);
    inc(agg.maps.languages, ctx.lang?.split("-")[0]);
    if (st.pvs.length) {
      page(st.landing).entries++;
      page(st.exit).exits++;
    }
  }

  agg.visitors = Array.from(visitors);
  agg.hours.forEach((h, i) => (h.visitors = Array.from(hourVisitors[i])));
  for (const [src, set] of Array.from(srcVisitors)) agg.sources[src].visitors = Array.from(set);
  for (const [p, set] of Array.from(pageVisitors)) page(p).visitors = Array.from(set);
  return agg;
}

const aggCache = new Map<string, DayAgg>();
function getAgg(day: string): DayAgg {
  const today = todayKey();
  if (day > today) return emptyAgg(day);
  const cached = aggCache.get(day);
  if (day === today || day === shiftDay(today, -1)) {
    // still changing (yesterday too, for a few minutes after midnight)
    const events = loadDay(day);
    if (cached && cached.eventCount === events.length) return cached;
    const agg = buildAgg(day, events);
    aggCache.set(day, agg);
    return agg;
  }
  if (cached) return cached;
  const file = aggFileOf(day);
  if (fs.existsSync(file)) {
    try {
      const agg = JSON.parse(fs.readFileSync(file, "utf-8")) as DayAgg;
      if (agg.v === AGG_VERSION) {
        aggCache.set(day, agg);
        return agg;
      }
    } catch {
      /* rebuild */
    }
  }
  if (!fs.existsSync(fileOf(day))) {
    const empty = emptyAgg(day);
    aggCache.set(day, empty);
    return empty;
  }
  const events = loadDay(day);
  const agg = buildAgg(day, events);
  fs.writeFileSync(file, JSON.stringify(agg));
  aggCache.set(day, agg);
  if (aggCache.size > 500) aggCache.delete(aggCache.keys().next().value!);
  return agg;
}

// page_leave is re-sent every time the tab is hidden; for display keep only
// the last snapshot of each page view.
function dedupeLeaves(events: StoredEvent[]) {
  const last = new Map<string, StoredEvent>();
  for (const e of events) if (e.type === "page_leave") last.set(`${e.sid}|${e.count ?? e.t}|${e.path}`, e);
  const keep = new Set(last.values());
  return events.filter(e => e.type !== "page_leave" || keep.has(e));
}

// ---------- queries ----------
const top = (m: Counts, n = 12): CountRow[] =>
  Object.entries(m)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([key, count]) => ({ key, count }));

function mergeCounts(target: Counts, src: Counts) {
  for (const k in src) target[k] = (target[k] || 0) + src[k];
}

function kpisOf(aggs: DayAgg[]): Kpis {
  const v = new Set<string>();
  let sessions = 0,
    pv = 0,
    bounces = 0,
    dur = 0,
    calc = 0,
    nv = 0;
  for (const a of aggs) {
    a.visitors.forEach(x => v.add(x));
    sessions += a.sessions;
    pv += a.pageviews;
    bounces += a.bounces;
    dur += a.durSum;
    calc += a.calc;
    nv += a.newVisitors;
  }
  return {
    visitors: v.size,
    sessions,
    pageviews: pv,
    bounceRate: sessions ? bounces / sessions : 0,
    avgDurationSec: sessions ? dur / sessions : 0,
    pagesPerSession: sessions ? pv / sessions : 0,
    calcRate: sessions ? calc / sessions : 0,
    newVisitorRate: sessions ? nv / sessions : 0,
  };
}

export function overview(from: string, to: string): Overview {
  const days = dayRange(from, to);
  const aggs = days.map(getAgg);
  const prevDays = dayRange(shiftDay(from, -days.length), shiftDay(from, -1));
  const prevAggs = prevDays.map(getAgg);
  const granularity = days.length === 1 ? "hour" : "day";

  const series: SeriesPoint[] =
    granularity === "hour"
      ? aggs[0].hours.map((h, i) => ({
          bucket: `${days[0]} ${String(i).padStart(2, "0")}`,
          sessions: h.sessions,
          pageviews: h.pageviews,
          visitors: h.visitors.length,
          bySource: h.bySource as SeriesPoint["bySource"],
        }))
      : aggs.map(a => {
          const bySource: Counts = {};
          for (const s in a.sources) bySource[s] = a.sources[s].sessions;
          return {
            bucket: a.day,
            sessions: a.sessions,
            pageviews: a.pageviews,
            visitors: a.visitors.length,
            bySource: bySource as SeriesPoint["bySource"],
          };
        });

  const maps = Object.fromEntries(MAP_KEYS.map(k => [k, {} as Counts])) as Record<MapKey, Counts>;
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  const srcTotals = new Map<string, { s: SrcAgg; v: Set<string> }>();
  const pages = new Map<string, PageAgg & { vset: Set<string> }>();
  let calcSessions = 0,
    multiCalc = 0,
    sessions = 0,
    engaged = 0;

  for (const a of aggs) {
    for (const k of MAP_KEYS) mergeCounts(maps[k], a.maps[k]);
    a.hours.forEach((h, i) => (heat[a.weekday][i] += h.sessions));
    for (const src in a.sources) {
      const x = a.sources[src];
      let t = srcTotals.get(src);
      if (!t) srcTotals.set(src, (t = { s: { sessions: 0, visitors: [], bounces: 0, durSum: 0, pv: 0, calc: 0 }, v: new Set() }));
      t.s.sessions += x.sessions;
      t.s.bounces += x.bounces;
      t.s.durSum += x.durSum;
      t.s.pv += x.pv;
      t.s.calc += x.calc;
      x.visitors.forEach(v => t!.v.add(v));
    }
    for (const p in a.pages) {
      const x = a.pages[p];
      let t = pages.get(p);
      if (!t)
        pages.set(
          p,
          (t = { views: 0, visitors: [], entries: 0, exits: 0, activeSum: 0, activeN: 0, scrollSum: 0, scrollN: 0, interactions: 0, vset: new Set() })
        );
      t.views += x.views;
      t.entries += x.entries;
      t.exits += x.exits;
      t.activeSum += x.activeSum;
      t.activeN += x.activeN;
      t.scrollSum += x.scrollSum;
      t.scrollN += x.scrollN;
      t.interactions += x.interactions;
      x.visitors.forEach(v => t!.vset.add(v));
    }
    sessions += a.sessions;
    engaged += a.sessions - a.bounces;
    calcSessions += a.calc;
    multiCalc += a.multiCalc;
  }

  const sources: SourceRow[] = SOURCE_KINDS.filter(k => srcTotals.has(k)).map(k => {
    const { s, v } = srcTotals.get(k)!;
    return {
      source: k,
      sessions: s.sessions,
      visitors: v.size,
      bounceRate: s.sessions ? s.bounces / s.sessions : 0,
      avgDurationSec: s.sessions ? s.durSum / s.sessions : 0,
      pagesPerSession: s.sessions ? s.pv / s.sessions : 0,
      calcRate: s.sessions ? s.calc / s.sessions : 0,
    };
  });
  sources.sort((a, b) => b.sessions - a.sessions);

  const pageRows: PageRow[] = Array.from(pages)
    .map(([p, x]) => ({
      path: p,
      views: x.views,
      visitors: x.vset.size,
      entries: x.entries,
      exits: x.exits,
      avgActiveSec: x.activeN ? x.activeSum / x.activeN : 0,
      avgScroll: x.scrollN ? x.scrollSum / x.scrollN : 0,
      interactions: x.interactions,
    }))
    .filter(r => r.views > 0)
    .sort((a, b) => b.views - a.views)
    .slice(0, 40);

  return {
    from,
    to,
    granularity,
    kpis: kpisOf(aggs),
    prev: kpisOf(prevAggs),
    series,
    sources,
    sourceNames: top(maps.sourceNames, 20).map(r => {
      const [source, name] = r.key.split("|");
      return { key: name, count: r.count, source: source as SourceKind };
    }),
    referrers: top(maps.referrers, 15),
    campaigns: top(maps.campaigns, 10),
    pages: pageRows,
    landing: top(maps.landing, 10),
    exits: top(maps.exits, 10),
    countries: top(maps.countries, 30),
    devices: top(maps.devices),
    browsers: top(maps.browsers, 8),
    os: top(maps.os, 8),
    screens: top(maps.screens, 8),
    languages: top(maps.languages, 8),
    heat,
    clicks: top(maps.clicks, 15),
    outbound: top(maps.outbound, 10),
    fields: top(maps.fields, 15).map(r => {
      const i = r.key.indexOf("|");
      return { key: r.key.slice(i + 1), path: r.key.slice(0, i), count: r.count };
    }),
    errors: top(maps.errors, 10),
    funnel: [
      { label: "Sessions", count: sessions },
      { label: "Engaged", count: engaged },
      { label: "Used a calculator", count: calcSessions },
      { label: "Used 2+ calculators", count: multiCalc },
    ],
    timezone: TZ,
  };
}

function summarize(s: Sess, now: number): SessionSummary {
  const st = sessionStats(s);
  const ctx = s.ctx ?? ctxFor(s.sid);
  return {
    sid: s.sid,
    vid: s.vid,
    start: st.start,
    end: st.end,
    durationSec: st.durSec,
    pageviews: st.pvs.length,
    events: s.events.filter(e => e.type !== "heartbeat").length,
    interactions: st.interactions,
    landing: st.landing,
    exit: st.exit,
    source: ctx?.source || "Direct",
    sourceName: ctx?.sourceName || "Direct",
    refHost: ctx?.refHost,
    utmCampaign: ctx?.utmCampaign,
    device: ctx?.device,
    browser: ctx?.browser,
    os: ctx?.os,
    country: ctx?.country,
    newVisitor: ctx?.newVisitor,
    live: now - st.end < LIVE_WINDOW_MS,
  };
}

export function sessionsFor(day: string, opts: { source?: string; q?: string; limit?: number }) {
  const now = Date.now();
  let list = Array.from(groupSessions(loadDay(day)).values()).map(s => summarize(s, now));
  if (opts.source) list = list.filter(s => s.source === opts.source);
  if (opts.q) {
    const q = opts.q.toLowerCase();
    list = list.filter(s =>
      [s.landing, s.exit, s.sourceName, s.refHost, s.country, s.browser, s.os, s.device, s.utmCampaign, s.vid, s.sid]
        .filter(Boolean)
        .some(v => v!.toLowerCase().includes(q))
    );
  }
  list.sort((a, b) => b.start - a.start);
  return { day, total: list.length, sessions: list.slice(0, opts.limit ?? 300) };
}

interface SessionDetail {
  summary: SessionSummary;
  context: StoredEvent | null;
  events: StoredEvent[];
  visitorSessionsToday: number;
}

export function sessionDetail(sid: string, day: string): SessionDetail | null {
  const events = [...loadDay(day), ...(day < todayKey() ? loadDay(shiftDay(day, 1)) : [])].filter(
    e => e.sid === sid
  );
  if (!events.length) {
    // a live session opened without a day may have started before midnight
    return day === todayKey() ? sessionDetailPrev(sid) : null;
  }
  const s = groupSessions(events).get(sid)!;
  const summary = summarize(s, Date.now());
  const visitorSessions = Array.from(groupSessions(loadDay(day).filter(e => e.vid === s.vid)).keys()).length;
  return { summary, context: s.ctx ?? ctxFor(sid) ?? null, events: dedupeLeaves(s.events), visitorSessionsToday: visitorSessions };
}

function sessionDetailPrev(sid: string): SessionDetail | null {
  const prev = shiftDay(todayKey(), -1);
  return loadDay(prev).some(e => e.sid === sid) ? sessionDetail(sid, prev) : null;
}

export function live(): LiveSnapshot {
  const now = Date.now();
  const today = todayKey();
  const recent = [...loadDay(shiftDay(today, -1)), ...loadDay(today)].filter(e => e.t > now - 30 * 60_000);
  const sessions = groupSessions(recent);
  const active: SessionSummary[] = [];
  for (const s of Array.from(sessions.values())) {
    if (now - s.events[s.events.length - 1].t < LIVE_WINDOW_MS) active.push(summarize(s, now));
  }
  active.sort((a, b) => b.end - a.end);
  const pages: Counts = {};
  const sources: Counts = {};
  for (const s of active) {
    const last = [...sessions.get(s.sid)!.events].reverse().find(e => e.type === "pageview" || e.type === "heartbeat");
    inc(pages, last?.path ?? s.exit);
    inc(sources, s.source);
  }
  const perMinute = Array(30).fill(0);
  for (const e of recent) {
    if (e.type !== "pageview") continue;
    const ago = Math.floor((now - e.t) / 60_000);
    if (ago < 30) perMinute[29 - ago]++;
  }
  const feed = dedupeLeaves(recent)
    .filter(e => e.type !== "heartbeat")
    .sort((a, b) => b.t - a.t)
    .slice(0, 80)
    .map(e => {
      const ctx = ctxFor(e.sid);
      return { ...e, source: ctx?.source, country: ctx?.country, device: ctx?.device };
    });
  const todayAgg = getAgg(today);
  return {
    now,
    activeVisitors: new Set(active.map(s => s.vid)).size,
    activeSessions: active.slice(0, 50),
    pages: top(pages, 10),
    sources: top(sources, 8),
    feed,
    perMinute,
    todayVisitors: todayAgg.visitors.length,
    todayPageviews: todayAgg.pageviews,
  };
}

export function exportDays(from: string, to: string): string[] {
  flush();
  return dayRange(from, to)
    .map(fileOf)
    .filter(f => fs.existsSync(f));
}
