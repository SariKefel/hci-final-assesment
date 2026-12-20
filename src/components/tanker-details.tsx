import { AlertTriangle, ArrowUpRight, MapPin, ShieldAlert, Truck } from "lucide-react"
import { useRef } from "react"
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer"
import { queryRequests } from "@/domain/request-query"
import type { Incident, Operations, RequestRecord, TankerRecord } from "@/domain/scenario"
import { age, clock, litres, timestamp } from "@/lib/format"
import { deliveryHref } from "./delivery"
import { incidentHref } from "./incident-details"
import { Badge } from "./record-ui"

export function TankerDetails({
  tanker,
  view,
  incidents,
  onClose,
  onReturnFocus,
  onInspectRequest,
}: {
  tanker?: TankerRecord
  view: Operations
  incidents: readonly Incident[]
  onClose: () => void
  onReturnFocus: () => void
  onInspectRequest: (request: RequestRecord) => void
}) {
  const shown = useDrawerItem(tanker)
  const bodyTop = useRef<HTMLDivElement>(null)
  const pendingRequest = useRef<RequestRecord | null>(null)

  const trip = shown?.trip
  const destination = trip ? view.requests.find(({ id }) => id === trip.requestId) : undefined
  const tripIncident = trip ? incidents.find(({ tripId, resolvedAt }) => tripId === trip.id && resolvedAt === null) : undefined
  const relatedIncidents = shown
    ? [...incidents]
        .filter(({ failedTankerId }) => failedTankerId === shown.id)
        .sort((a, b) => b.openedAt - a.openedAt || b.id.localeCompare(a.id))
    : []
  const eligibleRequests = shown && shown.status === "available"
    ? queryRequests(view.requests, { status: "queued" }).filter((request) => request.outstanding <= shown.capacity)
    : []

  return (
    <Drawer
      open={Boolean(tanker)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      {shown && (
        <DrawerContent
          side="right"
          className="request-drawer"
          title={`Tanker ${shown.id}`}
          description={`${litres(shown.capacity)} · ${shown.position}`}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            bodyTop.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (pendingRequest.current) {
              const next = pendingRequest.current
              pendingRequest.current = null
              requestAnimationFrame(() => onInspectRequest(next))
              return
            }
            onReturnFocus()
          }}
        >
          <div ref={bodyTop} tabIndex={-1} className="sheet-body">
            <div className="sheet-badges">
              <span className="request-code">{shown.id}</span>
              <Badge state={shown.status} />
              {trip && <Badge state={trip.state} />}
            </div>

            <dl className="detail-grid">
              <div><dt>Capacity</dt><dd>{litres(shown.capacity)}</dd></div>
              <div><dt>Location</dt><dd>{shown.position}</dd></div>
              <div>
                <dt>Travel time</dt>
                <dd>{shown.travelMinutes === null ? "Unavailable" : `${shown.travelMinutes} min`}</dd>
              </div>
              <div>
                <dt>{trip ? "Trip ETA" : "Simulated ETA"}</dt>
                <dd>{shown.eta === null ? "Unavailable" : clock(shown.eta)}</dd>
              </div>
            </dl>

            {trip && destination && (
              <>
                <section className="tanker-section" aria-labelledby="tanker-trip-title">
                  <div className="tanker-section-head">
                    <h3 id="tanker-trip-title">Linked trip {trip.id}</h3>
                    <Badge state={trip.state} />
                  </div>
                  <dl className="detail-grid">
                    <div>
                      <dt>Destination</dt>
                      <dd>{destination.site.name} · {destination.id}</dd>
                    </div>
                    <div><dt>Planned volume</dt><dd>{litres(trip.plannedLitres)}</dd></div>
                    <div><dt>Remaining</dt><dd>{litres(destination.outstanding)}</dd></div>
                    {trip.arrivedAt !== undefined && (
                      <div><dt>Actual arrival</dt><dd>{clock(trip.arrivedAt)}</dd></div>
                    )}
                  </dl>

                  {trip.state === "blocked" && (
                    <div className="blocked-callout">
                      <AlertTriangle size={16} aria-hidden="true" />
                      <p>
                        Arrival and receipt are unavailable while this trip is blocked.{" "}
                        {tripIncident && (
                          <a className="text-link" href={incidentHref(tripIncident.id)} onClick={onClose}>
                            Open incident {tripIncident.id}
                          </a>
                        )}
                      </p>
                    </div>
                  )}

                  <div className="tanker-actions">
                    <button
                      type="button"
                      className="primary-link"
                      onClick={() => {
                        pendingRequest.current = destination
                        onClose()
                      }}
                    >
                      Inspect {destination.id} · {destination.site.name} <ArrowUpRight size={15} aria-hidden="true" />
                    </button>
                    <a className="text-link" href={deliveryHref(trip.id)} onClick={onClose}>
                      View in Deliveries <ArrowUpRight size={15} aria-hidden="true" />
                    </a>
                  </div>
                </section>

                <section className="history" aria-labelledby="tanker-timeline-title">
                  <h3 id="tanker-timeline-title">Trip timeline</h3>
                  <ol>
                    {trip.history.map((event, index) => (
                      <li key={index}>
                        <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                        <p>{event.description}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              </>
            )}

            {shown.status === "available" && (
              <section className="tanker-section" aria-labelledby="eligible-requests-title">
                <div className="tanker-section-head">
                  <h3 id="eligible-requests-title">Eligible queued requests</h3>
                  <span className="subtle">{eligibleRequests.length} {eligibleRequests.length === 1 ? "match" : "matches"}</span>
                </div>
                {eligibleRequests.length > 0 ? (
                  <ul className="eligible-request-list">
                    {eligibleRequests.map((request) => (
                      <li key={request.id}>
                        <button
                          type="button"
                          className="eligible-request-row"
                          onClick={() => {
                            pendingRequest.current = request
                            onClose()
                          }}
                        >
                          <div className="min-w-0">
                            <span className="eligible-request-title">
                              <strong>{request.site.name}</strong>
                              <span className="row-id">{request.id}</span>
                            </span>
                            <span className="subtle">
                              {request.site.district} · {age(request.ageMinutes)} wait · {litres(request.outstanding)} remaining
                            </span>
                          </div>
                          <div className="eligible-request-meta">
                            <Badge state={request.priority} />
                            <ArrowUpRight size={15} aria-hidden="true" />
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="subtle">
                    No queued requests fit within {litres(shown.capacity)} right now.
                  </p>
                )}
              </section>
            )}

            {shown.status === "out of service" && (
              <section className="tanker-section" aria-labelledby="maintenance-title">
                <div className="detail-note">
                  <MapPin size={18} aria-hidden="true" />
                  <div>
                    <h3 id="maintenance-title">Out of service at {shown.position}</h3>
                    <p>This tanker cannot be assigned to deliveries until returned to service.</p>
                  </div>
                </div>
                {relatedIncidents.length > 0 && (
                  <div className="tanker-incidents">
                    <h4>Related incidents</h4>
                    <ul>
                      {relatedIncidents.map((incident) => (
                        <li key={incident.id}>
                          <a className="text-link" href={incidentHref(incident.id)} onClick={onClose}>
                            <ShieldAlert size={15} aria-hidden="true" />
                            <span>
                              {incident.id} · {incident.tripId} ({incident.resolvedAt === null ? "Open" : "Resolved"})
                            </span>
                            <ArrowUpRight size={14} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            <div className="tanker-footer-links">
              <a className="text-link" href={`#fleet?tanker=${shown.id}`} onClick={onClose}>
                <Truck size={15} aria-hidden="true" /> View in Fleet <ArrowUpRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </DrawerContent>
      )}
    </Drawer>
  )
}
