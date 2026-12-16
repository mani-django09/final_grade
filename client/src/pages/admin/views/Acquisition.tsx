import type { Overview } from "@shared/analytics";
import { Sparkles } from "lucide-react";
import type { Range } from "../Admin";
import { BarList, Card, Empty, fmtDur, fmtNum, fmtPct, pageName, srcColor, useAdminQuery } from "../ui";
import { Loading } from "./Overview";
import { TrafficChart } from "./charts";

function Mini({ v, color }: { v: number; color: string }) {
  return (
    <span className="adm-mini">
      <i style={{ width: `${Math.min(100, v * 100)}%`, background: color }} />
    </span>
  );
}

export function Acquisition({ range }: { range: Range }) {
  const q = useAdminQuery<Overview>(["overview", range.from, range.to], `/api/admin/overview?from=${range.from}&to=${range.to}`, 60_000);
  const d = q.data;
  if (!d) return <Loading />;
  const total = d.kpis.sessions || 1;
  const ai = d.sourceNames.filter(s => s.source === "AI Assistant");
  const search = d.sourceNames.filter(s => s.source === "Organic Search");
  const social = d.sourceNames.filter(s => s.source === "Social");

  return (
    <div className="adm-grid">
      <Card className="c-12" title="Channels" sub="How each source of traffic performs">
        {d.sources.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Sessions</th>
                  <th>Share</th>
                  <th>Visitors</th>
                  <th>Used a calculator</th>
                  <th>Bounce rate</th>
                  <th>Pages / session</th>
                  <th>Avg. duration</th>
                </tr>
              </thead>
              <tbody>
                {d.sources.map(s => (
                  <tr key={s.source}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 600 }}>
                        <span className="adm-dot" style={{ background: srcColor(s.source), width: 10, height: 10 }} />
                        {s.source}
                      </span>
                    </td>
                    <td>{fmtNum(s.sessions)}</td>
                    <td>
                      {fmtPct(s.sessions / total, 1)}
                      <Mini v={s.sessions / total} color={srcColor(s.source)} />
                    </td>
                    <td>{fmtNum(s.visitors)}</td>
                    <td>
                      {fmtPct(s.calcRate, 0)}
                      <Mini v={s.calcRate} color="var(--accent)" />
                    </td>
                    <td>{fmtPct(s.bounceRate, 0)}</td>
                    <td>{s.pagesPerSession.toFixed(2)}</td>
                    <td>{fmtDur(s.avgDurationSec)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty />
        )}
      </Card>

      <Card className="c-12" title="Channels over time">
        <TrafficChart series={d.series} height={260} />
      </Card>

      <Card className="c-4" title="Search engines" sub="Organic search sessions">
        <BarList rows={search} color={srcColor("Organic Search")} empty="No search traffic yet" />
      </Card>
      <Card
        className="c-4"
        title={
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <Sparkles size={14} color="var(--s-ai)" /> AI assistants
          </span>
        }
        sub="ChatGPT, Perplexity, Gemini, Claude, Copilot…"
      >
        <BarList rows={ai} color={srcColor("AI Assistant")} empty="No AI referrals yet" />
      </Card>
      <Card className="c-4" title="Social networks">
        <BarList rows={social} color={srcColor("Social")} empty="No social traffic yet" />
      </Card>

      <Card className="c-4" title="Referring sites" sub="Every domain that sent a visit">
        <BarList rows={d.referrers} color={srcColor("Referral")} limit={12} empty="No referrers yet" />
      </Card>
      <Card className="c-4" title="Campaigns" sub="utm_campaign">
        <BarList rows={d.campaigns} color={srcColor("Paid")} empty="No tagged campaigns. Add ?utm_campaign=… to links you share." />
      </Card>
      <Card className="c-4" title="Landing pages" sub="Where sessions start">
        <BarList rows={d.landing} color={srcColor("Organic Search")} render={r => <span>{pageName(r.key)}</span>} />
      </Card>
    </div>
  );
}
