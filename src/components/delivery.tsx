import { AlertTriangle, CheckCircle2, X } from "lucide-react"
import { useRef, useState } from "react"
import { Button } from "@/components/arc/button/button"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import type { ReceiptResult, ReceiptReview } from "@/domain/receipts"
import type { Receipt, RequestRecord, Trip } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import type { OpenRequest } from "./overview"
import { ReceiptVerificationForm } from "./receipt-verification"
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

export function Delivery({
  trip,
  request,
  receipt,
  listHref,
  onOpenRequest,
  onConfirmReceipt,
  incidentLink,
}: {
  trip: Trip
  request: RequestRecord
  receipt?: Receipt
  listHref: string
  onOpenRequest: OpenRequest
  onConfirmReceipt: (review: ReceiptReview) => Promise<ReceiptResult>
  incidentLink?: string
}) {
  const [notice, setNotice] = useState("")
  const title = useRef<HTMLHeadingElement>(null)

  const context = `${request.id} · ${request.site.name}`
  const canVerify = trip.state === "awaiting receipt" && !receipt

  return (
    <section className="records-panel delivery" aria-labelledby="delivery-title">
      <div className="section-heading">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="delivery-title" ref={title} tabIndex={-1}>Delivery {trip.id}</h2>
            <Badge state={trip.state} />
          </div>
          <p>{context} · {litres(request.outstanding)} remaining</p>
        </div>
        <Tooltip content="Close delivery details">
          <a className="row-action" href={listHref} aria-label="Close delivery details">
            <X size={18} aria-hidden="true" />
          </a>
        </Tooltip>
      </div>
      <div className="delivery-body">
        <div className="delivery-column">
          {notice && (
            <div role="status" aria-live="polite" aria-atomic="true" className="correction-status">
              <p className="inline-success flex items-center gap-2">
                <CheckCircle2 size={17} aria-hidden="true" />
                {notice}
              </p>
            </div>
          )}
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
            {receipt && <div><dt>Delivered litres</dt><dd>{litres(receipt.litres)}</dd></div>}
            {receipt && <div><dt>Receipt confirmed</dt><dd>{timestamp(receipt.confirmedAt)}</dd></div>}
            {(trip.state === "blocked" || receipt) && (
              <div><dt>Remaining balance</dt><dd>{litres(request.outstanding)}</dd></div>
            )}
            <div><dt>ETA</dt><dd>{trip.eta === null ? "Unavailable" : clock(trip.eta)}</dd></div>
            {trip.arrivedAt !== undefined && <div><dt>Actual arrival</dt><dd>{clock(trip.arrivedAt)}</dd></div>}
          </dl>

          <ReceiptVerificationForm
            trip={trip}
            request={request}
            canVerify={canVerify}
            onConfirmReceipt={onConfirmReceipt}
            onConfirmed={setNotice}
            focusAfterConfirmRef={title}
            headingId="verify-delivery-title"
          />

          {receipt && (
            <section className="receipt-summary" aria-label="Recorded receipt">
              <div className="receipt-summary-head">
                <CheckCircle2 size={17} aria-hidden="true" />
                <div>
                  <strong>Receipt final · {litres(receipt.litres)} delivered</strong>
                  <p className="subtle">
                    {request.status === "queued"
                      ? `${litres(request.outstanding)} remains queued for ${request.id} with its original wait time.`
                      : request.outstanding > 0
                        ? `${litres(request.outstanding)} remains outstanding for ${request.id} (${request.status}).`
                        : `${request.id} is closed as fulfilled with 0 L remaining.`}
                  </p>
                </div>
              </div>
              {request.outstanding > 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={(event) => onOpenRequest(request, event.currentTarget)}
                >
                  {request.status === "queued"
                    ? `Open ${request.id} to assign remaining ${litres(request.outstanding)}`
                    : `View ${request.id}`}
                </Button>
              )}
            </section>
          )}
        </div>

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
