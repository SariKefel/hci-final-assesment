import { ArrowUpRight, Truck } from "lucide-react"
import { useRef, useState } from "react"
import { compareTankers, overrideReasons, type DispatchResult, type DispatchReview } from "@/domain/dispatch"
import type { Operations, RequestRecord } from "@/domain/scenario"
import { clock, litres } from "@/lib/format"
import { Button } from "./arc/button/button"
import { Dialog, DialogContent } from "./arc/dialog/dialog"
import { deliveryHref, TripLink } from "./delivery"
import { Badge } from "./record-ui"

export interface AssignmentProps {
  view: Operations
  request: RequestRecord
  activeOnly?: boolean
  onViewDelivery?: () => void
  onConfirm: (review: DispatchReview) => Promise<DispatchResult>
}

export function Assignment({ view, request, onConfirm, activeOnly, onViewDelivery, inFleet = false }: AssignmentProps & { inFleet?: boolean }) {
  const [tankerId, setTankerId] = useState("")
  const [reason, setReason] = useState("")
  const [review, setReview] = useState<DispatchReview>()
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")
  const comparison = useRef<HTMLDivElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const deliveryLink = useRef<HTMLAnchorElement>(null)
  const warning = useRef<HTMLParagraphElement>(null)
  const confirming = useRef(false)
  const { options, bypassed, noMatch } = compareTankers(view, request)
  const selected = options.find(({ tanker, restriction }) => tanker.id === tankerId && !restriction)?.tanker
  const trip = view.activeTrips.find((record) => record.requestId === request.id)

  function openReview() {
    if (!selected || selected.eta === null || (bypassed && !reason)) return
    setError("")
    setReview({
      requestId: request.id, destination: request.site.name, plannedLitres: request.outstanding,
      tankerId: selected.id, eta: selected.eta, bypassedId: bypassed?.id, reason: bypassed ? reason : undefined,
    })
  }

  async function confirm() {
    if (!review || confirming.current) return
    confirming.current = true
    try {
      const result = await onConfirm(review)
      if (result.ok) {
        setSuccess(`${review.tankerId} assigned to ${review.requestId}. ETA ${clock(review.eta)}.`)
      } else {
        setError(result.message)
      }
      setReview(undefined)
    } finally {
      confirming.current = false
    }
  }

  return (
    <div className="assignment" ref={comparison} tabIndex={-1}>
      <div aria-live="polite" aria-atomic="true" id="assignment-status" className="correction-status">{success && trip && <p className="inline-success">{success}</p>}</div>
      {error && <p role="alert" tabIndex={-1} ref={warning} className="storage-notice">{error}</p>}
      {trip && <div className="trip-summary">
        <div><strong>{trip.id} · {trip.tankerId}</strong><p className="subtle">{trip.state === "en route" && trip.eta !== null ? `ETA ${clock(trip.eta)}` : <Badge state={trip.state} />}</p></div>
        <a ref={deliveryLink} className="primary-link" href={deliveryHref(trip.id, activeOnly)}
          aria-describedby={success ? "assignment-status" : undefined} onClick={onViewDelivery}>View delivery <ArrowUpRight size={16} aria-hidden="true" /></a>
      </div>}
      {request.status === "queued" && <>
        <div className="comparison-heading">
          <div><h3>Choose a tanker</h3><p className="subtle">Eligible tankers appear first by arrival time.</p></div>
          {!inFleet && <a className="text-link" href={`#fleet?request=${request.id}`}>Open Fleet <ArrowUpRight size={15} aria-hidden="true" /></a>}
        </div>
        {noMatch && <p className="storage-notice">{noMatch} {request.id} stays queued. Retry when capacity changes.</p>}
        <fieldset className="tanker-options">
          <legend className="sr-only">Tanker for {request.id}</legend>
          {options.map(({ tanker, restriction }) => (
            <div key={tanker.id} className="tanker-option" data-selected={selected?.id === tanker.id}>
              <label>
                <input type="radio" name="tanker" value={tanker.id} checked={selected?.id === tanker.id}
                  disabled={!!restriction} onChange={() => { setTankerId(tanker.id); setError("") }} />
                <span><strong>{tanker.id}</strong><span className="row-id">{litres(tanker.capacity)}</span></span>
                <span><Badge state={tanker.status} /><span className="row-id">{tanker.position}</span></span>
                <span className="numeric">
                  {tanker.eta !== null && <span className="row-id">{tanker.trip ? "Trip ETA" : "ETA"} {clock(tanker.eta)}</span>}
                  {restriction && <span className="restriction">{restriction}</span>}
                </span>
              </label>
              {tanker.trip && <TripLink id={tanker.trip.id} />}
            </div>
          ))}
        </fieldset>
        {!noMatch && <div className="assignment-actions">
          {bypassed && <div className="form-field">
            <label htmlFor="override">Reason for skipping {bypassed.id} · {bypassed.site.name} (rank 1)</label>
            <select id="override" required value={reason} onChange={(event) => setReason(event.currentTarget.value)}>
              <option value="">Choose a reason</option>
              {overrideReasons.map((choice) => <option key={choice}>{choice}</option>)}
            </select>
          </div>}
          <Button ref={reviewButton} onClick={openReview} disabled={!selected || (!!bypassed && !reason)}>
            <Truck size={16} aria-hidden="true" /> Review assignment
          </Button>
        </div>}
      </>}
      <Dialog open={!!review} onOpenChange={(open) => { if (!open && !confirming.current) setReview(undefined) }}>
        <DialogContent title="Review assignment" description={review && `${review.requestId} · ${review.destination}`}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const button = reviewButton.current
            const target = warning.current ?? deliveryLink.current ?? (button && !button.disabled ? button : comparison.current)
            target?.focus()
          }}>
          {review && <div className="demand-form">
            <dl className="detail-grid">
              <div><dt>Tanker</dt><dd>{review.tankerId}</dd></div>
              <div><dt>Planned litres</dt><dd>{litres(review.plannedLitres)}</dd></div>
              <div><dt>Simulated ETA</dt><dd>{clock(review.eta)}</dd></div>
              {review.bypassedId && <div><dt>Bypassing {review.bypassedId}</dt><dd>{review.reason}</dd></div>}
            </dl>
            <div className="dialog-actions">
              <Button variant="secondary" onClick={() => setReview(undefined)}>Cancel</Button>
              <Button onClick={confirm}>Confirm dispatch</Button>
            </div>
          </div>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
