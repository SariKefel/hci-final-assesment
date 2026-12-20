import { AlertTriangle, CheckCircle2, Truck, X } from "lucide-react"
import { useRef, useState } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { Tooltip } from "@/components/arc/tooltip/tooltip"
import { compareTankers } from "@/domain/dispatch"
import type { ReplacementResult, ReplacementReview } from "@/domain/incidents"
import type { Incident, Operations, RequestRecord } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import { TankerLink, TripLink } from "./delivery"
import { Badge } from "./record-ui"
import { TankerOptions } from "./tanker-options"

export function incidentHref(id: string, openOnly = false) {
  return `#incidents?${openOnly ? "status=open&" : ""}incident=${id}`
}

export function IncidentDetails({ incident, request, view, listHref, onConfirm }: {
  incident: Incident
  request: RequestRecord
  view: Operations
  listHref: string
  onConfirm: (review: ReplacementReview) => Promise<ReplacementResult>
}) {
  const [selectedId, setSelectedId] = useState<string>()
  const [review, setReview] = useState<ReplacementReview>()
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState("")
  // The closing animation retains the old dialog handlers until it unmounts.
  const activeReview = useRef<ReplacementReview | null>(null)
  const confirmedReview = useRef<ReplacementReview | null>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const open = incident.resolvedAt === null
  const trip = view.activeTrips.find(({ id }) => id === incident.tripId)
  const canReplace = open && trip?.state === "blocked" && trip.tankerId === incident.failedTankerId && request.outstanding > 0
  const { options, noMatch } = compareTankers(view, request)
  const selected = options.find(({ tanker, restriction }) => tanker.id === selectedId && !restriction)?.tanker
  const context = `${request.id} · ${request.site.name}`
  const errorId = `incident-error-${incident.id}`

  function openReview() {
    if (selected?.eta == null) return
    const draft = {
      incidentId: incident.id, instanceId: incident.instanceId, tankerId: selected.id,
      eta: selected.eta, plannedLitres: request.outstanding,
    }
    setError("")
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
      const result = await onConfirm(review)
      if (result.ok) confirmedReview.current = review
      else setError(result.message)
    } finally {
      setReview(undefined)
      setSaving(false)
    }
  }

  return (
    <section className="records-panel" aria-labelledby="incident-detail-title">
      <div className="section-heading">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 id="incident-detail-title" ref={title} tabIndex={-1}>Incident {incident.id}</h2>
            <Badge state={open ? "open" : "resolved"} />
          </div>
          <p>{context} · {litres(request.outstanding)} remaining</p>
        </div>
        <Tooltip content="Close incident details">
          <a className="row-action" href={listHref} aria-label="Close incident details">
            <X size={18} aria-hidden="true" />
          </a>
        </Tooltip>
      </div>
      <div className="incident-detail-body">
        <div role="status" aria-live="polite" aria-atomic="true" className="correction-status">
          {notice && (
            <p className="inline-success flex items-center gap-2">
              <CheckCircle2 size={17} aria-hidden="true" />
              {notice}
            </p>
          )}
        </div>
        <dl className="detail-grid">
          <div><dt>Reason</dt><dd>{incident.reason}</dd></div>
          <div><dt>Opened</dt><dd>{timestamp(incident.openedAt)}</dd></div>
          <div><dt>Affected trip</dt><dd><TripLink id={incident.tripId} /></dd></div>
          <div><dt>Failed tanker</dt><dd><TankerLink id={incident.failedTankerId} /></dd></div>
          <div><dt>Previous ETA</dt><dd>{incident.previousEta == null ? "Unavailable" : clock(incident.previousEta)}</dd></div>
          {incident.resolvedAt !== null && <div><dt>Resolved</dt><dd>{timestamp(incident.resolvedAt)}</dd></div>}
          {incident.replacement && (
            <>
              <div><dt>Replacement tanker</dt><dd><TankerLink id={incident.replacement.tankerId} /></dd></div>
              <div><dt>Revised ETA</dt><dd>{clock(incident.replacement.eta)}</dd></div>
            </>
          )}
        </dl>
        {error && (
          <Alert id={errorId} tabIndex={-1} tone="danger" title="Replacement could not be confirmed">
            {error}
          </Alert>
        )}
        {canReplace && (
          <div className="assignment">
            <div className="comparison-heading">
              <div>
                <h3>Choose a replacement</h3>
                <p className="subtle">The tanker must carry the full balance. Eligible tankers appear first by arrival time.</p>
              </div>
            </div>
            {noMatch && (
              <p className="storage-notice">
                <AlertTriangle size={17} aria-hidden="true" />
                <span>{noMatch} {incident.tripId} stays blocked. Retry when capacity changes.</span>
              </p>
            )}
            <TankerOptions
              options={options}
              label={`Replacement for ${incident.tripId}`}
              name="replacement-tanker"
              selected={selected?.id}
              currentTripId={incident.tripId}
              onSelect={(id) => { setSelectedId(id); setError("") }}
            />
            {!noMatch && (
              <div className="assignment-actions">
                <Button ref={reviewButton} className="app-button" disabled={selected?.eta == null} onClick={openReview}>
                  <Truck size={16} aria-hidden="true" /> Review replacement
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
      <Dialog open={!!review} onOpenChange={(next) => { if (!next) cancelReview() }}>
        <DialogContent
          title="Review replacement"
          description={context}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const button = reviewButton.current
            const alertEl = document.getElementById(errorId)
            const target = alertEl ?? (button && !button.disabled ? button : title.current)
            target?.focus()
            const confirmed = confirmedReview.current
            if (confirmed) {
              confirmedReview.current = null
              setNotice(`${confirmed.tankerId} assigned to ${request.id}. New arrival ${clock(confirmed.eta)}.`)
            }
          }}
        >
          {review && (
            <div className="demand-form">
              <dl className="detail-grid">
                <div><dt>Trip</dt><dd>{incident.tripId}</dd></div>
                <div><dt>Replacement tanker</dt><dd>{review.tankerId}</dd></div>
                <div><dt>Remaining volume</dt><dd>{litres(review.plannedLitres)}</dd></div>
                <div><dt>Revised ETA</dt><dd>{clock(review.eta)}</dd></div>
              </dl>
              <div className="dialog-actions">
                <Button variant="secondary" disabled={saving} onClick={cancelReview}>Cancel</Button>
                <Button className="app-button" loading={saving} onClick={confirm}>Confirm replacement</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}
