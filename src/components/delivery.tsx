import { AlertTriangle, X } from "lucide-react"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import type { RequestRecord, Trip } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import type { OpenRequest } from "./overview"
import { Badge } from "./record-ui"

export function deliveryHref(id: string, activeOnly = false) {
  return `#deliveries?${activeOnly ? "status=active&" : ""}trip=${id}`
}

export function TripLink({ id }: { id: string }) {
  return <a className="text-link" href={deliveryHref(id)}>{id}</a>
}

export function TankerLink({ id }: { id: string }) {
  return <a className="text-link" href={`#fleet?tanker=${id}`}>{id}</a>
}

export function Delivery({ trip, request, listHref, onOpenRequest, incidentLink }: {
  trip: Trip
  request: RequestRecord
  listHref: string
  onOpenRequest: OpenRequest
  incidentLink?: string
}) {
  return (
    <section className="records-panel delivery" aria-labelledby="delivery-title">
      <div className="section-heading">
        <div className="flex flex-wrap items-center gap-3">
          <h2 id="delivery-title" tabIndex={-1}>Delivery {trip.id}</h2>
          <Badge state={trip.state} />
        </div>
        <Tooltip content="Close delivery details">
          <a className="row-action" href={listHref} aria-label="Close delivery details">
            <X size={18} aria-hidden="true" />
          </a>
        </Tooltip>
      </div>
      <div className="delivery-body">
        <dl className="detail-grid">
          <div>
            <dt>Destination</dt>
            <dd>
              <button className="text-link" type="button" onClick={(event) => onOpenRequest(request, event.currentTarget)}>
                {request.site.name} · {request.id}
              </button>
            </dd>
          </div>
          <div><dt>Tanker</dt><dd><TankerLink id={trip.tankerId} /></dd></div>
          <div><dt>Planned volume</dt><dd>{litres(trip.plannedLitres)}</dd></div>
          {trip.state === "blocked" && <div><dt>Remaining</dt><dd>{litres(request.outstanding)}</dd></div>}
          <div><dt>ETA</dt><dd>{trip.eta === null ? "Unavailable" : clock(trip.eta)}</dd></div>
          {trip.arrivedAt !== undefined && <div><dt>Actual arrival</dt><dd>{clock(trip.arrivedAt)}</dd></div>}
        </dl>
        <div className="history">
          {trip.state === "blocked" && (
            <div className="blocked-callout">
              <AlertTriangle size={16} aria-hidden="true" />
              <p>
                Arrival and receipt are unavailable while this trip is blocked.{" "}
                {incidentLink && <a className="text-link" href={incidentLink}>Open incident</a>}
              </p>
            </div>
          )}
          <h3>Trip timeline</h3>
          <ol>
            {trip.history.map((event, index) => (
              <li key={index}>
                <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                <p>{event.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  )
}
