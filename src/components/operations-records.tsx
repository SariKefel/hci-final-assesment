import type { Operations, Scenario, Trip } from "@/domain/scenario"
import type { ReplacementResult, ReplacementReview } from "@/domain/incidents"
import { clock, litres, timestamp } from "@/lib/format"
import { Delivery, deliveryHref, TankerLink } from "./delivery"
import { Fleet } from "./fleet"
import { IncidentDetails, incidentHref } from "./incident-details"
import type { OpenRequest } from "./overview"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"

type RecordPage = "fleet" | "deliveries" | "incidents"

const labels = {
  fleet: { title: "Fleet", description: "Available tankers show estimated arrival if dispatched now. Choose a queued water request to assign one." },
  deliveries: { title: "Deliveries", description: "Trip status, destination and estimated arrival." },
  incidents: { title: "Incidents", description: "Tanker disruptions and the trips they affect." },
}

export function OperationsRecords({ page, filter, selectedTrip, selectedTanker, selectedIncidentId, view, scenario, onOpenRequest, onReplace }: {
  selectedTrip?: Trip
  selectedTanker: string | null
  selectedIncidentId: string | null
  page: RecordPage
  filter: string | null
  view: Operations
  scenario: Scenario
  onOpenRequest: OpenRequest
  onReplace: (review: ReplacementReview) => Promise<ReplacementResult>
}) {
  const { title, description } = labels[page]
  const tankers = filter === "available" ? view.tankers.filter(({ status }) => status === "available") : view.tankers
  const destination = view.requests.find(({ id }) => id === selectedTrip?.requestId)
  const listHref = filter === "active" ? "#deliveries?status=active" : "#deliveries"
  const trips = filter === "active" ? view.activeTrips : scenario.trips
  const incidents = filter === "open" ? view.openIncidents : scenario.incidents
  const selectedIncident = page === "incidents" ? scenario.incidents.find(({ id }) => id === selectedIncidentId) : undefined
  const incidentTrip = scenario.trips.find(({ id }) => id === selectedIncident?.tripId)
  const incidentRequest = view.requests.find(({ id }) => id === incidentTrip?.requestId)
  const deliveryIncident = view.openIncidents.find(({ tripId }) => tripId === selectedTrip?.id)
  const filterLabel = { available: "Available tankers", active: "Active trips", open: "Open incidents" }[filter ?? ""]

  return (
    <>
      <div className="page-heading">
        <div><h1 id="page-title" tabIndex={-1}>{title}</h1><p>{description}</p></div>
      </div>
      {selectedTrip && destination && <Delivery trip={selectedTrip} request={destination} listHref={listHref} onOpenRequest={onOpenRequest}
        incidentLink={deliveryIncident && incidentHref(deliveryIncident.id)} />}
      {selectedIncident && incidentRequest && <IncidentDetails key={selectedIncident.instanceId ?? selectedIncident.id} incident={selectedIncident}
        request={incidentRequest} view={view} listHref={filter === "open" ? "#incidents?status=open" : "#incidents"} onConfirm={onReplace} />}
      <section className="records-panel" aria-labelledby="records-title">
        <div className="section-heading">
          <h2 id="records-title">{filterLabel ?? { fleet: "All tankers", deliveries: "All trips", incidents: "All incidents" }[page]}</h2>
          {filterLabel && <a className="text-link" href={selectedTrip ? deliveryHref(selectedTrip.id) : selectedIncident ? incidentHref(selectedIncident.id) : `#${page}`}>Clear filter</a>}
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
                  <td><TankerLink id={trip.tankerId} /></td><td><Badge state={trip.state} /></td><td className="numeric">{litres(trip.plannedLitres)}</td>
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
              <tbody>{incidents.map((incident) => <tr key={incident.id} aria-current={selectedIncident?.id === incident.id ? "true" : undefined}>
                <th scope="row"><a className="text-link" id={`incident-${incident.id}`} href={incidentHref(incident.id, filter === "open")}>{incident.id}</a></th>
                <td>{incident.reason}</td><td>{incident.tripId}</td><td>{incident.failedTankerId}</td>
                <td><Badge state={incident.resolvedAt === null ? "open" : "resolved"} /></td><td className="numeric">{timestamp(incident.openedAt)}</td>
              </tr>)}</tbody>
            </table>
          </TableRegion>
        ) : <EmptyRecords title={filter === "open" ? "No open incidents" : "No incidents recorded"}><p>Disruptions will appear here when recorded in the simulation.</p></EmptyRecords>)}
      </section>
    </>
  )
}
