import { clock } from "../lib/format"
import { compareTankers } from "./dispatch"
import { selectOperations, type Incident, type Scenario, type ScenarioEvent, type Trip } from "./scenario"

export const breakdownReason = "Tanker breakdown"

export function breakdownRestriction(trip: Trip | undefined, incidents: readonly Incident[]) {
  if (!trip) return "select an en-route trip in Deliveries or Operations map"
  if (trip.state === "blocked") return `${trip.id} is already blocked`
  if (trip.state !== "en route") return `${trip.id} is no longer en route`
  if (incidents.some(({ tripId }) => tripId === trip.id)) return `${trip.id} already had a breakdown`
}

export type IncidentResult =
  | { ok: false; message: string }
  | { ok: true; scenario: Scenario; incident: Incident }

function updateTrip(scenario: Scenario, trip: Trip, event: ScenarioEvent) {
  return {
    trips: scenario.trips.map((record) => record.id === trip.id ? { ...trip, history: [...trip.history, event] } : record),
    requests: scenario.requests.map((record) => record.id === trip.requestId
      ? { ...record, history: [...record.history, event] } : record),
  }
}

export function triggerBreakdown(scenario: Scenario, selection: Pick<Trip, "id" | "tankerId" | "eta">): IncidentResult {
  const trip = scenario.trips.find(({ id }) => id === selection.id)
  const restriction = breakdownRestriction(trip, scenario.incidents)
  if (restriction) return { ok: false, message: `Cannot trigger breakdown: ${restriction}.` }
  if (!trip || trip.tankerId !== selection.tankerId || trip.eta !== selection.eta) {
    return { ok: false, message: "The selected trip changed. Check its current status in Deliveries." }
  }

  const incident: Incident = {
    id: `I-${Math.max(99, ...scenario.incidents.map(({ id }) => Number(id.slice(2)))) + 1}`,
    // Reset reuses the visible demo IDs. Old reviews must only apply to their original incident.
    instanceId: crypto.randomUUID(),
    tripId: trip.id,
    failedTankerId: trip.tankerId,
    reason: breakdownReason,
    openedAt: scenario.now,
    resolvedAt: null,
    previousEta: trip.eta,
  }
  const previous = trip.eta === null ? "" : ` Previous ETA ${clock(trip.eta)}.`
  const event = { at: scenario.now, description: `${trip.tankerId} broke down on ${trip.id} (${incident.id}).${previous}` }

  return {
    ok: true, incident,
    scenario: {
      ...scenario,
      ...updateTrip(scenario, { ...trip, state: "blocked", eta: null }, event),
      tankers: scenario.tankers.map((tanker) => tanker.id === trip.tankerId ? { ...tanker, outOfService: true } : tanker),
      incidents: [...scenario.incidents, incident],
    },
  }
}

export interface ReplacementReview {
  incidentId: string
  instanceId?: string
  tankerId: string
  eta: number
  plannedLitres: number
}

export function confirmReplacement(scenario: Scenario, review: ReplacementReview): IncidentResult {
  const incident = scenario.incidents.find(({ id }) => id === review.incidentId)
  const trip = scenario.trips.find(({ id }) => id === incident?.tripId)
  if (!incident || incident.instanceId !== review.instanceId || incident.resolvedAt !== null ||
      trip?.state !== "blocked" || trip.tankerId !== incident.failedTankerId) {
    return { ok: false, message: "The incident changed. Check the current incident status before reviewing a replacement." }
  }

  const view = selectOperations(scenario)
  const request = view.requests.find(({ id }) => id === trip.requestId)
  if (!request || request.outstanding <= 0) {
    return { ok: false, message: "The request no longer has an outstanding balance." }
  }
  const { options } = compareTankers(view, request)
  const option = options.find(({ tanker }) => tanker.id === review.tankerId)
  if (!option || option.restriction || option.tanker.eta === null) {
    return { ok: false, message: `${review.tankerId} is unavailable. ${option?.restriction ?? "Tanker not found"}. Check the updated options.` }
  }
  if (review.plannedLitres !== request.outstanding || review.eta !== option.tanker.eta) {
    return { ok: false, message: "The replacement details changed. Review the current balance and ETA before confirming." }
  }

  const replacement = { tankerId: option.tanker.id, eta: option.tanker.eta }
  const resolved = { ...incident, resolvedAt: scenario.now, replacement }
  const resumed: Trip = { ...trip, ...replacement, state: "en route" }
  const event = {
    at: scenario.now,
    description: `${replacement.tankerId} replaced ${incident.failedTankerId} on ${trip.id} (${incident.id}). New ETA ${clock(replacement.eta)}.`,
  }
  return {
    ok: true, incident: resolved,
    scenario: {
      ...scenario,
      ...updateTrip(scenario, resumed, event),
      incidents: scenario.incidents.map((record) => record.id === resolved.id ? resolved : record),
    },
  }
}

export type ReplacementResult = ReturnType<typeof confirmReplacement>
