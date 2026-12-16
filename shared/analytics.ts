// Types shared by the visitor tracker (client/src/lib/tracker.ts), the
// collector and the admin dashboard (server/analytics, client/src/pages/admin).

export type EventType =
  | "session_start" // first hit of a session, carries all the context below
  | "pageview"
  | "page_leave" // engaged time + scroll depth for the page just left
  | "click"
  | "interact" // a calculator field changed
  | "copy"
  | "error"
  | "heartbeat"; // keeps a visitor "live" while the tab is open

/** What the browser sends. The server adds t, day, source, device, ... */
export interface ClientEvent {
  type: EventType;
  vid: string; // visitor id (localStorage, long-lived)
  sid: string; // session id (30 min idle timeout)
  path: string;
  ts: number; // client clock, ms
  title?: string;
  // session_start
  ref?: string;
  landing?: string; // full landing URL incl. query (utm, gclid, ...)
  newVisitor?: boolean;
  screen?: string; // "390x844"
  vp?: string; // viewport
  lang?: string;
  tz?: string;
  // page_leave
  activeMs?: number;
  scroll?: number; // 0..100
  // click / interact / copy / error
  label?: string;
  href?: string;
  outbound?: boolean;
  value?: string;
  count?: number;
}

export type SourceKind =
  | "Direct"
  | "Organic Search"
  | "AI Assistant"
  | "Social"
  | "Paid"
  | "Email"
  | "Referral";

export const SOURCE_KINDS: SourceKind[] = [
  "Organic Search",
  "Direct",
  "AI Assistant",
  "Social",
  "Referral",
  "Email",
  "Paid",
];

/** A stored event, one NDJSON line. Session context is denormalised onto session_start only. */
export interface StoredEvent extends ClientEvent {
  t: number; // server time, ms
  // session_start only:
  source?: SourceKind;
  sourceName?: string; // "Google", "chatgpt.com", ...
  refHost?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmTerm?: string;
  utmContent?: string;
  device?: "Desktop" | "Mobile" | "Tablet";
  browser?: string;
  os?: string;
  country?: string; // ISO-2
  countrySource?: "edge" | "timezone";
}

export interface CountRow {
  key: string;
  count: number;
}

export interface PageRow {
  path: string;
  views: number;
  visitors: number;
  entries: number;
  exits: number;
  avgActiveSec: number;
  avgScroll: number;
  interactions: number;
}

export interface SourceRow {
  source: SourceKind;
  sessions: number;
  visitors: number;
  bounceRate: number;
  avgDurationSec: number;
  pagesPerSession: number;
  calcRate: number; // share of sessions that used a calculator
}

export interface SeriesPoint {
  bucket: string; // "2026-12-16" or "2026-12-16 14"
  sessions: number;
  pageviews: number;
  visitors: number;
  bySource: Partial<Record<SourceKind, number>>;
}

export interface Kpis {
  visitors: number;
  sessions: number;
  pageviews: number;
  bounceRate: number; // 0..1
  avgDurationSec: number;
  pagesPerSession: number;
  calcRate: number; // sessions with a calculator interaction / sessions
  newVisitorRate: number;
}

export interface Overview {
  from: string;
  to: string;
  granularity: "hour" | "day";
  kpis: Kpis;
  prev: Kpis; // same-length period just before
  series: SeriesPoint[];
  sources: SourceRow[];
  sourceNames: (CountRow & { source: SourceKind })[];
  referrers: CountRow[];
  campaigns: CountRow[];
  pages: PageRow[];
  landing: CountRow[];
  exits: CountRow[];
  countries: CountRow[];
  devices: CountRow[];
  browsers: CountRow[];
  os: CountRow[];
  screens: CountRow[];
  languages: CountRow[];
  heat: number[][]; // [weekday 0=Mon..6][hour 0..23] sessions
  clicks: CountRow[];
  outbound: CountRow[];
  fields: (CountRow & { path: string })[];
  errors: CountRow[];
  funnel: { label: string; count: number }[];
  timezone: string;
}

export interface SessionSummary {
  sid: string;
  vid: string;
  start: number;
  end: number;
  durationSec: number;
  pageviews: number;
  events: number;
  interactions: number;
  landing: string;
  exit: string;
  source: SourceKind;
  sourceName: string;
  refHost?: string;
  utmCampaign?: string;
  device?: string;
  browser?: string;
  os?: string;
  country?: string;
  newVisitor?: boolean;
  live: boolean;
}

export interface LiveSnapshot {
  now: number;
  activeVisitors: number;
  activeSessions: SessionSummary[];
  pages: CountRow[];
  sources: CountRow[];
  feed: (StoredEvent & { source?: SourceKind; country?: string; device?: string })[];
  perMinute: number[]; // last 30 minutes, oldest first, pageviews
  todayVisitors: number;
  todayPageviews: number;
}
