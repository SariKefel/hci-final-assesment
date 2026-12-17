import type { Operations, Scenario, Trip } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import { Delivery, deliveryHref } from "./delivery"
import { Fleet } from "./fleet"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"

type RecordPage = "fleet" | "deliveries" | "incidents"

const labels = {
  fleet: { title: "Fleet", description: "Available tankers show estimated arrival if dispatched now. Choose a queued water request to assign one." },
  deliveries: { title: "Deliveries", description: "Trip status, destination and estimated arrival." },
  incidents: { title: "Incidents", description: "Tanker disruptions and the trips they affect." },
}

export function OperationsRecords({ page, filter, selectedTrip, selectedTanker, view, scenario, onOpenRequest }: {
  selectedTrip?: Trip
  selectedTanker: string | null
  page: RecordPage
  filter: string | null
  view: Operations
  scenario: Scenario
  onOpenRequest: OpenRequest
}) {
  const { title, description } = labels[page]
  const tankers = filter === "available" ? view.tankers.filter(({ status }) => status === "available") : view.tankers
  const destination = view.requests.find(({ id }) => id === selectedTrip?.requestId)
  const listHref = filter === "active" ? "#deliveries?status=active" : "#deliveries"
  const trips = filter === "active" ? view.activeTrips : scenario.trips
  const incidents = filter === "open" ? view.openIncidents : scenario.incidents
  const filterLabel = { available: "Available tankers", active: "Active trips", open: "Open incidents" }[filter ?? ""]

  return (
    <>
      <div className="page-heading">
        <div><h1 id="page-title" tabIndex={-1}>{title}</h1><p>{description}</p></div>
      </div>
      {selectedTrip && destination && <Delivery trip={selectedTrip} request={destination} listHref={listHref} onOpenRequest={onOpenRequest} />}
      <section className="records-panel" aria-labelledby="records-title">
        <div className="section-heading">
          <h2 id="records-title">{filterLabel ?? { fleet: "All tankers", deliveries: "All trips", incidents: "All incidents" }[page]}</h2>
          {filterLabel && <a className="text-link" href={selectedTrip ? deliveryHref(selectedTrip.id) : `#${page}`}>Clear filter</a>}
        </div>
        {page === "fleet" && <Fleet tankers={tankers} selected={selectedTanker} />}
        {page === "deliveries" && (trips.length ? (
          <TableRegion label="Delivery trips">
            <table className="record-table">
              <thead><tr><th scope="col">Trip</th><th scope="col">Destination</th><th scope="col">Tanker</th><th scope="col">Status</th><th scope="col" className="numeric">Planned volume</th><th scope="col" className="numeric">ETA</th></tr></thead>
              <tbody>{trips.map((trip) => {
                const request = view.requests.find(({ id }) => id === trip.requestId)
                return <tr key={trip.id} aria-current={selectedTrip?.id === trip.id ? "true" : undefined}>
                  <th scope="row"><a className="text-link" id={`trip-${trip.id}`} href={deliveryHref(trip.id, filter === "active")}>{trip.id}</a></th>
                  <td>{request ? <button className="site-button" type="button" onClick={(event) => onOpenRequest(request, event.currentTarget)}>
                    <span className="row-name">{request.site.name}</span><span className="row-id">{request.id}</span>
                  </button> : trip.requestId}</td>
                  <td><a className="text-link" href={`#fleet?tanker=${trip.tankerId}`}>{trip.tankerId}</a></td><td><Badge state={trip.state} /></td><td className="numeric">{litres(trip.plannedLitres)}</td>
                  <td className="numeric">{trip.eta !== null ? clock(trip.eta) : "-"}</td>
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
