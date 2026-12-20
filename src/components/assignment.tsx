import { AlertTriangle, ArrowUpRight, CheckCircle2, Truck } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { compareTankers, overrideReasons, type DispatchResult, type DispatchReview } from "@/domain/dispatch"
import type { Operations, RequestRecord } from "@/domain/scenario"
import { clock, litres } from "@/lib/format"
import { deliveryHref } from "./delivery"
import { Badge } from "./record-ui"
import { TankerOptions } from "./tanker-options"

export interface AssignmentProps {
  view: Operations
  request: RequestRecord
  activeOnly?: boolean
  onViewDelivery?: () => void
  onCancelReviewRef?: (cancel: (() => void) | null) => void
  onConfirm: (review: DispatchReview) => Promise<DispatchResult>
}

export function Assignment({ view, request, onConfirm, activeOnly, onViewDelivery, onCancelReviewRef, inFleet = false }: AssignmentProps & { inFleet?: boolean }) {
  const [tankerId, setTankerId] = useState("")
  const [reason, setReason] = useState("")
  const [review, setReview] = useState<DispatchReview>()
  const [error, setError] = useState("")
  const [confirmed, setConfirmed] = useState<DispatchReview>()
  const [saving, setSaving] = useState(false)
  const comparison = useRef<HTMLDivElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const deliveryLink = useRef<HTMLAnchorElement>(null)
  // The dialog keeps its old handlers during the exit animation. Consume each review only once.
  const activeReview = useRef<DispatchReview | null>(null)
  const { options, bypassed, noMatch } = compareTankers(view, request)
  const selected = options.find(({ tanker, restriction }) => tanker.id === tankerId && !restriction)?.tanker
  const trip = view.activeTrips.find((record) => record.requestId === request.id)
  const errorId = `assignment-error-${request.id}`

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

  useEffect(() => {
    onCancelReviewRef?.(review ? cancel : null)
    return () => onCancelReviewRef?.(null)
  }, [review, onCancelReviewRef])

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
      <div aria-live="polite" aria-atomic="true" id="assignment-status" className="correction-status">
        {success && (
          <p className="inline-success flex items-center gap-2">
            <CheckCircle2 size={17} aria-hidden="true" />
            {confirmed.tankerId} assigned to {request.id}. ETA {clock(confirmed.eta)}.
          </p>
        )}
      </div>
      {error && (
        <Alert id={errorId} tabIndex={-1} tone="danger" title="Assignment could not be confirmed">
          {error}
        </Alert>
      )}
      {trip && (
        <div className="trip-summary">
          <div>
            <strong>{trip.id} · {trip.tankerId}</strong>
            <div className="trip-summary-meta">
              {trip.state === "en route" && trip.eta !== null ? (
                <span className="subtle">ETA {clock(trip.eta)}</span>
              ) : (
                <Badge state={trip.state} />
              )}
            </div>
          </div>
          <a
            ref={deliveryLink}
            className="primary-link"
            href={deliveryHref(trip.id, activeOnly)}
            aria-describedby={success ? "assignment-status" : undefined}
            onClick={onViewDelivery}
          >
            View delivery <ArrowUpRight size={16} aria-hidden="true" />
          </a>
        </div>
      )}
      {request.status === "queued" && (
        <>
          <div className="comparison-heading">
            <div>
              <h3>Choose a tanker</h3>
              <p className="subtle">Eligible tankers appear first by arrival time.</p>
            </div>
            {!inFleet && (
              <a className="text-link" href={`#fleet?request=${request.id}`}>
                Open Fleet <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            )}
          </div>
          {noMatch && (
            <p className="storage-notice">
              <AlertTriangle size={17} aria-hidden="true" />
              <span>{noMatch} {request.id} stays queued. Retry when capacity changes.</span>
            </p>
          )}
          <TankerOptions
            options={options}
            label={`Tanker for ${request.id}`}
            name="tanker"
            selected={selected?.id}
            onSelect={(id) => { setTankerId(id); setError("") }}
          />
          {!noMatch && (
            <div className="assignment-actions">
              {bypassed && (
                <div className="form-field">
                  <label htmlFor="override">Reason for skipping {bypassed.id} · {bypassed.site.name} (rank 1)</label>
                  <select id="override" required value={reason} onChange={(event) => setReason(event.currentTarget.value)}>
                    <option value="">Choose a reason</option>
                    {overrideReasons.map((choice) => <option key={choice}>{choice}</option>)}
                  </select>
                </div>
              )}
              <Button ref={reviewButton} className="app-button" onClick={openReview} disabled={!draft}>
                <Truck size={16} aria-hidden="true" /> Review assignment
              </Button>
            </div>
          )}
        </>
      )}
      <Dialog open={!!review} onOpenChange={(open) => { if (!open) cancel() }}>
        <DialogContent
          title="Review assignment"
          description={review && `${review.requestId} · ${review.destination}`}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const button = reviewButton.current
            const alertEl = document.getElementById(errorId)
            const target = alertEl ?? deliveryLink.current ?? (button && !button.disabled ? button : comparison.current)
            target?.focus()
          }}
        >
          {review && (
            <div className="demand-form">
              <dl className="detail-grid">
                <div><dt>Tanker</dt><dd>{review.tankerId}</dd></div>
                <div><dt>Planned litres</dt><dd>{litres(review.plannedLitres)}</dd></div>
                <div><dt>Simulated ETA</dt><dd>{clock(review.eta)}</dd></div>
                {review.override && <div><dt>Bypassing {review.override.bypassedId}</dt><dd>{review.override.reason}</dd></div>}
              </dl>
              <div className="dialog-actions">
                <Button variant="secondary" disabled={saving} onClick={cancel}>Cancel</Button>
                <Button className="app-button" loading={saving} onClick={confirm}>Confirm dispatch</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
