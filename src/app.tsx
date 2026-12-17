import * as Menu from "@radix-ui/react-dropdown-menu"
import { AlertTriangle, ChevronDown, ClipboardList, Clock3, Droplets, FlaskConical, LayoutGrid, RotateCcw, ShieldAlert, Timer, Truck, Waypoints } from "lucide-react"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { OperationsRecords } from "@/components/operations-records"
import { Overview, type OpenRequest } from "@/components/overview"
import { RequestDetails } from "@/components/request-details"
import { RequestForm } from "@/components/request-form"
import { Requests } from "@/components/requests"
import { advanceClock, correctRequest, createRequest, type NewRequestInput, type DemandInput } from "@/domain/commands"
import { createDemoScenario, minute, selectOperations, type Scenario } from "@/domain/scenario"
import type { ScenarioStore } from "@/domain/store"
import { clock, date } from "@/lib/format"

const pages = [
  { id: "overview", label: "Overview", Icon: LayoutGrid },
  { id: "requests", label: "Water requests", Icon: ClipboardList },
  { id: "fleet", label: "Fleet", Icon: Truck },
  { id: "deliveries", label: "Deliveries", Icon: Waypoints },
  { id: "incidents", label: "Incidents", Icon: ShieldAlert },
] as const

function subscribeToRoute(callback: () => void) {
  window.addEventListener("hashchange", callback)
  return () => window.removeEventListener("hashchange", callback)
}

const routeSnapshot = () => window.location.hash

