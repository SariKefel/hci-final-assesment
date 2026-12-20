import { CheckCircle2, Clock3, LockKeyhole, Pencil } from "lucide-react"
import { useCallback, useRef, useState } from "react"
import { Button } from "@/components/arc/button/button"
import { Drawer, DrawerContent, useDrawerItem } from "@/components/arc/drawer/drawer"
import { dispatchLock, type DemandInput, type RequestResult } from "@/domain/commands"
import type { Receipt, RequestRecord, Trip } from "@/domain/scenario"
import { age, litres, timestamp } from "@/lib/format"
import { Assignment, type AssignmentProps } from "./assignment"
import { deliveryHref } from "./delivery"
import { Badge } from "./record-ui"
import { RequestForm } from "./request-form"

export function RequestDetails({
  request,
  view,
  trips,
  receipts,
  onConfirm,
  activeOnly,
  onClose,
  onReturnFocus,
  onCorrect,
}: Omit<AssignmentProps, "request"> & {
  request?: RequestRecord
  trips: readonly Trip[]
  receipts: readonly Receipt[]
  onClose: () => void
  onReturnFocus: () => void
  onCorrect: (requestId: string, input: DemandInput) => Promise<RequestResult>
}) {
  const shown = useDrawerItem(request)
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState<string>()
  const [lastId, setLastId] = useState<string | undefined>(request?.id)
  const returningToTrip = useRef(false)
  const cancelAssignmentReview = useRef<(() => void) | null>(null)
  const setCancelAssignmentReview = useCallback((cancel: (() => void) | null) => {
    cancelAssignmentReview.current = cancel
  }, [])
  const editButton = useRef<HTMLButtonElement>(null)
  const bodyTop = useRef<HTMLDivElement>(null)

  if (request?.id !== lastId) {
    setLastId(request?.id)
    setEditing(false)
    setSaved(undefined)
  }

  const requestTrips = shown ? trips.filter(({ requestId }) => requestId === shown.id) : []
  const receiptsByTrip = new Map(receipts.map((receipt) => [receipt.tripId, receipt]))
  const deliveredTotal = shown?.delivered ?? 0

  function closeEditor() {
    setEditing(false)
    requestAnimationFrame(() => (editButton.current ?? bodyTop.current)?.focus())
  }

  return (
    <Drawer
      open={Boolean(request)}
      onOpenChange={(open) => {
        if (!open) {
          setEditing(false)
          setSaved(undefined)
          onClose()
        }
      }}
    >
      {shown && (
        <DrawerContent
          side="right"
          className="request-drawer"
          title={shown.site.name}
          description={`${shown.id} · ${shown.site.district} · ${litres(shown.outstanding)} remaining`}
          onOpenAutoFocus={(event) => {
            event.preventDefault()
            bodyTop.current?.focus()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (returningToTrip.current) {
              returningToTrip.current = false
              document.getElementById("delivery-title")?.focus()
            } else {
              onReturnFocus()
            }
          }}
          onEscapeKeyDown={(event) => {
            if (cancelAssignmentReview.current) {
              event.preventDefault()
              cancelAssignmentReview.current()
              return
            }
            if (editing) {
              event.preventDefault()
              closeEditor()
            }
          }}
        >
          <div ref={bodyTop} tabIndex={-1} className="sheet-body">
            <div className="sheet-badges">
              <span className="request-code">{shown.id}</span>
              <Badge state={shown.status} />
              <Badge state={shown.priority} />
            </div>

            <div role="status" aria-live="polite" aria-atomic="true" className="correction-status">
              {saved && (
                <p className="inline-success flex items-center gap-2">
                  <CheckCircle2 size={16} aria-hidden="true" />
                  {saved}
                </p>
              )}
            </div>

            {editing ? (
              <section aria-labelledby="correction-title">
                <h3 id="correction-title">Correct demand</h3>
                <p className="subtle form-intro">Change the delivery site or volume. The original request time stays the same.</p>
                <RequestForm
                  request={shown}
                  onCancel={closeEditor}
                  onSave={async (input) => {
                    const result = await onCorrect(shown.id, input)
                    if (!result.ok) return result.errors
                    setSaved(result.message)
                    closeEditor()
                  }}
                />
              </section>
            ) : (
              <>
                <dl className="detail-grid">
                  <div><dt>Requested</dt><dd>{litres(shown.requestedLitres)}</dd></div>
                  <div><dt>Delivered</dt><dd>{litres(deliveredTotal)}</dd></div>
                  <div><dt>Outstanding</dt><dd>{litres(shown.outstanding)}</dd></div>
                  <div><dt>Received</dt><dd>{timestamp(shown.createdAt)}</dd></div>
                  <div><dt>Age</dt><dd>{age(shown.ageMinutes)}</dd></div>
                </dl>

                {shown.priorityRank !== null && (
                  <section className="detail-note" aria-labelledby="rank-title">
                    <Clock3 size={18} aria-hidden="true" />
                    <div>
                      <h3 id="rank-title">Queue rank {shown.priorityRank}</h3>
                      <p>
                        {shown.priority === "critical"
                          ? "Critical sites come before standard requests."
                          : "Standard requests follow critical sites."} Within each priority, earlier receipt time comes first, followed by lowest request ID.
                      </p>
                    </div>
                  </section>
                )}

                <Assignment
                  key={`${shown.id}-${shown.outstanding}`}
                  request={shown}
                  view={view}
                  onConfirm={onConfirm}
                  activeOnly={activeOnly}
                  onCancelReviewRef={setCancelAssignmentReview}
                  onViewDelivery={() => {
                    returningToTrip.current = true
                    onClose()
                  }}
                />

                {requestTrips.length > 0 && (
                  <section className="history" aria-labelledby="trips-receipts-title">
                    <h3 id="trips-receipts-title">Trips and receipts</h3>
                    <ul className="trip-receipt-list">
                      {requestTrips.map((trip) => {
                        const tripReceipt = receiptsByTrip.get(trip.id)
                        return (
                          <li key={trip.id} className="trip-receipt-item">
                            <div className="trip-receipt-head">
                              <a
                                className="text-link"
                                href={deliveryHref(trip.id, activeOnly)}
                                onClick={() => {
                                  returningToTrip.current = true
                                  onClose()
                                }}
                              >
                                {trip.id} · {trip.tankerId}
                              </a>
                              <Badge state={trip.state} />
                            </div>
                            <p className="subtle">
                              Planned {litres(trip.plannedLitres)}
                              {tripReceipt
                                ? ` · Receipt ${litres(tripReceipt.litres)} (${timestamp(tripReceipt.confirmedAt)})`
                                : " · No receipt recorded"}
                            </p>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                )}

                {shown.hasDispatched ? (
                  <p className="lock-note">
                    <LockKeyhole size={16} aria-hidden="true" /> {dispatchLock}
                  </p>
                ) : (
                  <Button
                    ref={editButton}
                    type="button"
                    variant="secondary"
                    onClick={() => {
                      setSaved(undefined)
                      setEditing(true)
                      requestAnimationFrame(() => document.getElementById("demand-site")?.focus())
                    }}
                  >
                    <Pencil size={15} aria-hidden="true" /> Correct demand
                  </Button>
                )}

                <section className="history" aria-labelledby="history-title">
                  <h3 id="history-title">Request history</h3>
                  <ol>
                    {[...shown.history].reverse().map((event, index) => (
                      <li key={index}>
                        <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                        <p>{event.description}</p>
                      </li>
                    ))}
                  </ol>
                </section>
              </>
            )}
          </div>
        </DrawerContent>
      )}
    </Drawer>
  )
}
