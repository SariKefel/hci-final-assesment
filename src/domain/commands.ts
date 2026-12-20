import { hasDispatched, nextArrivalTime, sites, type Scenario, type ScenarioEvent, type Trip, type WaterRequest } from "./scenario"

export interface DemandInput {
  siteId: string
  litres: string
}

export interface NewRequestInput extends DemandInput {
  priority: string
}

export type RequestErrors = Partial<Record<keyof NewRequestInput | "form", string>>

export type RequestResult =
  | { ok: false; errors: RequestErrors }
  | { ok: true; scenario: Scenario; id: string; message: string }

function validateDemand({ siteId, litres }: DemandInput) {
  const site = sites.find(({ id }) => id === siteId)
  const value = litres.trim()
  const quantity = Number(value)
  const errors: RequestErrors = {}

  if (!site) errors.siteId = "Choose a delivery site."
  if (!value) errors.litres = "Enter the requested litres."
  else if (!/^\d+$/.test(value) || quantity < 1 || quantity > 10_000) {
    errors.litres = "Enter a whole number from 1 to 10,000."
  }

  return { site, quantity, errors }
}

export function createRequest(scenario: Scenario, input: NewRequestInput): RequestResult {
  const { site, quantity, errors } = validateDemand(input)
  const { priority } = input
  if (priority !== "critical" && priority !== "standard") {
    return { ok: false, errors: { ...errors, priority: "Choose a priority." } }
  }
  if (!site || errors.litres) return { ok: false, errors }

  const nextNumber = Math.max(100, ...scenario.requests.map(({ id }) => Number(id.slice(2)))) + 1
  const id = `R-${nextNumber}`
  const request: WaterRequest = {
    id,
    siteId: site.id,
    createdAt: scenario.now,
    requestedLitres: quantity,
    priority,
    history: [{ at: scenario.now, description: "Request added to the queue." }],
  }

  return {
    ok: true,
    scenario: { ...scenario, requests: [...scenario.requests, request] },
    id,
    message: `${id} added to the queue for ${site.name}.`,
  }
}

export const dispatchLock = "Site and volume are locked because this request has already been dispatched."

export function correctRequest(scenario: Scenario, id: string, input: DemandInput): RequestResult {
  const request = scenario.requests.find((record) => record.id === id)
  if (!request) return { ok: false, errors: { form: "This request is no longer available." } }
  if (hasDispatched(scenario.trips, id)) {
    return { ok: false, errors: { form: dispatchLock } }
  }

  const { site, quantity, errors } = validateDemand(input)
  if (!site || errors.litres) return { ok: false, errors }
  if (site.id === request.siteId && quantity === request.requestedLitres) {
    return { ok: true, scenario, id, message: `No changes saved for ${id}.` }
  }

  const corrected: WaterRequest = {
    ...request,
    siteId: site.id,
    requestedLitres: quantity,
    history: [...request.history, {
      at: scenario.now,
      description: `Demand corrected to ${quantity.toLocaleString("en-MY")} L for ${site.name}.`,
    }],
  }
  return {
    ok: true,
    scenario: { ...scenario, requests: scenario.requests.map((record) => record.id === id ? corrected : record) },
    id,
    message: `${id} updated.`,
  }
}

type ClockResult = { ok: true; scenario: Scenario } | { ok: false; message: string }

export function advanceToTrip(scenario: Scenario, tripId: string, expectedEta: number): ClockResult {
  const trip = scenario.trips.find(({ id }) => id === tripId)
  if (trip?.state !== "en route" || trip.eta !== expectedEta) {
    return { ok: false, message: "The selected trip changed. Check its current status and ETA in Deliveries." }
  }
  return advanceClock(scenario, expectedEta)
}

export function advanceClock(scenario: Scenario, target: number | "next ETA"): ClockResult {
  const now = target === "next ETA" ? nextArrivalTime(scenario.trips) : target
  if (now === undefined) return { ok: false, message: "No en-route trips have an ETA." }
  if (!Number.isSafeInteger(now) || now <= scenario.now || !Number.isFinite(new Date(now).getTime())) {
    return { ok: false, message: "Choose a time after the current simulation time." }
  }

  const arrivals = new Map<string, ScenarioEvent>()
  const trips = scenario.trips.map((trip) => {
    if (trip.state !== "en route" || trip.eta === null || trip.eta > now) return trip

    const event = { at: trip.eta, description: `${trip.tankerId} arrived on trip ${trip.id}.` }
    arrivals.set(trip.requestId, event)
    return { ...trip, arrivedAt: trip.eta, state: "awaiting receipt" as const, history: [...trip.history, event] }
  })
  const requests = scenario.requests.map((request) => {
    const arrival = arrivals.get(request.id)
    return arrival ? { ...request, history: [...request.history, arrival] } : request
  })

  return { ok: true, scenario: { ...scenario, now, trips, requests } }
}

export type ArrivalResult =
  | { ok: false; message: string }
  | { ok: true; scenario: Scenario; trip: Trip; message: string }

export function reportArrival(
  scenario: Scenario,
  selection: Pick<Trip, "id" | "instanceId" | "tankerId">,
): ArrivalResult {
  const trip = scenario.trips.find(({ id }) => id === selection.id)
  if (!trip || trip.instanceId !== selection.instanceId || trip.tankerId !== selection.tankerId) {
    return { ok: false, message: "This assignment changed. Check the current trip status before reporting arrival." }
  }
  if (trip.state !== "en route") {
    return { ok: false, message: `Cannot report arrival while ${trip.id} is ${trip.state}.` }
  }

  const event: ScenarioEvent = {
    at: scenario.now,
    description: `${trip.tankerId} arrived on trip ${trip.id} (reported by driver).`,
  }
  const arrived: Trip = {
    ...trip,
    arrivedAt: scenario.now,
    state: "awaiting receipt",
    history: [...trip.history, event],
  }

  return {
    ok: true,
    trip: arrived,
    message: `${trip.tankerId} marked arrived on ${trip.id}. Awaiting delivery receipt.`,
    scenario: {
      ...scenario,
      trips: scenario.trips.map((record) => (record.id === trip.id ? arrived : record)),
      requests: scenario.requests.map((record) =>
        record.id === trip.requestId ? { ...record, history: [...record.history, event] } : record,
      ),
    },
  }
}
