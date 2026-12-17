import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, ClipboardList, Clock3, Droplets, MapPin, ShieldAlert, ShieldCheck, Truck } from "lucide-react"
import { Kpi } from "panelui-web/kpi"
import type { MouseEvent } from "react"
import { queryRequests } from "@/domain/request-query"
import type { Operations, RequestRecord } from "@/domain/scenario"
import { age, clock, litres, number } from "@/lib/format"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"
import { incidentHref } from "./incident-details"

export type OpenRequest = (request: RequestRecord, trigger: HTMLElement) => void

export function Overview({ view, onOpenRequest }: { view: Operations; onOpenRequest: OpenRequest }) {
  const { oldest, openIncidents, summary } = view
  const urgent = openIncidents[0]
  const urgentTrip = view.activeTrips.find(({ id }) => id === urgent?.tripId)
  const affected = view.requests.find(({ id }) => id === urgentTrip?.requestId)
  const queue = queryRequests(view.requests, { status: "queued" })
  const metrics = [
    { title: "Queued requests", value: number(summary.queued), note: "Awaiting assignment", href: "#requests?status=queued", Icon: ClipboardList },
    { title: "Active trips", value: number(summary.active), note: "Dispatched deliveries", href: "#deliveries?status=active", Icon: Activity },
    { title: "Available tankers", value: number(summary.available), note: "Ready to assign", href: "#fleet?status=available", Icon: Truck },
    { title: "Outstanding water", value: litres(summary.outstanding), note: "Includes water in transit", href: "#requests?status=outstanding", Icon: Droplets },
  ]

  function open(event: MouseEvent<HTMLButtonElement>, request: RequestRecord) {
    onOpenRequest(request, event.currentTarget)
  }

  return (
    <>
      <div className="page-heading">
        <div><h1 id="page-title" tabIndex={-1}>Overview</h1><p>Water distribution across Petaling and Klang.</p></div>
        <a className="primary-link" href="#requests">View water requests <ArrowRight aria-hidden="true" size={17} /></a>
      </div>

      <section className="metric-grid" aria-label="Dispatch totals">
        {metrics.map(({ title, value, note, href, Icon }) => (
          <a className="metric-link" href={href} key={title}>
            <Kpi className="metric">
              <Kpi.Header className="metric-header">
                <span className="metric-icon"><Icon aria-hidden="true" size={18} /></span>
                <ArrowUpRight className="metric-arrow" aria-hidden="true" size={16} />
              </Kpi.Header>
              <Kpi.Title className="metric-label">{title}</Kpi.Title>
              <Kpi.Value className="metric-value">{value}</Kpi.Value>
              <p className="metric-note">{note}</p>
            </Kpi>
          </a>
        ))}
      </section>

      <div className="attention-grid">
        <section className="oldest-panel" aria-labelledby="oldest-title">
          <h2 id="oldest-title"><Clock3 aria-hidden="true" size={17} /> Longest wait</h2>
          {oldest ? <>
            <div className="oldest-reading">
              <div>
                <p className="oldest-site">{oldest.site.name}</p>
                <p className="oldest-meta"><MapPin size={14} aria-hidden="true" /> {oldest.site.district} <span>·</span> {oldest.id}</p>
              </div>
              <div className="oldest-age"><strong>{age(oldest.ageMinutes)}</strong><span>Since {clock(oldest.createdAt)}</span></div>
            </div>
            <button className="oldest-link" type="button" onClick={(event) => open(event, oldest)}>
              View {oldest.id} <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </> : <p className="oldest-site">No requests waiting</p>}
        </section>

        <section className="incident-panel" aria-labelledby="incident-title" data-urgent={Boolean(urgent)}>
          <h2 id="incident-title">Incident status</h2>
          <div className="incident-reading">
            <span className="incident-icon">{urgent ? <ShieldAlert aria-hidden="true" size={22} /> : <ShieldCheck aria-hidden="true" size={22} />}</span>
            <div>
              <p className="incident-state">{urgent ? urgent.reason : "No open incidents"}</p>
              {urgent ? <>
                <p className="subtle">{urgent.failedTankerId} · {clock(urgent.openedAt)}</p>
                {affected && <p className="subtle">{affected.id} · {affected.site.name} · {litres(affected.outstanding)} remaining</p>}
              </> : <p className="subtle">No deliveries need incident follow-up.</p>}
            </div>
          </div>
          <a className="text-link" href={urgent ? incidentHref(urgent.id, true) : "#incidents?status=open"}>View incidents <ArrowRight size={15} aria-hidden="true" /></a>
        </section>
      </div>

      <section className="records-panel" aria-labelledby="queue-title">
        <div className="section-heading">
          <div><h2 id="queue-title">Priority queue</h2><p>Critical requests first, then longest wait.</p></div>
          <a className="text-link" href="#requests?status=queued">Open queue <ArrowRight aria-hidden="true" size={16} /></a>
        </div>
        {!queue.length ? <EmptyRecords title="The queue is empty" /> : (
          <TableRegion label="Priority queue preview">
            <table className="record-table queue-preview">
              <thead><tr>
                <th scope="col">Rank</th><th scope="col">Site</th><th scope="col">District</th><th scope="col">Priority</th>
                <th scope="col" className="numeric">Wait</th><th scope="col" className="numeric">Outstanding</th><th scope="col"><span className="sr-only">Details</span></th>
              </tr></thead>
              <tbody>
                {queue.slice(0, 4).map((request) => (
                  <tr key={request.id}>
                    <td><span className="rank-number">{request.priorityRank}</span></td>
                    <th scope="row"><span className="row-name">{request.site.name}</span><span className="row-id">{request.id}</span></th>
                    <td>{request.site.district}</td>
                    <td><Badge state={request.priority} /></td>
                    <td className="numeric">{age(request.ageMinutes)}</td>
                    <td className="numeric weight-semibold">{litres(request.outstanding)}</td>
                    <td className="numeric"><button className="row-action" aria-label={`View ${request.id} ${request.site.name}`} type="button" onClick={(event) => open(event, request)}><ArrowDownRight size={17} aria-hidden="true" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableRegion>
        )}
      </section>
    </>
  )
}
