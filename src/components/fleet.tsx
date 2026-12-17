import type { TankerRecord } from "@/domain/scenario"
import { clock, litres } from "@/lib/format"
import { TripLink } from "./delivery"
import { Badge, EmptyRecords, TableRegion } from "./record-ui"

export function Fleet({ tankers, selected }: { tankers: TankerRecord[]; selected: string | null }) {
  if (!tankers.length) return <EmptyRecords title="No available tankers" />

  return (
    <TableRegion label="Tankers">
      <table className="record-table">
        <thead><tr>
          <th scope="col">Tanker</th><th scope="col">Status</th><th scope="col">Simulated position</th>
          <th scope="col">Trip</th><th scope="col" className="numeric">Capacity</th>
          <th scope="col" className="numeric">Travel time</th><th scope="col" className="numeric">Simulated ETA</th>
        </tr></thead>
        <tbody>{tankers.map((tanker) => <tr key={tanker.id} aria-current={selected === tanker.id ? "true" : undefined}>
          <th scope="row">{tanker.id}</th>
          <td><Badge state={tanker.status} /></td>
          <td>{tanker.position}</td>
          <td>{tanker.trip ? <TripLink id={tanker.trip.id} /> : "-"}</td>
          <td className="numeric">{litres(tanker.capacity)}</td>
          <td className="numeric">{tanker.travelMinutes === null ? "-" : `${tanker.travelMinutes} min`}</td>
          <td className="numeric">{tanker.eta === null ? "-" : clock(tanker.eta)}</td>
        </tr>)}</tbody>
      </table>
    </TableRegion>
  )
}
