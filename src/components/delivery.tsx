import { AlertTriangle, CheckCircle2, ClipboardCheck, X } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Input } from "@/components/arc/input/input"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { validateReceiptLitres, type ReceiptResult, type ReceiptReview } from "@/domain/receipts"
import type { Receipt, RequestRecord, Trip } from "@/domain/scenario"
import { clock, litres, number, timestamp } from "@/lib/format"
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
  const [rawLitres, setRawLitres] = useState("")
  const [fieldError, setFieldError] = useState("")
  const [errorCount, setErrorCount] = useState(0)
  const [confirmError, setConfirmError] = useState("")
  const [review, setReview] = useState<ReceiptReview>()
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")
  // The closing animation retains the old dialog handlers until it unmounts.
  const activeReview = useRef<ReceiptReview | null>(null)
  const confirmedMessage = useRef<string | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const litresInput = useRef<HTMLInputElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (fieldError) litresInput.current?.focus()
  }, [fieldError, errorCount])

  const context = `${request.id} · ${request.site.name}`
  const canVerify = trip.state === "awaiting receipt" && !receipt
  const fieldErrorId = `receipt-litres-error-${trip.id}`
  const confirmErrorId = `receipt-confirm-error-${trip.id}`

  function handleReviewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setConfirmError("")
    const validation = validateReceiptLitres(rawLitres, trip.plannedLitres)
    if (!validation.ok) {
      setFieldError(validation.error)
      setErrorCount((count) => count + 1)
      return
    }
    setFieldError("")
    const draft: ReceiptReview = {
      tripId: trip.id,
      instanceId: trip.instanceId,
      requestId: trip.requestId,
      tankerId: trip.tankerId,
      plannedLitres: trip.plannedLitres,
      deliveredLitres: validation.litres,
    }
    activeReview.current = draft
    setReview(draft)
  }

  function cancelReview() {
    if (!review || activeReview.current !== review) return
    activeReview.current = null
    setReview(undefined)
  }

  async function confirm() {
    if (!review || activeReview.current !== review) return
    activeReview.current = null
    setSaving(true)
    try {
      const result = await onConfirmReceipt(review)
      if (result.ok) {
        confirmedMessage.current = result.message
        setRawLitres("")
        setFieldError("")
        setConfirmError("")
      } else {
        setConfirmError(result.message)
      }
    } finally {
      setReview(undefined)
      setSaving(false)
    }
  }

  const projectedRemaining = review ? Math.max(0, request.outstanding - review.deliveredLitres) : 0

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

          {confirmError && (
            <Alert id={confirmErrorId} tabIndex={-1} tone="danger" title="Receipt could not be confirmed">
              {confirmError}
            </Alert>
          )}

          {canVerify && (
            <section className="receipt-panel" aria-labelledby="verify-delivery-title">
              <h3 id="verify-delivery-title">Verify delivery</h3>
              <p className="subtle">
                Enter the actual whole litres received (up to {litres(trip.plannedLitres)}). Any shortfall stays queued for {request.id}.
              </p>
              <form className="demand-form" onSubmit={handleReviewSubmit} noValidate>
                <div className="form-field">
                  <Input
                    ref={litresInput}
                    id={`receipt-litres-${trip.id}`}
                    name="deliveredLitres"
                    label="Delivered litres"
                    inputMode="numeric"
                    placeholder={`1 to ${number(trip.plannedLitres)}`}
                    value={rawLitres}
                    onChange={(event) => {
                      setRawLitres(event.currentTarget.value)
                      if (fieldError) setFieldError("")
                      if (confirmError) setConfirmError("")
                    }}
                    description={`Planned volume: ${litres(trip.plannedLitres)}.`}
                    aria-invalid={fieldError ? true : undefined}
                    aria-describedby={fieldError ? fieldErrorId : undefined}
                    required
                  />
                  {fieldError && (
                    <p className="field-error" id={fieldErrorId} role="alert">{fieldError}</p>
                  )}
                </div>
                <div className="assignment-actions">
                  <Button ref={reviewButton} type="submit" className="app-button">
                    <ClipboardCheck size={16} aria-hidden="true" /> Review receipt
                  </Button>
                </div>
              </form>
            </section>
          )}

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

      <Dialog open={!!review} onOpenChange={(open) => { if (!open) cancelReview() }}>
        <DialogContent
          title="Review delivery receipt"
          description={context}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const alertEl = document.getElementById(confirmErrorId)
            const button = reviewButton.current
            const target = alertEl ?? (confirmedMessage.current ? title.current : button ?? title.current)
            target?.focus()
            if (confirmedMessage.current) {
              setNotice(confirmedMessage.current)
              confirmedMessage.current = null
            }
          }}
        >
          {review && (
            <div className="demand-form">
              <dl className="detail-grid">
                <div><dt>Trip</dt><dd>{review.tripId}</dd></div>
                <div><dt>Tanker</dt><dd>{review.tankerId}</dd></div>
                <div><dt>Planned volume</dt><dd>{litres(review.plannedLitres)}</dd></div>
                <div><dt>Delivered litres</dt><dd>{litres(review.deliveredLitres)}</dd></div>
                <div>
                  <dt>Remaining after receipt</dt>
                  <dd>
                    {projectedRemaining > 0
                      ? `${litres(projectedRemaining)} (returns to queue)`
                      : "0 L (request closes)"}
                  </dd>
                </div>
              </dl>
              <p className="subtle">
                Recording this receipt completes {review.tripId}, releases {review.tankerId} and cannot be edited later.
              </p>
              <div className="dialog-actions">
                <Button type="button" variant="secondary" disabled={saving} onClick={cancelReview}>Cancel</Button>
                <Button type="button" className="app-button" loading={saving} onClick={confirm}>Confirm receipt</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
