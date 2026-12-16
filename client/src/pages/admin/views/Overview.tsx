import type { Kpis, LiveSnapshot, Overview } from "@shared/analytics";
import { ArrowRight } from "lucide-react";
import type { Range } from "../Admin";
import {
  BarList,
  Card,
  countryName,
  Delta,
  Empty,
  flag,
  fmtDur,
  fmtNum,
  fmtPct,
  pageName,
  Skeleton,
  Sparkline,
  srcColor,
  useAdminQuery,
} from "../ui";
import { Funnel, Heatmap, TrafficChart } from "./charts";

type KpiDef = {
  key: keyof Kpis;
  label: string;
  fmt: (v: number) => string;
  invert?: boolean;
  spark?: "visitors" | "sessions" | "pageviews";
  hint: string;
};
const KPIS: KpiDef[] = [
  { key: "visitors", label: "Unique visitors", fmt: fmtNum, spark: "visitors", hint: "Distinct browsers" },
  { key: "sessions", label: "Sessions", fmt: fmtNum, spark: "sessions", hint: "Visits, split after 30 min idle" },
  { key: "pageviews", label: "Pageviews", fmt: fmtNum, spark: "pageviews", hint: "Every page load or in-app navigation" },
  { key: "calcRate", label: "Used a calculator", fmt: v => fmtPct(v, 1), hint: "Sessions that changed a calculator field" },
  { key: "avgDurationSec", label: "Avg. session", fmt: fmtDur, hint: "First to last activity" },
  { key: "bounceRate", label: "Bounce rate", fmt: v => fmtPct(v, 1), invert: true, hint: "Under 10s, one page, no interaction" },
  { key: "pagesPerSession", label: "Pages / session", fmt: v => v.toFixed(2), hint: "Pageviews ÷ sessions" },
  { key: "newVisitorRate", label: "New visitors", fmt: v => fmtPct(v, 0), hint: "Sessions from first-time browsers" },
];

export function KpiStrip({ data }: { data: Overview }) {
  return (
    <div className="adm-kpis">
      {KPIS.map(k => (
        <div className="adm-kpi" key={k.key} title={k.hint}>
          <div className="adm-kpi-label">{k.label}</div>
          <div className="adm-kpi-value num">{k.fmt(data.kpis[k.key])}</div>
          <div className="adm-kpi-foot">
            <Delta now={data.kpis[k.key]} prev={data.prev[k.key]} invert={k.invert} caption="vs prev." />
            {k.spark && <Sparkline values={data.series.map(p => p[k.spark!])} />}
          </div>
        </div>
      ))}
    </div>
  );
}

export function OverviewView({ range, live, onOpen }: { range: Range; live?: LiveSnapshot; onOpen: (v: "live" | "pages" | "acquisition" | "audience") => void }) {
  const q = useAdminQuery<Overview>(["overview", range.from, range.to], `/api/admin/overview?from=${range.from}&to=${range.to}`, 60_000);
  const d = q.data;
  if (!d) return q.error ? <Empty text={(q.error as Error).message} /> : <Loading />;

  const more = (v: "live" | "pages" | "acquisition" | "audience") => (
    <button className="adm-iconbtn" style={{ height: 28 }} onClick={() => onOpen(v)}>
      All <ArrowRight />
    </button>
  );

  return (
    <div className="adm-grid">
      <div className="c-12">
        <KpiStrip data={d} />
      </div>

      <Card className="c-8" title="Traffic" sub={d.granularity === "hour" ? "Hourly" : "Daily"}>
        <TrafficChart series={d.series} />
      </Card>

      <Card className="c-4" title="Traffic mix" sub="Sessions by channel" right={more("acquisition")}>
        <BarList
          rows={d.sources.map(s => ({ key: s.source, count: s.sessions }))}
          colorOf={r => srcColor(r.key)}
          render={r => (
            <>
              <span className="adm-dot" style={{ background: srcColor(r.key) }} />
              <span>{r.key}</span>
            </>
          )}
          limit={7}
        />
        <div style={{ height: 1, background: "var(--line)", margin: "14px 0" }} />
        <div className="adm-card-head" style={{ marginBottom: 8 }}>
          <div>
            <h3>Top referrers</h3>
          </div>
        </div>
        <BarList
          rows={d.sourceNames.filter(s => s.source !== "Direct")}
          colorOf={r => srcColor((r as unknown as { source: string }).source)}
          limit={5}
          empty="No referrers yet"
        />
      </Card>

      <Card className="c-6" title="Top pages" sub="By pageviews" right={more("pages")}>
        <BarList
          rows={d.pages.map(p => ({ key: p.path, count: p.views }))}
          render={r => (
            <span>
              {pageName(r.key)} <span className="adm-muted adm-path" style={{ fontSize: 11 }}>{r.key}</span>
            </span>
          )}
          color="var(--s-organic)"
        />
      </Card>

      <Card className="c-6" title="Countries" sub="By sessions" right={more("audience")}>
        <BarList
          rows={d.countries}
          color="var(--s-ai)"
          render={r => (
            <>
              <span className="adm-flag">{flag(r.key)}</span>
              <span>{countryName(r.key)}</span>
            </>
          )}
        />
      </Card>

      <Card className="c-6" title="Engagement funnel" sub="How far sessions get">
        <Funnel steps={d.funnel} />
      </Card>

      <Card className="c-6" title="When visitors come" sub={`Sessions by weekday and hour · ${d.timezone}`}>
        <Heatmap heat={d.heat} />
      </Card>

      <Card className="c-4" title="Devices">
        <BarList rows={d.devices} color="var(--s-paid)" />
      </Card>
      <Card className="c-4" title="Most used calculator fields" sub="Field changes">
        <BarList
          rows={d.fields}
          limit={6}
          color="var(--s-social)"
          render={r => (
            <span>
              {r.key} <span className="adm-muted" style={{ fontSize: 11 }}>{(r as unknown as { path: string }).path}</span>
            </span>
          )}
          empty="No calculator use yet"
        />
      </Card>
      <Card className="c-4" title="Right now" right={more("live")}>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
          <span className="adm-kpi-value num" style={{ color: "var(--accent)", marginTop: 0 }}>
            {live?.activeVisitors ?? 0}
          </span>
          <span className="adm-muted">visitors in the last 3 minutes</span>
        </div>
        <div style={{ marginTop: 10 }}>
          <BarList
            rows={live?.pages ?? []}
            color="var(--accent)"
            limit={4}
            render={r => <span>{pageName(r.key)}</span>}
            empty="Nobody online right now"
          />
        </div>
      </Card>
    </div>
  );
}

export function Loading() {
  return (
    <div className="adm-grid">
      <div className="c-12">
        <Skeleton h={190} />
      </div>
      <div className="c-8">
        <Skeleton h={380} />
      </div>
      <div className="c-4">
        <Skeleton h={380} />
      </div>
    </div>
  );
}
