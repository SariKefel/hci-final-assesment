import { AlertTriangle, ClipboardList, Clock3, Droplets, FlaskConical, LayoutGrid, RotateCcw, ShieldAlert, Timer, Truck, Waypoints } from "lucide-react"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/arc/button/button"
import { Dialog, DialogContent } from "@/components/arc/dialog/dialog"
import { DropdownMenu } from "@/components/arc/dropdown-menu/dropdown-menu"
import { OperationsRecords } from "@/components/operations-records"
import { Overview, type OpenRequest } from "@/components/overview"
import { RequestDetails } from "@/components/request-details"
import { RequestForm } from "@/components/request-form"
import { Requests } from "@/components/requests"
import { advanceClock, correctRequest, createRequest, type RequestResult } from "@/domain/commands"
import { createDemoScenario, minute, nextArrivalTime, selectOperations, type Scenario } from "@/domain/scenario"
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
  const [feedback, setFeedback] = useState<{ id: number; text: string }>()
  const trigger = useRef<HTMLElement | null>(null)
  const demoButton = useRef<HTMLButtonElement>(null)
  const resetting = useRef(false)
  const previousHash = useRef(hash)

  useEffect(() => {
    if (previousHash.current !== hash) {
      previousHash.current = hash
      setSelection(undefined)
      document.getElementById("page-title")?.focus()
    }
  }, [hash])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(undefined), 5500)
    return () => window.clearTimeout(timer)
  }, [feedback])

  const announce = (text: string) => setFeedback((previous) => ({ id: (previous?.id ?? 0) + 1, text }))

  const openRequest: OpenRequest = (record, origin) => {
    trigger.current = origin
    setSelection({ id: record.id, route: hash })
  }

  function returnFocus() {
    // Clearing or changing a filtered record can remove its original control.
    const target = trigger.current?.isConnected ? trigger.current : document.getElementById("page-title")
    target?.focus()
  }

  function runRequest(command: (current: Scenario) => RequestResult) {
    return store.update((current) => {
      const value = command(current)
      return { scenario: value.ok ? value.scenario : current, value }
    })
  }

  async function advanceTime(target: "five minutes" | "next ETA") {
    const result = await store.update((current) => {
      const value = advanceClock(current, target === "five minutes" ? current.now + 5 * minute : target)
      return { scenario: value.ok ? value.scenario : current, value }
    })
    announce(result.ok ? `Simulation clock advanced to ${clock(result.scenario.now)}.` : result.message)
  }

  const hasNextEta = nextArrivalTime(scenario.trips) !== undefined

  async function reset() {
    if (resetting.current) return
    resetting.current = true
    try {
      await store.update(() => ({ scenario: createDemoScenario(), value: undefined }))
      setSelection(undefined)
      setModal(null)
      // Replace the current location so resetting also clears its record filter.
      window.history.replaceState(null, "", window.location.pathname + window.location.search)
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
          <span className="mobile-demo">Fictional simulation</span>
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
            <DropdownMenu label="Demo controls" icon={<FlaskConical size={16} />} triggerRef={demoButton} items={[
              { label: "Advance 5 minutes", icon: <Timer size={17} />, onSelect: () => { void advanceTime("five minutes") } },
              {
                label: hasNextEta ? "Advance to next ETA" : "Advance to next ETA (no en-route trips)",
                icon: <Clock3 size={17} />,
                disabled: !hasNextEta,
                onSelect: () => { void advanceTime("next ETA") },
              },
              {
                label: "Reset demo",
                icon: <RotateCcw size={17} />,
                destructive: true,
                separatorBefore: true,
                onSelect: () => { trigger.current = demoButton.current; setModal("reset") },
              },
            ]} />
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
        onReturnFocus={returnFocus} onCorrect={(input) => runRequest((current) => correctRequest(current, request.id, input))} />}

      <Dialog open={modal === "add"} onOpenChange={(open) => { if (!open) setModal(null) }}>
        <DialogContent title="Add water request" description="Choose a fictional site, its volume and priority." onCloseAutoFocus={restoreModalFocus}>
          <RequestForm onSave={async (input) => {
            const result = await runRequest((current) => createRequest(current, input))
            if (!result.ok) return result.errors
            setModal(null)
            announce(result.message)
          }} onCancel={() => setModal(null)} />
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
      <div className="announcements" role="status" aria-live="polite" aria-atomic="true">
        {feedback && <p key={feedback.id}>{feedback.text}</p>}
      </div>
    </div>
  )
}
