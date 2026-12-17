import { Clock3, LockKeyhole, Pencil, Pin } from "lucide-react"
import { useRef, useState } from "react"
import { dispatchLock, type DemandInput, type RequestResult } from "@/domain/commands"
import { age, litres, timestamp } from "@/lib/format"
import { Assignment, type AssignmentProps } from "./assignment"
import { Button } from "./arc/button/button"
import { Badge } from "./record-ui"
import { RequestForm } from "./request-form"
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "./ui/sheet"

export function RequestDetails({ request, view, onConfirm, activeOnly, onClose, onReturnFocus, onCorrect }: AssignmentProps & {
  onClose: () => void
  onReturnFocus: () => void
  onCorrect: (input: DemandInput) => Promise<RequestResult>
}) {
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState<string>()
  const returningToTrip = useRef(false)
  const editButton = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)

  function closeEditor() {
    setEditing(false)
    requestAnimationFrame(() => (editButton.current ?? title.current)?.focus())
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose() }}>
      <SheetContent
        onOpenAutoFocus={(event) => { event.preventDefault(); title.current?.focus() }}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          if (returningToTrip.current) document.getElementById("delivery-title")?.focus()
          else onReturnFocus()
        }}
        onEscapeKeyDown={(event) => { if (editing) { event.preventDefault(); closeEditor() } }}
      >
        <div className="sheet-heading">
          <p className="request-code">{request.id}</p>
          <SheetTitle ref={title} tabIndex={-1}>{request.site.name}</SheetTitle>
          <SheetDescription><Pin aria-hidden="true" size={15} /> {request.site.district} · {litres(request.outstanding)} remaining</SheetDescription>
          <div className="sheet-badges"><Badge state={request.status} /><Badge state={request.priority} /></div>
        </div>
        <div className="sheet-body">
          <div role="status" aria-live="polite" aria-atomic="true" className="correction-status">{saved && <p className="inline-success">{saved}</p>}</div>
          {editing ? <section aria-labelledby="correction-title">
            <h3 id="correction-title">Correct demand</h3>
            <p className="subtle form-intro">Change the delivery site or volume. The original request time stays the same.</p>
            <RequestForm request={request} onCancel={closeEditor} onSave={async (input) => {
              const result = await onCorrect(input)
              if (!result.ok) return result.errors
              setSaved(result.message)
              closeEditor()
            }} />
          </section> : <>
            <dl className="detail-grid">
              <div><dt>Requested</dt><dd>{litres(request.requestedLitres)}</dd></div>
              <div><dt>Outstanding</dt><dd>{litres(request.outstanding)}</dd></div>
              <div><dt>Received</dt><dd>{timestamp(request.createdAt)}</dd></div>
              <div><dt>Age</dt><dd>{age(request.ageMinutes)}</dd></div>
            </dl>
            {request.priorityRank !== null && (
              <section className="detail-note" aria-labelledby="rank-title">
                <Clock3 size={19} aria-hidden="true" />
                <div><h3 id="rank-title">Queue rank {request.priorityRank}</h3>
                  <p>{request.priority === "critical" ? "Critical sites come before standard requests." : "Standard requests follow critical sites."} Within each priority, earlier receipt time comes first, followed by lowest request ID.</p>
                </div>
              </section>
            )}
            <Assignment request={request} view={view} onConfirm={onConfirm} activeOnly={activeOnly}
              onViewDelivery={() => { returningToTrip.current = true; onClose() }} />
            {request.hasDispatched ? <p className="lock-note"><LockKeyhole size={17} aria-hidden="true" /> {dispatchLock}</p> :
              <Button ref={editButton} type="button" variant="secondary" onClick={() => {
                setSaved(undefined)
                setEditing(true)
                requestAnimationFrame(() => document.getElementById("demand-site")?.focus())
              }}><Pencil size={16} aria-hidden="true" /> Correct demand</Button>}
            <section className="history" aria-labelledby="history-title">
              <h3 id="history-title">Request history</h3>
              <ol>
                {[...request.history].reverse().map((event, index) => <li key={index}>
                  <time dateTime={new Date(event.at).toISOString()}>{timestamp(event.at)}</time>
                  <p>{event.description}</p>
                </li>)}
              </ol>
            </section>
          </>}
        </div>
      </SheetContent>
    </Sheet>
  )
}
