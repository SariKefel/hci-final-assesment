import type { Operations, Scenario } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"

type RecordPage = "fleet" | "deliveries" | "incidents"

const labels = {
  fleet: { title: "Fleet", description: "Tanker capacity, availability and current assignments." },
  deliveries: { title: "Deliveries", description: "Trip status, destination and estimated arrival." },
  incidents: { title: "Incidents", description: "Tanker disruptions and the trips they affect." },
}

export function OperationsRecords({ page, filter, view, scenario, onOpenRequest }: {
  page: RecordPage
  filter: string | null
  view: Operations
  scenario: Scenario
  onOpenRequest: OpenRequest
}) {
  const { title, description } = labels[page]
  const tankers = filter === "available" ? view.tankers.filter(({ status }) => status === "available") : view.tankers
  const trips = filter === "active" ? view.activeTrips : scenario.trips
  const incidents = filter === "open" ? view.openIncidents : scenario.incidents
  const filterLabel = { available: "Available tankers", active: "Active trips", open: "Open incidents" }[filter ?? ""]

  return (
    <>
      <div className="page-heading">
        <div><h1 id="page-title" tabIndex={-1}>{title}</h1><p>{description}</p></div>
      </div>
      <section className="records-panel" aria-labelledby="records-title">
        <div className="section-heading">
          <h2 id="records-title">{filterLabel ?? { fleet: "All tankers", deliveries: "All trips", incidents: "All incidents" }[page]}</h2>
          {filterLabel && <a className="text-link" href={`#${page}`}>Clear filter</a>}
        </div>
        {page === "fleet" && (tankers.length ? (
          <TableRegion label="Tankers">
            <table className="record-table">
              <thead><tr><th scope="col">Tanker</th><th scope="col">Status</th><th scope="col">Trip</th><th scope="col" className="numeric">Capacity</th><th scope="col" className="numeric">Travel time</th></tr></thead>
              <tbody>{tankers.map((tanker) => <tr key={tanker.id}>
                <th scope="row">{tanker.id}</th><td><Badge state={tanker.status} /></td><td>{tanker.trip?.id ?? "-"}</td>
                <td className="numeric">{litres(tanker.capacity)}</td><td className="numeric">{tanker.travelMinutes === null ? "-" : `${tanker.travelMinutes} min`}</td>
              </tr>)}</tbody>
            </table>
          </TableRegion>
        ) : <EmptyRecords title="No available tankers" />)}
        {page === "deliveries" && (trips.length ? (
          <TableRegion label="Delivery trips">
            <table className="record-table">
              <thead><tr><th scope="col">Trip</th><th scope="col">Destination</th><th scope="col">Tanker</th><th scope="col">Status</th><th scope="col" className="numeric">Planned volume</th><th scope="col" className="numeric">ETA</th></tr></thead>
              <tbody>{trips.map((trip) => {
                const request = view.requests.find(({ id }) => id === trip.requestId)
                return <tr key={trip.id}>
                  <th scope="row">{trip.id}</th>
                  <td>{request ? <button className="site-button" type="button" onClick={(event) => onOpenRequest(request, event.currentTarget)}>
                    <span className="row-name">{request.site.name}</span><span className="row-id">{request.id}</span>
                  </button> : trip.requestId}</td>
                  <td>{trip.tankerId}</td><td><Badge state={trip.state} /></td><td className="numeric">{litres(trip.plannedLitres)}</td>
                  <td className="numeric">{trip.state === "en route" && trip.eta !== null ? clock(trip.eta) : "-"}</td>
                </tr>
              })}</tbody>
            </table>
          </TableRegion>
        ) : <EmptyRecords title={filter === "active" ? "No active trips" : "No delivery trips"} />)}
        {page === "incidents" && (incidents.length ? (
          <TableRegion label="Incident records">
            <table className="record-table">
              <thead><tr><th scope="col">Incident</th><th scope="col">Reason</th><th scope="col">Trip</th><th scope="col">Tanker</th><th scope="col">Status</th><th scope="col" className="numeric">Opened</th></tr></thead>
              <tbody>{incidents.map((incident) => <tr key={incident.id}>
                <th scope="row">{incident.id}</th><td>{incident.reason}</td><td>{incident.tripId}</td><td>{incident.failedTankerId}</td>
                <td><Badge state={incident.resolvedAt === null ? "open" : "resolved"} /></td><td className="numeric">{timestamp(incident.openedAt)}</td>
              </tr>)}</tbody>
            </table>
          </TableRegion>
        ) : <EmptyRecords title={filter === "open" ? "No open incidents" : "No incidents recorded"}><p>Disruptions will appear here when recorded in the simulation.</p></EmptyRecords>)}
      </section>
    </>
  )
}
