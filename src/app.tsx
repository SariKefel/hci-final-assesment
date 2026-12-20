import { AlertTriangle, Clock3, FlaskConical, RotateCcw, ShieldAlert, Timer } from "lucide-react"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Alert } from "@/components/arc/alert/alert"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import Toast from "@/components/arc/toast/toast"
import { Analytics } from "@/components/analytics"
import { Assignment } from "@/components/assignment"
import { OperationsMap } from "@/components/operations-map"
import { OperationsRecords } from "@/components/operations-records"
import { Overview, type OpenRequest } from "@/components/overview"
import { RequestDetails } from "@/components/request-details"
import { RequestForm } from "@/components/request-form"
import { Requests } from "@/components/requests"
import { TankerDetails } from "@/components/tanker-details"
import { pages, TopbarNavControl, WorkspaceShell } from "@/components/workspace-nav"
import { districts, type District } from "@/domain/analytics"
import { advanceClock, advanceToTrip, correctRequest, createRequest } from "@/domain/commands"
import { confirmDispatch, type DispatchReview } from "@/domain/dispatch"
import { breakdownRestriction, confirmReplacement, triggerBreakdown, type ReplacementReview } from "@/domain/incidents"
import { resolveMapSelectedTrip, type MapSelection, type OperationsMapFilters } from "@/domain/operations-map"
import { confirmReceipt, type ReceiptReview } from "@/domain/receipts"
import { createDemoScenario, minute, selectOperations, type RequestRecord, type Scenario, type TankerRecord } from "@/domain/scenario"
import type { ScenarioStore } from "@/domain/store"
import { clock, date, litres } from "@/lib/format"

function subscribeToRoute(callback: () => void) {
  window.addEventListener("hashchange", callback)
  return () => window.removeEventListener("hashchange", callback)
}

const routeSnapshot = () => window.location.hash

function splitAnnouncement(text: string): { title: string; description?: string } {
  const splitAt = text.indexOf(". ")
  if (splitAt === -1) return { title: text }
  return { title: text.slice(0, splitAt + 1), description: text.slice(splitAt + 2) }
}

