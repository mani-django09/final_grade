import type { CountRow, SourceKind } from "@shared/analytics";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Inbox, Minus } from "lucide-react";
import type { ReactNode } from "react";

// ---------- data ----------
export class AuthError extends Error {}
export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { credentials: "same-origin", ...init });
  if (res.status === 401) throw new AuthError("unauthorized");
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || res.statusText);
  return res.json();
}
export function useAdminQuery<T>(key: unknown[], url: string, refetchMs?: number) {
  return useQuery<T>({
    queryKey: ["admin", ...key],
    queryFn: () => api<T>(url),
    refetchInterval: refetchMs,
    refetchOnWindowFocus: true,
    placeholderData: prev => prev,
    retry: (n, err) => !(err instanceof AuthError) && n < 2,
  });
}

// ---------- colour by source (validated categorical order) ----------
export const SOURCE_COLOR: Record<SourceKind, string> = {
  "Organic Search": "var(--s-organic)",
  Direct: "var(--s-direct)",
  "AI Assistant": "var(--s-ai)",
  Social: "var(--s-social)",
  Referral: "var(--s-referral)",
  Email: "var(--s-email)",
  Paid: "var(--s-paid)",
};
export const SOURCE_HEX: Record<SourceKind, string> = {
  "Organic Search": "#338ced",
  Direct: "#e76624",
  "AI Assistant": "#00a888",
  Social: "#d28e05",
  Referral: "#e24d8b",
  Email: "#0aac23",
  Paid: "#9887ef",
};
export const srcColor = (s: string) => SOURCE_COLOR[s as SourceKind] ?? "var(--ink-3)";

// ---------- formatting ----------
const nf = new Intl.NumberFormat("en-US");
export const fmtNum = (n: number) =>
  n >= 100_000 ? `${(n / 1000).toFixed(0)}k` : n >= 10_000 ? `${(n / 1000).toFixed(1)}k` : nf.format(Math.round(n));
export const fmtPct = (r: number, digits = 0) => `${(r * 100).toFixed(digits)}%`;
export function fmtDur(sec: number) {
  if (!sec || sec < 1) return "0s";
  if (sec < 60) return `${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  if (m < 60) return `${m}m ${String(s).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${m % 60}m`;
}
export function timeAgo(t: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 5) return "just now";
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}
export function clock(t: number, tz?: string) {
  return new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", second: "2-digit", timeZone: tz });
}

const regionNames = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
export function countryName(code?: string) {
  if (!code || code === "??") return "Unknown";
  try {
    return regionNames?.of(code) ?? code;
  } catch {
    return code;
  }
}
export function flag(code?: string) {
  if (!code || !/^[A-Z]{2}$/.test(code)) return "🌐";
  return String.fromCodePoint(...Array.from(code).map(c => 0x1f1a5 + c.charCodeAt(0)));
}
export const pageName = (p: string) =>
  p === "/"
    ? "Home · Final grade"
    : p
        .slice(1)
        .replace(/-/g, " ")
        .replace(/\b\w/g, c => c.toUpperCase())
        .replace(/\b(Gpa|Sat|Ap)\b/g, w => w.toUpperCase());

// ---------- pieces ----------
export function Card({
  title,
  sub,
  right,
  children,
  className = "",
}: {
  title?: ReactNode;
  sub?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`adm-card ${className}`}>
      {(title || right) && (
        <header className="adm-card-head">
          <div>
            {title && <h3>{title}</h3>}
            {sub && <p>{sub}</p>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  );
}

export function Delta({ now, prev, invert = false, caption }: { now: number; prev: number; invert?: boolean; caption?: string }) {
  if (!prev && !now) return <span className="adm-delta flat">—</span>;
  if (!prev) return <span className="adm-delta up">new</span>;
  const change = (now - prev) / prev;
  const flat = Math.abs(change) < 0.005;
  const good = invert ? change < 0 : change > 0;
  const cls = flat ? "flat" : good ? "up" : "down";
  const Icon = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span>
      <span className={`adm-delta ${cls}`} title={`Previous period: ${fmtNum(prev)}`}>
        <Icon size={12} strokeWidth={2.5} />
        {Math.abs(change * 100).toFixed(Math.abs(change) < 0.1 ? 1 : 0)}%
      </span>
      {caption && <span className="adm-delta-cap">{caption}</span>}
    </span>
  );
}

export function Sparkline({ values, color = "var(--accent)", height = 30, width = 96 }: { values: number[]; color?: string; height?: number; width?: number }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * width, height - 3 - (v / max) * (height - 6)]);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
  const id = `sg${Math.random().toString(36).slice(2, 8)}`;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.28" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${d}L${width},${height}L0,${height}Z`} fill={`url(#${id})`} />
      <path d={d} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="3" fill={color} stroke="var(--surface)" strokeWidth="2" />
    </svg>
  );
}

export function BarList({
  rows,
  color = "var(--s-organic)",
  colorOf,
  render,
  total,
  limit = 8,
  empty = "No data yet",
}: {
  rows: CountRow[];
  color?: string;
  colorOf?: (r: CountRow) => string;
  render?: (r: CountRow) => ReactNode;
  total?: number;
  limit?: number;
  empty?: string;
}) {
  if (!rows.length) return <Empty text={empty} />;
  const max = Math.max(...rows.map(r => r.count), 1);
  const sum = total ?? rows.reduce((a, r) => a + r.count, 0);
  return (
    <div className="adm-bars">
      {rows.slice(0, limit).map(r => {
        const c = colorOf?.(r) ?? color;
        return (
          <div className="adm-bar" key={r.key} title={`${r.key}: ${r.count}`}>
            <div className="adm-bar-fill" style={{ width: `${(r.count / max) * 100}%`, background: c }} />
            <div className="adm-bar-name">{render ? render(r) : <span>{r.key}</span>}</div>
            <div className="adm-bar-val">{fmtNum(r.count)}</div>
            <div className="adm-bar-pct">{sum ? fmtPct(r.count / sum) : ""}</div>
          </div>
        );
      })}
    </div>
  );
}

export function Empty({ text = "No data yet", icon }: { text?: string; icon?: ReactNode }) {
  return (
    <div className="adm-empty">
      {icon ?? <Inbox />}
      <div>{text}</div>
    </div>
  );
}

export function Skeleton({ h = 120 }: { h?: number }) {
  return <div className="adm-skel" style={{ height: h }} />;
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="adm-seg" role="group">
      {options.map(o => (
        <button key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SourceDot({ source }: { source: string }) {
  return <span className="adm-dot" style={{ background: srcColor(source) }} />;
}
