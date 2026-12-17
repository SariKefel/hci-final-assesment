import { AlertTriangle, ArrowUpRight, CheckCircle2, Truck } from "lucide-react"
import { useEffect, useRef, useState } from "react"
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
  const [confirmed, setConfirmed] = useState<DispatchReview>()
  const [saving, setSaving] = useState(false)
  const comparison = useRef<HTMLDivElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const deliveryLink = useRef<HTMLAnchorElement>(null)
  const warning = useRef<HTMLParagraphElement>(null)
  // The dialog keeps its old handlers during the exit animation. Consume each review only once.
  const activeReview = useRef<DispatchReview | null>(null)
  const { options, bypassed, noMatch } = compareTankers(view, request)
  const selected = options.find(({ tanker, restriction }) => tanker.id === tankerId && !restriction)?.tanker
  const trip = view.activeTrips.find((record) => record.requestId === request.id)

  const overrideReason = overrideReasons.find((choice) => choice === reason)
  const draft: DispatchReview | undefined = selected && selected.eta !== null && (!bypassed || overrideReason) ? {
    requestId: request.id, destination: request.site.name, plannedLitres: request.outstanding,
    tankerId: selected.id, eta: selected.eta,
    override: bypassed && overrideReason ? { bypassedId: bypassed.id, reason: overrideReason } : undefined,
  } : undefined
  const success = confirmed && trip?.tankerId === confirmed.tankerId && trip.eta === confirmed.eta &&
    request.site.name === confirmed.destination && trip.plannedLitres === confirmed.plannedLitres
  useEffect(() => {
    if (!success) setConfirmed(undefined)
  }, [success])

  function openReview() {
    if (!draft) return
    setError("")
    activeReview.current = draft
    setReview(draft)
  }

  function cancel() {
    if (!review || activeReview.current !== review) return
    activeReview.current = null
    setReview(undefined)
  }

  async function confirm() {
    if (!review || activeReview.current !== review) return
    activeReview.current = null
    setSaving(true)
    try {
      const result = await onConfirm(review)
      if (result.ok) setConfirmed(review)
      else setError(result.message)
    } finally {
      setSaving(false)
      setReview(undefined)
    }
  }

  return (
    <div className="assignment" ref={comparison} tabIndex={-1}>
      <div aria-live="polite" aria-atomic="true" id="assignment-status" className="correction-status">{success &&
        <p className="inline-success flex items-center gap-2"><CheckCircle2 size={17} aria-hidden="true" />
          {confirmed.tankerId} assigned to {request.id}. ETA {clock(confirmed.eta)}.
        </p>}
      </div>
      {error && <p role="alert" tabIndex={-1} ref={warning} className="storage-notice"><AlertTriangle size={17} aria-hidden="true" />{error}</p>}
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
        {noMatch && <p className="storage-notice"><AlertTriangle size={17} aria-hidden="true" />{noMatch} {request.id} stays queued. Retry when capacity changes.</p>}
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
          <Button ref={reviewButton} onClick={openReview} disabled={!draft}>
            <Truck size={16} aria-hidden="true" /> Review assignment
          </Button>
        </div>}
      </>}
      <Dialog open={!!review} onOpenChange={(open) => { if (!open) cancel() }}>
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
              {review.override && <div><dt>Bypassing {review.override.bypassedId}</dt><dd>{review.override.reason}</dd></div>}
            </dl>
            <div className="dialog-actions">
              <Button variant="secondary" disabled={saving} onClick={cancel}>Cancel</Button>
              <Button loading={saving} onClick={confirm}>Confirm dispatch</Button>
            </div>
          </div>}
        </DialogContent>
      </Dialog>
    </div>
  )
}
