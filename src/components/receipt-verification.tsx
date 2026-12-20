import { ClipboardCheck } from "lucide-react"
import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Input } from "@/components/arc/input/input"
import { validateReceiptLitres, type ReceiptResult, type ReceiptReview } from "@/domain/receipts"
import type { RequestRecord, Trip } from "@/domain/scenario"
import { litres, number } from "@/lib/format"

export function ReceiptVerificationForm({
  trip,
  request,
  canVerify = true,
  onConfirmReceipt,
  onConfirmed,
  focusAfterConfirmRef,
  headingId,
}: {
  trip: Trip
  request: RequestRecord
  canVerify?: boolean
  onConfirmReceipt: (review: ReceiptReview) => Promise<ReceiptResult>
  onConfirmed?: (message: string) => void
  focusAfterConfirmRef?: RefObject<HTMLElement | null>
  headingId?: string
}) {
  const [rawLitres, setRawLitres] = useState("")
  const [fieldError, setFieldError] = useState("")
  const [errorCount, setErrorCount] = useState(0)
  const [confirmError, setConfirmError] = useState("")
  const [review, setReview] = useState<ReceiptReview>()
  const [saving, setSaving] = useState(false)
  // The closing animation retains the old dialog handlers until it unmounts.
  const activeReview = useRef<ReceiptReview | null>(null)
  const confirmedMessage = useRef<string | null>(null)
  const litresInput = useRef<HTMLInputElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (fieldError) litresInput.current?.focus()
  }, [fieldError, errorCount])

  const context = `${request.id} · ${request.site.name}`
  const titleId = headingId ?? `verify-delivery-title-${trip.id}`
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
    <>
      {confirmError && (
        <Alert id={confirmErrorId} tabIndex={-1} tone="danger" title="Receipt could not be confirmed">
          {confirmError}
        </Alert>
      )}

      {canVerify && (
        <section className="receipt-panel" aria-labelledby={titleId}>
          <h3 id={titleId}>Verify delivery</h3>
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

      <Dialog open={!!review} onOpenChange={(open) => { if (!open) cancelReview() }}>
        <DialogContent
          title="Review delivery receipt"
          description={context}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const alertEl = document.getElementById(confirmErrorId)
            const button = reviewButton.current
            const fallback = focusAfterConfirmRef?.current ?? document.getElementById("page-title")
            const target = alertEl ?? (confirmedMessage.current ? fallback : button ?? fallback)
            target?.focus()
            if (confirmedMessage.current) {
              const message = confirmedMessage.current
              confirmedMessage.current = null
              onConfirmed?.(message)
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
    </>
  )
}