export function App({ store }: { store: ScenarioStore }) {
  const { scenario, sessionOnly } = useSyncExternalStore(store.subscribe, store.getSnapshot)
  const view = selectOperations(scenario)
  const hash = useSyncExternalStore(subscribeToRoute, routeSnapshot)
  const [pageId, search] = hash.slice(1).split("?", 2)
  const page = pages.find(({ id }) => id === pageId) ?? pages[0]
  const filter = new URLSearchParams(search).get("status")

  const [modal, setModal] = useState<"add" | "reset" | null>(null)
  const [selection, setSelection] = useState<{ id: string; route: string }>()
  const request = selection?.route === hash ? view.requests.find(({ id }) => id === selection.id) : undefined
  const [feedback, setFeedback] = useState<{ text: string }>()
  const trigger = useRef<HTMLElement | null>(null)
  const demoButton = useRef<HTMLButtonElement>(null)
  const previousHash = useRef(hash)

  useEffect(() => {
    if (previousHash.current !== hash) {
      previousHash.current = hash
      document.getElementById("page-title")?.focus()
    }
  }, [hash])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(undefined), 5500)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const announce = (text: string) => setFeedback({ text })

  const openRequest: OpenRequest = (record, origin) => {
    trigger.current = origin
    setSelection({ id: record.id, route: hash })
  }

  function returnFocus() {
    // Clearing or changing a filtered record can remove its original control.
    const target = trigger.current?.isConnected ? trigger.current : document.getElementById("page-title")
    target?.focus()
  }

  function saveDemand(input: NewRequestInput | DemandInput, id?: string) {
    const result = store.update((current) => {
      const value = id ? correctRequest(current, id, input) : createRequest(current, input as NewRequestInput)
      return { scenario: value.ok ? value.scenario : current, value }
    })
    if (!result.ok) return result.errors
    announce(result.message)
    if (!id) setModal(null)
    return undefined
  }

  function advanceTime(getNextTime: (current: Scenario) => number) {
    const now = store.update((current) => {
      const next = advanceClock(current, Math.max(current.now, getNextTime(current)))
      return { scenario: next, value: next.now }
    })
    announce(`Simulation clock advanced to ${clock(now)}.`)
  }

  const nextEta = Math.min(...view.activeTrips.flatMap((trip) => trip.state === "en route" && trip.eta !== null ? [trip.eta] : []))

  function reset() {
    store.update(() => ({ scenario: createDemoScenario(), value: undefined }))
    setSelection(undefined)
    setModal(null)
    // Replace the current location so resetting also clears its record filter.
    window.history.replaceState(null, "", window.location.pathname + window.location.search)
    window.dispatchEvent(new HashChangeEvent("hashchange"))
    announce("Demo reset to 09:00 MYT.")
  }

  function restoreModalFocus(event: Event) {
    event.preventDefault()
    returnFocus()
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#workspace" onClick={(event) => {
        event.preventDefault()
        document.getElementById("page-title")?.focus()
      }}>Skip to main content</a>
      <aside className="sidebar">
        <a className="brand" href="#overview">
          <span className="brand-mark"><Droplets aria-hidden="true" size={24} strokeWidth={2.25} /></span>
          <span><strong>AquaDispatch</strong><small>Water distribution</small></span>
        </a>
        <nav className="main-nav" aria-label="Dispatch workspace">
          {pages.map(({ id, label, Icon }) => (
            <a key={id} href={`#${id}`} aria-current={page.id === id ? "page" : undefined}>
              <Icon aria-hidden="true" size={19} /><span>{label}</span>
            </a>
          ))}
        </nav>
        <div className="sidebar-demo"><FlaskConical size={18} aria-hidden="true" /><div><strong>Simulation</strong><p>Fictional sites and fleet</p></div></div>
      </aside>

      <div className="workspace" id="workspace">
        <header className="topbar">
          <div className="sim-time" aria-label="Simulation date and time">
            <Clock3 size={18} aria-hidden="true" />
            <time dateTime={new Date(scenario.now).toISOString()}><strong>{clock(scenario.now)}</strong><span>{date(scenario.now)}</span></time>
          </div>
          <div className="top-actions">
            <a className="incident-count" href="#incidents?status=open" data-urgent={view.openIncidents.length > 0}>
              <ShieldAlert size={17} aria-hidden="true" /> {view.openIncidents.length} open {view.openIncidents.length === 1 ? "incident" : "incidents"}
            </a>
            <Menu.Root>
              <Menu.Trigger asChild>
                <Button ref={demoButton} variant="secondary" type="button" className="demo-trigger">
                  <FlaskConical size={16} aria-hidden="true" /> Demo controls <ChevronDown size={15} aria-hidden="true" />
                </Button>
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content className="demo-menu" align="end" sideOffset={8}>
                  <Menu.Label className="menu-label">Simulation clock</Menu.Label>
                  <Menu.Item className="menu-item" onSelect={() => advanceTime((current) => current.now + 5 * minute)}><Timer size={17} aria-hidden="true" /> Advance 5 minutes</Menu.Item>
                  <Menu.Item className="menu-item" disabled={!Number.isFinite(nextEta)} onSelect={() => advanceTime((current) =>
                    Math.min(current.now < nextEta ? nextEta : current.now, ...current.trips.flatMap((trip) => trip.state === "en route" && trip.eta !== null ? [trip.eta] : []))
                  )}><Clock3 size={17} aria-hidden="true" /><span>Advance to next ETA{!Number.isFinite(nextEta) && <small>No en-route trips</small>}</span></Menu.Item>
                  <Menu.Separator className="menu-separator" />
                  <Menu.Item className="menu-item menu-danger" onSelect={() => { trigger.current = demoButton.current; setModal("reset") }}><RotateCcw size={17} aria-hidden="true" /> Reset demo</Menu.Item>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          </div>
        </header>

        <main className="page-content">
          {sessionOnly && <p className="storage-notice" role="status"><AlertTriangle size={17} aria-hidden="true" /> Browser storage is unavailable. Changes are kept for this session only.</p>}
          {page.id === "overview" && <Overview view={view} onOpenRequest={openRequest} />}
          {page.id === "requests" && <Requests key={hash} requests={view.requests}
            initialStatus={filter === "queued" || filter === "outstanding" ? filter : undefined}
            onOpenRequest={openRequest} onAdd={(origin) => { trigger.current = origin; setModal("add") }} />}
          {(page.id === "fleet" || page.id === "deliveries" || page.id === "incidents") &&
            <OperationsRecords page={page.id} filter={filter} view={view} scenario={scenario} onOpenRequest={openRequest} />}
        </main>
      </div>

      {request && <RequestDetails key={request.id} request={request} onClose={() => setSelection(undefined)}
        onReturnFocus={returnFocus} onCorrect={(input) => saveDemand(input, request.id)} />}

      <Dialog open={modal === "add"} onOpenChange={(open) => { if (!open) setModal(null) }}>
        <DialogContent title="Add water request" description="Choose a fictional site, its volume and priority." onCloseAutoFocus={restoreModalFocus}>
          <RequestForm onSave={(input) => saveDemand(input)} onCancel={() => setModal(null)} />
        </DialogContent>
      </Dialog>
      <Dialog open={modal === "reset"} onOpenChange={(open) => { if (!open) setModal(null) }}>
        <DialogContent title="Reset the simulation?" description="This clears local changes and restores the original requests, tankers, trip and clock." onCloseAutoFocus={restoreModalFocus}>
          <div className="dialog-actions">
            <Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button>
            <Button variant="danger" type="button" onClick={reset}>Reset demo</Button>
          </div>
        </DialogContent>
      </Dialog>
      <div className="announcements" role="status" aria-atomic="true">
        {feedback && <p key={feedback.text}>{feedback.text}</p>}
      </div>
    </div>
  )
}
