import type { Overview } from "@shared/analytics";
import type { Range } from "../Admin";
import { BarList, Card, Empty, fmtDur, fmtNum, fmtPct, pageName, useAdminQuery } from "../ui";
import { Loading } from "./Overview";

function Meter({ v, color = "var(--s-organic)" }: { v: number; color?: string }) {
  return (
    <span className="adm-mini">
      <i style={{ width: `${Math.max(0, Math.min(100, v))}%`, background: color }} />
    </span>
  );
}

export function PagesView({ range }: { range: Range }) {
  const q = useAdminQuery<Overview>(["overview", range.from, range.to], `/api/admin/overview?from=${range.from}&to=${range.to}`, 60_000);
  const d = q.data;
  if (!d) return <Loading />;
  return (
    <div className="adm-grid">
      <Card className="c-12" title="All pages" sub="Time is counted only while the tab is visible">
        {d.pages.length ? (
          <div className="adm-table-wrap">
            <table className="adm-table">
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Views</th>
                  <th>Visitors</th>
                  <th>Avg. time on page</th>
                  <th>Scroll depth</th>
                  <th>Calculator inputs</th>
                  <th>Entrances</th>
                  <th>Exit rate</th>
                </tr>
              </thead>
              <tbody>
                {d.pages.map(p => (
                  <tr key={p.path}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{pageName(p.path)}</div>
                      <div className="adm-path adm-muted" style={{ fontSize: 11.5 }}>
                        {p.path}
                      </div>
                    </td>
                    <td>{fmtNum(p.views)}</td>
                    <td>{fmtNum(p.visitors)}</td>
                    <td>{fmtDur(p.avgActiveSec)}</td>
                    <td>
                      {Math.round(p.avgScroll)}%
                      <Meter v={p.avgScroll} />
                    </td>
                    <td>
                      {fmtNum(p.interactions)}
                      <span className="adm-muted"> · {(p.views ? p.interactions / p.views : 0).toFixed(1)}/view</span>
                    </td>
                    <td>{fmtNum(p.entries)}</td>
                    <td>
                      {fmtPct(p.views ? p.exits / p.views : 0)}
                      <Meter v={p.views ? (p.exits / p.views) * 100 : 0} color="var(--s-direct)" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty />
        )}
      </Card>

      <Card className="c-6" title="Calculator fields" sub="Which inputs visitors change most">
        <BarList
          rows={d.fields}
          limit={12}
          color="var(--s-social)"
          render={r => (
            <span>
              {r.key} <span className="adm-muted adm-path" style={{ fontSize: 11 }}>{(r as unknown as { path: string }).path}</span>
            </span>
          )}
          empty="No calculator use yet"
        />
      </Card>
      <Card className="c-6" title="Clicks" sub="Buttons and internal links">
        <BarList rows={d.clicks} limit={12} color="var(--s-paid)" empty="No clicks yet" />
      </Card>
      <Card className="c-4" title="Exit pages" sub="Last page of a session">
        <BarList rows={d.exits} color="var(--s-direct)" render={r => <span>{pageName(r.key)}</span>} />
      </Card>
      <Card className="c-4" title="Outbound links" sub="Visitors who left to another site">
        <BarList rows={d.outbound} color="var(--s-referral)" empty="No outbound clicks" />
      </Card>
      <Card className="c-4" title="JavaScript errors" sub="Seen in visitors' browsers">
        <BarList rows={d.errors} color="var(--bad)" empty="No errors. Nice." />
      </Card>
    </div>
  );
}
