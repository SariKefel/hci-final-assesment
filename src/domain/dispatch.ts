import { selectOperations, type Operations, type RequestRecord, type Scenario, type TankerRecord, type Trip } from "./scenario"

export const overrideReasons = ["Longest wait", "Site access window", "Supervisor direction"] as const

function unavailable(tanker: TankerRecord, outstanding: number) {
  if (tanker.outOfService) return "Out of service"
  if (tanker.trip) return `Busy serving ${tanker.trip.requestId}`
  if (tanker.capacity < outstanding) return "Too small for the full balance"
  if (tanker.eta === null) return "No travel time available"
}

export function compareTankers(view: Operations, request: RequestRecord) {
  const options = view.tankers.map((tanker) => ({
    tanker, restriction: unavailable(tanker, request.outstanding),
  })).sort((a, b) => {
    if (a.restriction || b.restriction) return Number(!!a.restriction) - Number(!!b.restriction)
    return (a.tanker.eta ?? Infinity) - (b.tanker.eta ?? Infinity)
  })
  const capable = view.tankers.filter(({ capacity }) => capacity >= request.outstanding)
  const first = view.requests.find(({ priorityRank }) => priorityRank === 1)
  return {
    options,
    bypassed: first?.id === request.id ? undefined : first,
    noMatch: options.some(({ restriction }) => !restriction) ? undefined :
      capable.length === 1 && capable[0].outOfService
        ? `Only ${capable[0].id} has enough capacity and it is out of service.`
        : "No available tanker can carry the full balance.",
  }
}

export interface DispatchReview {
  requestId: string
  destination: string
  plannedLitres: number
  tankerId: string
  eta: number
  override?: { bypassedId: string; reason: (typeof overrideReasons)[number] }
}

export type DispatchResult =
  | { ok: false; message: string }
  | { ok: true; scenario: Scenario; trip: Trip }

export function confirmDispatch(scenario: Scenario, review: DispatchReview): DispatchResult {
  const view = selectOperations(scenario)
  const request = view.requests.find(({ id }) => id === review.requestId)
  if (!request || request.status !== "queued") {
    return { ok: false, message: `${review.requestId} is no longer queued. Check the current delivery before assigning another tanker.` }
  }
  const { options, bypassed } = compareTankers(view, request)
  const option = options.find(({ tanker }) => tanker.id === review.tankerId)
  if (!option || option.restriction || option.tanker.eta === null) {
    return { ok: false, message: `${review.tankerId} is unavailable. ${option?.restriction ?? "Tanker not found"}. Choose another tanker.` }
  }
  const { tanker } = option
  if (review.destination !== request.site.name || review.plannedLitres !== request.outstanding ||
      review.eta !== tanker.eta || review.override?.bypassedId !== bypassed?.id) {
    return { ok: false, message: "The dispatch details changed. Review the updated assignment before confirming." }
  }
  if (bypassed && !overrideReasons.some((reason) => reason === review.override?.reason)) {
    return { ok: false, message: `Choose a reason for bypassing ${bypassed.id}.` }
  }

  const id = `D-${Math.max(99, ...scenario.trips.map((trip) => Number(trip.id.slice(2)))) + 1}`
  const override = bypassed ? ` Bypassed ${bypassed.id} (${review.override?.reason}).` : ""
  const event = {
    at: scenario.now,
    description: `${tanker.id} dispatched to ${request.site.name} on trip ${id}.${override}`,
  }
  const trip: Trip = {
    id, instanceId: crypto.randomUUID(), requestId: request.id, tankerId: tanker.id, plannedLitres: request.outstanding,
    state: "en route", eta: tanker.eta, history: [event],
  }
  const requests = scenario.requests.map((record) => record.id === request.id
    ? { ...record, history: [...record.history, event] } : record)
  return { ok: true, scenario: { ...scenario, requests, trips: [...scenario.trips, trip] }, trip }
}