export function App({ store }: { store: ScenarioStore }) {
  const { scenario, sessionOnly } = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const view = selectOperations(scenario)
  const hash = useSyncExternalStore(subscribeToRoute, routeSnapshot)
  const [pageId, search] = hash.slice(1).split("?", 2)
  const page = pages.find(({ id }) => id === pageId) ?? pages[0]
  const params = new URLSearchParams(search)
  const filter = params.get("status")
  const rawDistrict = params.get("district")
  const districtFilter = districts.find((district) => district === rawDistrict) as District | undefined

  const [modal, setModal] = useState<"add" | "reset" | null>(null)
  const [selection, setSelection] = useState<{ id: string; route: string }>()
  const [tankerSelection, setTankerSelection] = useState<{ id: string; route: string }>()
  const [mapFilters, setMapFilters] = useState<OperationsMapFilters>({})
  const [mapSelection, setMapSelection] = useState<MapSelection>()
  const request = selection?.route === hash ? view.requests.find(({ id }) => id === selection.id) : undefined
  const tankerDrawer = tankerSelection?.route === hash ? view.tankers.find(({ id }) => id === tankerSelection.id) : undefined
  const [feedback, setFeedback] = useState<{ id: number; text: string }>()
  const trigger = useRef<HTMLElement | null>(null)
  const demoButton = useRef<HTMLButtonElement>(null)
  const resetting = useRef(false)
  const previousHash = useRef(hash)

  const selectedTrip = page.id === "deliveries"
    ? scenario.trips.find(({ id }) => id === params.get("trip"))
    : page.id === "map"
      ? resolveMapSelectedTrip(view, mapSelection)
      : undefined
  const fleetRequest = page.id === "fleet" && view.requests.find(({ id }) => id === params.get("request"))

  useEffect(() => {
    if (previousHash.current !== hash) {
      const previousParams = new URLSearchParams(previousHash.current.split("?")[1])
      previousHash.current = hash
      setSelection(undefined)
      setTankerSelection(undefined)
      const target = document.getElementById("delivery-title") ?? document.getElementById("incident-detail-title") ??
        document.getElementById(`trip-${previousParams.get("trip")}`) ?? document.getElementById(`incident-${previousParams.get("incident")}`)
      const heading = target ?? document.getElementById("page-title")
      // A closing modal restores focus once the workspace is available again.
      if (!heading?.closest('[aria-hidden="true"]')) heading?.focus()
    }
  }, [hash])

  const announce = (text: string) => setFeedback((previous) => ({ id: (previous?.id ?? 0) + 1, text }))

  const openRequest: OpenRequest = useCallback((record, origin) => {
    const currentHash = routeSnapshot()
    trigger.current = origin
    setTankerSelection(undefined)
    setSelection({ id: record.id, route: currentHash })
    if (currentHash.slice(1).split("?", 2)[0] === "map") {
      setMapSelection({ kind: "request", id: record.id })
    }
  }, [])

  const openTanker = useCallback((tanker: TankerRecord, origin: HTMLElement) => {
    trigger.current = origin
    setSelection(undefined)
    setTankerSelection({ id: tanker.id, route: routeSnapshot() })
    setMapSelection({ kind: "tanker", id: tanker.id })
  }, [])

  const inspectRequestFromTanker = useCallback((record: RequestRecord) => {
    setTankerSelection(undefined)
    setSelection({ id: record.id, route: routeSnapshot() })
    setMapSelection({ kind: "request", id: record.id })
  }, [])

  function returnFocus() {
    // Clearing or changing a filtered record can remove its original control.
    const target = trigger.current?.isConnected ? trigger.current : document.getElementById("page-title")
    target?.focus()
  }

  function runCommand<T extends { ok: true; scenario: Scenario } | { ok: false }>(command: (current: Scenario) => T) {
    return store.update((current) => {
      const value = command(current)
      return { scenario: value.ok ? value.scenario : current, value }
    })
  }

  const assign = async (review: DispatchReview) => {
    const result = await runCommand((current) => confirmDispatch(current, review))
    if (result.ok) {
      announce(`${review.tankerId} assigned to ${review.requestId}. ETA ${clock(review.eta)}.`)
    }
    return result
  }

  const selectedEta = selectedTrip?.state === "en route" ? selectedTrip.eta : null
  const breakdownUnavailable = breakdownRestriction(selectedTrip, scenario.incidents)
  const etaLabel = selectedTrip && selectedEta !== null
    ? `Advance to selected ETA (${selectedTrip.id} · ${clock(selectedEta)})`
    : selectedTrip ? `Advance to selected ETA (${selectedTrip.id} has no upcoming arrival)`
    : "Advance to selected ETA (select an en-route trip in Deliveries or Operations map)"

  async function advanceTime(target: "five minutes" | "selected ETA") {
    const result = await runCommand((current) => {
      if (target === "five minutes") return advanceClock(current, current.now + 5 * minute)
      if (!selectedTrip || selectedEta === null) return { ok: false, message: "Select an en-route trip in Deliveries or Operations map." } as const
      return advanceToTrip(current, selectedTrip.id, selectedEta)
    })
    if (!result.ok) return announce(result.message)
    const arrivals = result.scenario.trips.filter((trip) => trip.arrivedAt !== undefined && trip.arrivedAt > scenario.now)
    const notice = arrivals.length ? ` ${arrivals.map(({ id }) => id).join(", ")} arrived. Awaiting receipt.` : ""
    announce(`Simulation clock advanced to ${clock(result.scenario.now)}.${notice}`)
  }

  async function breakDown() {
    if (!selectedTrip || breakdownUnavailable) return
    const result = await runCommand((current) => triggerBreakdown(current, selectedTrip))
    announce(result.ok
      ? `${selectedTrip.id} is blocked. ${result.incident.failedTankerId} is out of service.`
      : result.message)
  }

  const replaceTanker = (review: ReplacementReview) => runCommand((current) => confirmReplacement(current, review))

  const recordReceipt = async (review: ReceiptReview) => {
    const result = await runCommand((current) => confirmReceipt(current, review))
    if (result.ok) announce(result.message)
    return result
  }

  async function reset() {
    if (resetting.current) return
    resetting.current = true
    try {
      await store.update(() => ({ scenario: createDemoScenario(), value: undefined }))
      trigger.current = null
      setSelection(undefined)
      setTankerSelection(undefined)
      setMapSelection(undefined)
      setMapFilters({})
      setModal(null)
      // Replace the current location so resetting also clears hash and URL table filters.
      window.history.replaceState(null, "", window.location.pathname)
      window.dispatchEvent(new PopStateEvent("popstate"))
      window.dispatchEvent(new HashChangeEvent("hashchange"))
      announce("Demo reset to 09:00 MYT.")
    } finally {
      resetting.current = false
    }
  }

  function restoreModalFocus(event: Event) {
    event.preventDefault()
    returnFocus()
  }

  const toastMessage = feedback ? splitAnnouncement(feedback.text) : undefined

  return (
    <>
      <a
        className="skip-link"
        href="#workspace"
        onClick={(event) => {
          event.preventDefault()
          document.getElementById("page-title")?.focus()
        }}
      >
        Skip to main content
      </a>

      <WorkspaceShell pageId={page.id} view={view}>
        <header className="topbar">
          <div className="topbar-left">
            <TopbarNavControl />
            <div className="sim-time" aria-label="Simulation date and time">
              <Clock3 size={16} aria-hidden="true" />
              <time dateTime={new Date(scenario.now).toISOString()}>
                <strong>{clock(scenario.now)}</strong>
                <span>{date(scenario.now)}</span>
              </time>
            </div>
          </div>
          <div className="top-actions">
            <a className="incident-count" href="#incidents?status=open" data-urgent={view.openIncidents.length > 0}>
              <ShieldAlert size={16} aria-hidden="true" />
              <span>
                {view.openIncidents.length} open {view.openIncidents.length === 1 ? "incident" : "incidents"}
              </span>
            </a>
            <DropdownMenu
              label="Demo controls"
              icon={<FlaskConical size={15} />}
              triggerRef={demoButton}
              items={[
                { label: "Advance 5 minutes", icon: <Timer size={16} />, onSelect: () => { void advanceTime("five minutes") } },
                {
                  label: etaLabel,
                  icon: <Clock3 size={16} />,
                  disabled: selectedEta === null,
                  onSelect: () => { void advanceTime("selected ETA") },
                },
                {
                  label: `Trigger breakdown (${breakdownUnavailable ?? selectedTrip?.id})`,
                  icon: <AlertTriangle size={16} />,
                  disabled: Boolean(breakdownUnavailable),
                  onSelect: () => { void breakDown() },
                },
                {
                  label: "Reset demo",
                  icon: <RotateCcw size={16} />,
                  destructive: true,
                  separatorBefore: true,
                  onSelect: () => { trigger.current = demoButton.current; setModal("reset") },
                },
              ]}
            />
          </div>
        </header>

        <main className={page.id === "map" ? "page-content page-content-map" : "page-content"}>
          {sessionOnly && (
            <div className="session-alert">
              <Alert tone="warning" title="Browser storage is unavailable">
                Changes are kept for this session only.
              </Alert>
            </div>
          )}
          {page.id === "overview" && <Overview view={view} onOpenRequest={openRequest} />}
          {page.id === "map" && (
            <OperationsMap
              view={view}
              filters={mapFilters}
              selected={mapSelection}
              onFiltersChange={setMapFilters}
              onOpenRequest={openRequest}
              onOpenTanker={openTanker}
            />
          )}
          {page.id === "requests" && (
            <Requests
              key={hash}
              requests={view.requests}
              initialStatus={filter === "queued" || filter === "outstanding" ? filter : undefined}
              initialDistrict={districtFilter}
              onOpenRequest={openRequest}
              onAdd={(origin) => { trigger.current = origin; setModal("add") }}
            />
          )}
          {fleetRequest ? (
            <>
              <div className="page-heading">
                <h1 id="page-title" tabIndex={-1}>Fleet</h1>
                <a className="text-link" href="#fleet">Browse fleet</a>
              </div>
              <section className="records-panel fleet-assignment">
                <div className="section-heading">
                  <h2>{fleetRequest.id} · {fleetRequest.site.name}</h2>
                  <strong>{litres(fleetRequest.outstanding)} remaining</strong>
                </div>
                <Assignment key={fleetRequest.id} request={fleetRequest} view={view} onConfirm={assign} inFleet />
              </section>
            </>
          ) : (page.id === "fleet" || page.id === "deliveries" || page.id === "incidents") && (
            <OperationsRecords
              selectedTrip={selectedTrip}
              page={page.id}
              selectedTanker={params.get("tanker")}
              selectedIncidentId={params.get("incident")}
              filter={filter}
              view={view}
              scenario={scenario}
              onOpenRequest={openRequest}
              onReplace={replaceTanker}
              onConfirmReceipt={recordReceipt}
            />
          )}
          {page.id === "analytics" && (
            <Analytics
              key={hash}
              scenario={scenario}
              initialDistrict={districtFilter}
              onOpenRequest={openRequest}
            />
          )}
        </main>
      </WorkspaceShell>

      <RequestDetails
        activeOnly={filter === "active"}
        view={view}
        trips={scenario.trips}
        receipts={scenario.receipts}
        onConfirm={assign}
        request={request}
        onClose={() => setSelection(undefined)}
        onReturnFocus={() => {
          if (routeSnapshot() === hash) returnFocus()
          else (document.getElementById("delivery-title") ?? document.getElementById("page-title"))?.focus()
        }}
        onCorrect={(requestId, input) => runCommand((current) => correctRequest(current, requestId, input))}
      />

      <TankerDetails
        tanker={tankerDrawer}
        view={view}
        incidents={scenario.incidents}
        onClose={() => setTankerSelection(undefined)}
        onReturnFocus={() => {
          if (routeSnapshot() === hash) returnFocus()
          else (document.getElementById("delivery-title") ?? document.getElementById("incident-detail-title") ?? document.getElementById("page-title"))?.focus()
        }}
        onInspectRequest={inspectRequestFromTanker}
      />

      <Dialog open={modal === "add"} onOpenChange={(open) => { if (!open) setModal(null) }}>
        <DialogContent
          title="Add water request"
          description="Choose a fictional site, its volume and priority."
          onCloseAutoFocus={restoreModalFocus}
        >
          <RequestForm
            onSave={async (input) => {
              const result = await runCommand((current) => createRequest(current, input))
              if (!result.ok) return result.errors
              setModal(null)
              announce(result.message)
            }}
            onCancel={() => setModal(null)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={modal === "reset"} onOpenChange={(open) => { if (!open) setModal(null) }}>
        <DialogContent
          title="Reset the simulation?"
          description="This clears local changes and restores the original requests, tankers, trip and clock."
          onCloseAutoFocus={restoreModalFocus}
        >
          <div className="dialog-actions">
            <Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="danger" type="button" onClick={reset}>Reset demo</Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="announcements">
        <Toast
          key={feedback?.id ?? 0}
          open={Boolean(toastMessage)}
          onOpenChange={(open) => { if (!open) setFeedback(undefined) }}
          title={toastMessage?.title ?? ""}
          description={toastMessage?.description}
          duration={5500}
        />
      </div>
    </>
  )
}
