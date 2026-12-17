import { sites, type Scenario, type WaterRequest } from "./scenario"

export interface DemandInput {
  siteId: string
  litres: string
}

export interface NewRequestInput extends DemandInput {
  priority: string
}

export type RequestErrors = Partial<Record<keyof NewRequestInput | "form", string>>

type RequestResult =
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
  if (scenario.trips.some(({ requestId }) => requestId === id)) {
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

export function advanceClock(scenario: Scenario, now: number): Scenario {
  const arriving = scenario.trips.filter((trip) => trip.state === "en route" && trip.eta !== null && trip.eta <= now)
  return {
    ...scenario,
    now,
    trips: scenario.trips.map((trip) => arriving.includes(trip) ? { ...trip, state: "awaiting receipt" } : trip),
    requests: scenario.requests.map((request) => {
      const trip = arriving.find(({ requestId }) => requestId === request.id)
      return trip ? {
        ...request,
        history: [...request.history, { at: trip.eta ?? now, description: `${trip.tankerId} arrived on trip ${trip.id}.` }],
      } : request
    }),
  }
}
