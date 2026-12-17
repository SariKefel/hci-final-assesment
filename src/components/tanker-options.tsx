import type { compareTankers } from "@/domain/dispatch"
import { clock, litres } from "@/lib/format"
import { TripLink } from "./delivery"
import { Badge } from "./record-ui"

export function TankerOptions({ options, label, name, selected, currentTripId, onSelect }: {
  options: ReturnType<typeof compareTankers>["options"]
  label: string
  name: string
  selected?: string
  currentTripId?: string
  onSelect: (id: string) => void
}) {
  return (
    <fieldset className="tanker-options">
      <legend className="sr-only">{label}</legend>
      {options.map(({ tanker, restriction }) => (
        <div key={tanker.id} className="tanker-option" data-selected={selected === tanker.id}>
          <label>
            <input type="radio" name={name} value={tanker.id} checked={selected === tanker.id}
              disabled={!!restriction} onChange={() => onSelect(tanker.id)} />
            <span><strong>{tanker.id}</strong><span className="row-id">{litres(tanker.capacity)}</span></span>
            <span><Badge state={tanker.status} /><span className="row-id">{tanker.position}</span></span>
            <span className="numeric">
              {tanker.eta !== null &&
                <span className="row-id">{tanker.trip ? "Trip ETA" : "ETA"} {clock(tanker.eta)}</span>}
              {restriction && <span className="restriction">{restriction}</span>}
            </span>
          </label>
          {tanker.trip && tanker.trip.id !== currentTripId && <TripLink id={tanker.trip.id} />}
        </div>
      ))}
    </fieldset>
  )
}
