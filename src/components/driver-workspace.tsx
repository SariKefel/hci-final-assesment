import { AlertTriangle, ArrowRight, CheckCircle2, Clock3, MapPin, ShieldAlert, Truck, Waypoints } from "lucide-react"
import { Kpi } from "panelui-web/kpi"
import { useRef, useState } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import type { ArrivalResult } from "@/domain/commands"
import type { DriverView } from "@/domain/roles"
import type { Incident, Scenario, TankerRecord, Trip } from "@/domain/scenario"
import { clock, litres, timestamp } from "@/lib/format"
import { Badge, EmptyRecords, FilterSelect } from "./record-ui"
import type { DriverPageId } from "./workspace-nav"

type BreakdownResult =
  | { ok: false; message: string }
  | { ok: true; scenario: Scenario; incident: Incident }

export function DriverWorkspace({
  page,
  driverView,
  tankers,
  selectedTankerId,
  now,
  onSelectTanker,
  onReportBreakdown,
  onReportArrival,
}: {
  page: DriverPageId
  driverView: DriverView
  tankers: readonly TankerRecord[]
  selectedTankerId: string
  now: number
  onSelectTanker: (tankerId: string) => void
  onReportBreakdown: (trip: Trip) => Promise<BreakdownResult>
  onReportArrival: (trip: Trip) => Promise<ArrivalResult>
}) {
  const { tanker, activeTrip, destination, openIncident, relatedIncidents, trips } = driverView
  const [confirmAction, setConfirmAction] = useState<"arrival" | "breakdown" | null>(null)
  const [actionError, setActionError] = useState("")
  const [notice, setNotice] = useState("")
  const [saving, setSaving] = useState(false)
  const activeDialog = useRef<"arrival" | "breakdown" | null>(null)
  const lastAction = useRef<"arrival" | "breakdown" | null>(null)
  const pendingNotice = useRef<string | null>(null)
  const arrivalButton = useRef<HTMLButtonElement>(null)
  const breakdownButton = useRef<HTMLButtonElement>(null)
  const errorId = `driver-action-error-${tanker.id}`

  function openConfirmation(action: "arrival" | "breakdown") {
    setActionError("")
    activeDialog.current = action
    lastAction.current = action
    setConfirmAction(action)
  }

  function closeConfirmation() {
    if (!confirmAction || activeDialog.current !== confirmAction) return
    activeDialog.current = null
    setConfirmAction(null)
  }

  async function submitAction() {
    if (!confirmAction || activeDialog.current !== confirmAction || !activeTrip) return
    const action = confirmAction
    activeDialog.current = null
    setSaving(true)
    try {
      if (action === "arrival") {
        const result = await onReportArrival(activeTrip)
        if (result.ok) {
          pendingNotice.current = result.message
          setActionError("")
        } else {
          setActionError(result.message)
        }
      } else {
        const result = await onReportBreakdown(activeTrip)
        if (result.ok) {
          pendingNotice.current = `${activeTrip.id} marked blocked (${result.incident.id}). ${result.incident.failedTankerId} is now out of service.`
          setActionError("")
        } else {
          setActionError(result.message)
        }
      }
    } finally {
      setConfirmAction(null)
      setSaving(false)
    }
  }

  const statusTone = tanker.status === "available"
    ? "success" as const
    : tanker.status === "assigned"
      ? (activeTrip?.state === "blocked" ? "destructive" as const : "info" as const)
      : "warning" as const

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 id="page-title" tabIndex={-1}>
            {page === "driver-assignment" ? "My assignment" : "Trip timeline"}
          </h1>
          <p>
            Simulated driver view for fictional tanker {tanker.id}. Report trip arrival or a breakdown on an en-route trip.
          </p>
        </div>
        <div className="role-selector-bar">
          <FilterSelect
            label="Vehicle"
            leadingIcon={<Truck size={15} aria-hidden="true" />}
            value={selectedTankerId}
            onChange={(event) => {
              setActionError("")
              setNotice("")
              onSelectTanker(event.currentTarget.value)
            }}
          >
            {tankers.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} · {litres(item.capacity)} · {item.status}
              </option>
            ))}
          </FilterSelect>
        </div>
      </div>

      {notice && (
        <div role="status" aria-live="polite" aria-atomic="true" className="role-status-banner">
          <p className="inline-success flex items-center gap-2">
            <CheckCircle2 size={17} aria-hidden="true" />
            {notice}
          </p>
        </div>
      )}

      {page === "driver-assignment" ? (
        <>
          <section className="metric-grid" aria-label={`Tanker ${tanker.id} status summary`}>
            <Kpi className="metric" color={statusTone}>
              <Kpi.Header className="metric-header">
                <span className="metric-icon" data-tone={statusTone}>
                  <Truck aria-hidden="true" size={18} strokeWidth={1.85} />
                </span>
                <Badge state={tanker.status} />
              </Kpi.Header>
              <Kpi.Title className="metric-label">Vehicle</Kpi.Title>
              <Kpi.Value className="metric-value">{tanker.id}</Kpi.Value>
              <p className="metric-note">{litres(tanker.capacity)} capacity</p>
            </Kpi>

            <Kpi className="metric" color="primary">
              <Kpi.Header className="metric-header">
                <span className="metric-icon" data-tone="primary">
                  <MapPin aria-hidden="true" size={18} strokeWidth={1.85} />
                </span>
              </Kpi.Header>
              <Kpi.Title className="metric-label">Current location</Kpi.Title>
              <Kpi.Value className="metric-value metric-value-compact">{tanker.position}</Kpi.Value>
              <p className="metric-note">
                {tanker.travelMinutes !== null ? `${tanker.travelMinutes} min simulated travel time` : "Not in active service"}
              </p>
            </Kpi>

            <Kpi className="metric" color={activeTrip?.state === "blocked" ? "destructive" : "info"}>
              <Kpi.Header className="metric-header">
                <span className="metric-icon" data-tone={activeTrip?.state === "blocked" ? "destructive" : "info"}>
                  <Waypoints aria-hidden="true" size={18} strokeWidth={1.85} />
                </span>
                {activeTrip && <Badge state={activeTrip.state} />}
              </Kpi.Header>
              <Kpi.Title className="metric-label">Active trip</Kpi.Title>
              <Kpi.Value className="metric-value">{activeTrip ? activeTrip.id : "None"}</Kpi.Value>
              <p className="metric-note">
                {destination ? `${destination.site.name} · ${destination.id}` : "No active dispatch"}
              </p>
            </Kpi>

            <Kpi className="metric" color="primary">
              <Kpi.Header className="metric-header">
                <span className="metric-icon" data-tone="primary">
                  <Clock3 aria-hidden="true" size={18} strokeWidth={1.85} />
                </span>
              </Kpi.Header>
              <Kpi.Title className="metric-label">
                {activeTrip?.arrivedAt !== undefined ? "Arrived" : "Scheduled ETA"}
              </Kpi.Title>
              <Kpi.Value className="metric-value metric-value-compact">
                {activeTrip?.arrivedAt !== undefined
                  ? clock(activeTrip.arrivedAt)
                  : activeTrip?.eta != null
                    ? clock(activeTrip.eta)
                    : "Unavailable"}
              </Kpi.Value>
              <p className="metric-note">
                {activeTrip ? `${litres(activeTrip.plannedLitres)} planned` : "Assigned when dispatched"}
              </p>
            </Kpi>
          </section>

          {actionError && (
            <div className="role-alert-wrap">
              <Alert id={errorId} tabIndex={-1} tone="danger" title="Trip update could not be saved">
                {actionError}
              </Alert>
            </div>
          )}

          {activeTrip && destination ? (
            <section className="records-panel driver-assignment-panel" aria-labelledby="driver-trip-title">
              <div className="section-heading">
                <div>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 id="driver-trip-title">Trip {activeTrip.id} · {destination.site.name}</h2>
                    <Badge state={activeTrip.state} />
                  </div>
                  <p>
                    {destination.id} · {destination.site.district} · {litres(activeTrip.plannedLitres)} planned
                  </p>
                </div>
                <a className="text-link" href="#driver-timeline">
                  View trip timeline <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>

              <div className="delivery-body">
                <div className="delivery-column">
                  <dl className="detail-grid">
                    <div><dt>Destination</dt><dd>{destination.site.name} ({destination.site.district})</dd></div>
                    <div><dt>Request ID</dt><dd>{destination.id}</dd></div>
                    <div><dt>Planned volume</dt><dd>{litres(activeTrip.plannedLitres)}</dd></div>
                    <div><dt>Remaining site balance</dt><dd>{litres(destination.outstanding)}</dd></div>
                    <div><dt>ETA</dt><dd>{activeTrip.eta === null ? "Unavailable" : clock(activeTrip.eta)}</dd></div>
                    {activeTrip.arrivedAt !== undefined && (
                      <div><dt>Arrived at</dt><dd>{clock(activeTrip.arrivedAt)}</dd></div>
                    )}
                  </dl>

                  {activeTrip.state === "en route" && (
                    <section className="driver-actions-panel" aria-labelledby="driver-actions-title">
                      <h3 id="driver-actions-title">Trip updates</h3>
                      <p className="subtle">
                        Report arrival when {tanker.id} reaches {destination.site.name}, or report a breakdown so dispatch can arrange a replacement tanker.
                      </p>
                      <div className="driver-action-row">
                        <Button
                          ref={arrivalButton}
                          type="button"
                          className="app-button"
                          disabled={!driverView.canReportArrival}
                          onClick={() => openConfirmation("arrival")}
                        >
                          <CheckCircle2 size={16} aria-hidden="true" /> Report arrival
                        </Button>
                        <Button
                          ref={breakdownButton}
                          type="button"
                          variant="danger"
                          disabled={!driverView.canReportBreakdown}
                          onClick={() => openConfirmation("breakdown")}
                        >
                          <AlertTriangle size={16} aria-hidden="true" /> Report breakdown
                        </Button>
                      </div>
                      {!driverView.canReportBreakdown && driverView.breakdownBlockedReason && (
                        <p className="subtle">
                          Breakdown reporting unavailable: {driverView.breakdownBlockedReason}.
                        </p>
                      )}
                    </section>
                  )}

                  {activeTrip.state === "blocked" && (
                    <Alert tone="danger" title={`Trip ${activeTrip.id} is blocked`}>
                      {openIncident
                        ? `Incident ${openIncident.id} opened at ${clock(openIncident.openedAt)} (${openIncident.reason}). ${tanker.id} is out of service while the coordinator assigns a replacement tanker.`
                        : `${tanker.id} is out of service while the coordinator arranges a replacement tanker.`}
                    </Alert>
                  )}

                  {activeTrip.state === "awaiting receipt" && (
                    <Alert tone="info" title="Arrival reported · awaiting receipt">
                      Arrival was recorded at {activeTrip.arrivedAt !== undefined ? clock(activeTrip.arrivedAt) : clock(now)}.
                      Delivery verification is completed by the site representative or coordinator; drivers cannot edit receipts.
                    </Alert>
                  )}
                </div>

                <div className="history">
                  <h3>Recent trip events</h3>
                  <ol>
                    {activeTrip.history.map((event, index) => (
                      <li key={index}>
                        <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                        <p>{event.description}</p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>
          ) : tanker.status === "available" ? (
            <section className="records-panel" aria-labelledby="staging-title">
              <div className="section-heading">
                <div>
                  <h2 id="staging-title">Standing by at {tanker.position}</h2>
                  <p>No active trip assigned to {tanker.id}.</p>
                </div>
                <Badge state="available" />
              </div>
              <div className="detail-note">
                <MapPin size={18} aria-hidden="true" />
                <div>
                  <h3>Ready for dispatch</h3>
                  <p>
                    {tanker.id} is staged at {tanker.position} with {litres(tanker.capacity)} capacity and a {tanker.travelMinutes}-minute simulated travel time.
                    Assignments are issued from the Coordinator workspace.
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <section className="records-panel" aria-labelledby="driver-maintenance-title">
              <div className="section-heading">
                <div>
                  <h2 id="driver-maintenance-title">Out of service · {tanker.position}</h2>
                  <p>{tanker.id} is unavailable for dispatch in this simulation.</p>
                </div>
                <Badge state="out of service" />
              </div>
              <div className="detail-note">
                <ShieldAlert size={18} aria-hidden="true" />
                <div>
                  <h3>Maintenance hold</h3>
                  <p>
                    {tanker.id} is stationed at {tanker.position} ({litres(tanker.capacity)} capacity) and cannot accept or update active trips.
                  </p>
                </div>
              </div>
              {relatedIncidents.length > 0 && (
                <div className="driver-incidents">
                  <h3>Related breakdown incidents</h3>
                  <ul>
                    {relatedIncidents.map((incident) => (
                      <li key={incident.id} className="trip-receipt-item">
                        <div className="trip-receipt-head">
                          <strong>{incident.id} · Trip {incident.tripId}</strong>
                          <Badge state={incident.resolvedAt === null ? "open" : "resolved"} />
                        </div>
                        <p className="subtle">
                          {incident.reason} · Opened {timestamp(incident.openedAt)}
                          {incident.replacement
                            ? ` · Replaced by ${incident.replacement.tankerId} (ETA ${clock(incident.replacement.eta)})`
                            : " · Awaiting replacement from dispatch"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </>
      ) : (
        <section className="records-panel" aria-labelledby="driver-timeline-heading">
          <div className="section-heading">
            <div>
              <h2 id="driver-timeline-heading">Trip timeline for {tanker.id}</h2>
              <p>Read-only route, destination and status history for this vehicle.</p>
            </div>
            <a className="text-link" href="#driver-assignment">
              Back to assignment <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
          {trips.length === 0 ? (
            <EmptyRecords
              icon={<Waypoints size={22} strokeWidth={1.7} />}
              title={`No trips recorded for ${tanker.id}`}
              description={`Assigned deliveries and simulated trip updates for ${tanker.id} will appear here.`}
            />
          ) : (
            <div className="role-card-stack">
              {trips.map(({ trip, destination: tripDest, receipt, incident }) => (
                <article key={trip.id} className="role-subcard" aria-label={`Trip ${trip.id}`}>
                  <div className="section-heading">
                    <div>
                      <div className="flex flex-wrap items-center gap-3">
                        <h3>{trip.id} · {tripDest ? `${tripDest.site.name} (${tripDest.id})` : trip.requestId}</h3>
                        <Badge state={trip.state} />
                      </div>
                      <p className="subtle">
                        Planned {litres(trip.plannedLitres)}
                        {receipt ? ` · Receipt ${litres(receipt.litres)} (${timestamp(receipt.confirmedAt)})` : ""}
                        {trip.eta !== null ? ` · ETA ${clock(trip.eta)}` : ""}
                        {incident && incident.failedTankerId === tanker.id && trip.tankerId !== tanker.id
                          ? ` · Replaced by ${trip.tankerId}`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="history">
                    <ol>
                      {trip.history.map((event, index) => (
                        <li key={index}>
                          <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                          <p>{event.description}</p>
                        </li>
                      ))}
                    </ol>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      <Dialog open={confirmAction !== null} onOpenChange={(open) => { if (!open) closeConfirmation() }}>
        <DialogContent
          title={confirmAction === "breakdown" ? "Report tanker breakdown?" : "Confirm trip arrival?"}
          description={activeTrip && destination ? `${activeTrip.id} · ${tanker.id} · ${destination.site.name}` : undefined}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            const alertEl = document.getElementById(errorId)
            const triggerBtn = lastAction.current === "breakdown" ? breakdownButton.current : arrivalButton.current
            const fallback = document.getElementById("page-title")
            const target = alertEl ?? (pendingNotice.current ? fallback : triggerBtn?.isConnected ? triggerBtn : fallback)
            target?.focus()
            if (pendingNotice.current) {
              const message = pendingNotice.current
              pendingNotice.current = null
              setNotice(message)
            }
          }}
        >
          {activeTrip && destination && (
            <div className="demand-form">
              <dl className="detail-grid">
                <div><dt>Trip</dt><dd>{activeTrip.id}</dd></div>
                <div><dt>Vehicle</dt><dd>{tanker.id}</dd></div>
                <div><dt>Destination</dt><dd>{destination.site.name} · {destination.id}</dd></div>
                <div><dt>Planned volume</dt><dd>{litres(activeTrip.plannedLitres)}</dd></div>
                <div>
                  <dt>{confirmAction === "breakdown" ? "Current ETA" : "Arrival time"}</dt>
                  <dd>{confirmAction === "breakdown" ? (activeTrip.eta !== null ? clock(activeTrip.eta) : "Unavailable") : clock(now)}</dd>
                </div>
              </dl>
              <p className="subtle">
                {confirmAction === "breakdown"
                  ? `This marks ${activeTrip.id} as blocked, moves ${tanker.id} out of service and opens an incident immediately in Coordinator views.`
                  : `This updates ${activeTrip.id} to awaiting receipt at ${clock(now)}. Outstanding litres stay unchanged until delivery verification is confirmed.`}
              </p>
              <div className="dialog-actions">
                <Button type="button" variant="secondary" disabled={saving} onClick={closeConfirmation}>Cancel</Button>
                <Button
                  type="button"
                  variant={confirmAction === "breakdown" ? "danger" : "primary"}
                  className={confirmAction === "breakdown" ? undefined : "app-button"}
                  loading={saving}
                  onClick={submitAction}
                >
                  {confirmAction === "breakdown" ? "Confirm breakdown" : "Confirm arrival"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
