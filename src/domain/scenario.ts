export type Priority = "critical" | "standard"
export type RequestStatus = "queued" | "en route" | "blocked" | "awaiting receipt" | "fulfilled"
export type TripStatus = Exclude<RequestStatus, "queued" | "fulfilled"> | "completed"

export const sites = [
  { id: "cedar", name: "Cedar Flats", district: "Petaling" },
  { id: "bay", name: "Bay Clinic", district: "Klang" },
  { id: "lake", name: "Lake Hall", district: "Petaling" },
  { id: "hill", name: "Hill Court", district: "Klang" },
] as const

export type Site = (typeof sites)[number]
export type SiteId = Site["id"]

export interface ScenarioEvent {
  at: number
  description: string
}

export interface WaterRequest {
  id: string
  siteId: SiteId
  createdAt: number
  requestedLitres: number
  priority: Priority
  history: readonly ScenarioEvent[]
}

export interface Tanker {
  id: string
  capacity: number
  travelMinutes: number | null
  outOfService: boolean
}

export interface Trip {
  id: string
  instanceId?: string
  requestId: string
  tankerId: string
  plannedLitres: number
  state: TripStatus
  eta: number | null
  arrivedAt?: number
  history: readonly ScenarioEvent[]
}

export interface Incident {
  id: string
  instanceId?: string
  tripId: string
  failedTankerId: string
  reason: string
  openedAt: number
  resolvedAt: number | null
  previousEta?: number | null
  replacement?: { tankerId: string; eta: number }
}

export interface Receipt {
  tripId: string
  litres: number
  confirmedAt: number
}

export interface Scenario {
  now: number
  requests: readonly WaterRequest[]
  tankers: readonly Tanker[]
  trips: readonly Trip[]
  incidents: readonly Incident[]
  receipts: readonly Receipt[]
}

export const minute = 60_000
const onDemoDay = (time: string) => Date.parse(`2026-12-17T${time}:00+08:00`)

export function createDemoScenario(): Scenario {
  function request(id: string, siteId: SiteId, time: string, requestedLitres: number, priority: Priority = "standard"): WaterRequest {
    const createdAt = onDemoDay(time)
    return {
      id, siteId, createdAt, requestedLitres, priority,
      history: [{ at: createdAt, description: "Request received." }],
    }
  }

  const inTransit = request("R-104", "hill", "08:00", 3000)
  const start = onDemoDay("09:00")
  const inProgress = { at: start, description: "T-04 is en route on trip D-100 at the start of the simulation." }
  return {
    now: start,
    requests: [
      request("R-101", "cedar", "06:00", 5000),
      request("R-102", "bay", "08:30", 4000, "critical"),
      request("R-103", "lake", "07:45", 10000),
      {
        ...inTransit,
        history: [...inTransit.history, inProgress],
      },
    ],
    tankers: [
      { id: "T-01", capacity: 5000, travelMinutes: 20, outOfService: false },
      { id: "T-02", capacity: 3000, travelMinutes: 15, outOfService: false },
      { id: "T-03", capacity: 8000, travelMinutes: 30, outOfService: false },
      { id: "T-04", capacity: 5000, travelMinutes: 15, outOfService: false },
      { id: "T-05", capacity: 10000, travelMinutes: null, outOfService: true },
    ],
    trips: [{ id: "D-100", instanceId: crypto.randomUUID(), requestId: "R-104", tankerId: "T-04", plannedLitres: 3000, state: "en route", eta: onDemoDay("09:15"), history: [inProgress] }],
    incidents: [],
    receipts: [],
  }
}

export interface RequestRecord extends WaterRequest {
  site: Site
  delivered: number
  outstanding: number
  tripCount: number
  status: RequestStatus
  ageMinutes: number
  priorityRank: number | null
  hasDispatched: boolean
}

export type FleetStatus = "available" | "assigned" | "out of service"
const stagingPoints: Record<string, string> = {
  "T-01": "Cedar depot",
  "T-02": "West pump station",
  "T-03": "Lakeside depot",
  "T-04": "Hill depot",
}

export interface TankerRecord extends Tanker {
  position: string
  eta: number | null
  status: FleetStatus
  trip: Trip | undefined
}

export function oldestFirst(a: WaterRequest, b: WaterRequest) {
  return a.createdAt - b.createdAt || a.id.localeCompare(b.id, "en", { numeric: true })
}

export function hasDispatched(trips: readonly Trip[], id: string) {
  return trips.some(({ requestId }) => requestId === id)
}

export function nextArrivalTime(trips: readonly Trip[]) {
  let next: number | undefined
  for (const { state, eta } of trips) {
    if (state === "en route" && eta !== null && (next === undefined || eta < next)) next = eta
  }
  return next
}

export function selectOperations(scenario: Scenario) {
  const activeTrips = scenario.trips.filter(({ state }) => state !== "completed")
  const tripsByRequest = new Map<string, number>()
  for (const trip of scenario.trips) {
    tripsByRequest.set(trip.requestId, (tripsByRequest.get(trip.requestId) ?? 0) + 1)
  }
  const deliveredByRequest = new Map<string, number>()
  for (const receipt of scenario.receipts) {
    const trip = scenario.trips.find(({ id }) => id === receipt.tripId)
    if (trip) {
      deliveredByRequest.set(trip.requestId, (deliveredByRequest.get(trip.requestId) ?? 0) + receipt.litres)
    }
  }

  const records = scenario.requests.map((request): Omit<RequestRecord, "priorityRank"> => {
    const site = sites.find(({ id }) => id === request.siteId)
    if (!site) throw new Error(`Unknown site ${request.siteId} for ${request.id}.`)

    const visit = activeTrips.find(({ requestId }) => requestId === request.id)
    const delivered = deliveredByRequest.get(request.id) ?? 0
    const outstanding = request.requestedLitres - delivered
    const tripCount = tripsByRequest.get(request.id) ?? 0
    return {
      ...request,
      site,
      delivered,
      outstanding,
      tripCount,
      status: visit && visit.state !== "completed" ? visit.state : outstanding > 0 ? "queued" : "fulfilled",
      ageMinutes: Math.floor((scenario.now - request.createdAt) / minute),
      hasDispatched: tripCount > 0,
    }
  })

  const queue = records.filter(({ status }) => status === "queued").sort((a, b) => {
    if (a.priority === b.priority) return oldestFirst(a, b)
    return a.priority === "critical" ? -1 : 1
  })
  const ranks = new Map(queue.map(({ id }, index) => [id, index + 1]))
  const requests: RequestRecord[] = records.map((request) => ({
    ...request, priorityRank: ranks.get(request.id) ?? null,
  }))
  const tankers = scenario.tankers.map((tanker): TankerRecord => {
    const trip = activeTrips.find(({ tankerId }) => tankerId === tanker.id)
    const destination = trip && requests.find(({ id }) => id === trip.requestId)?.site.name
    const position = tanker.outOfService ? "North maintenance yard"
      : trip && destination ? trip.state === "en route" ? `En route to ${destination}` : `At ${destination}`
      : stagingPoints[tanker.id] ?? "Central depot"
    const status = tanker.outOfService ? "out of service" : trip ? "assigned" : "available"
    const eta = status === "available" && tanker.travelMinutes !== null
      ? scenario.now + tanker.travelMinutes * minute
      : trip?.state === "en route" ? trip.eta : null
    return { ...tanker, trip, status, position, eta }
  })

  const openIncidents = scenario.incidents
    .filter(({ resolvedAt }) => resolvedAt === null)
    .sort((a, b) => a.openedAt - b.openedAt || a.id.localeCompare(b.id))

  return {
    requests,
    tankers,
    activeTrips,
    openIncidents,
    oldest: requests.filter(({ status }) => status === "queued").sort(oldestFirst)[0],
    summary: {
      queued: queue.length,
      active: activeTrips.length,
      available: tankers.filter(({ status }) => status === "available").length,
      outstanding: requests.reduce((total, request) => total + Math.max(0, request.outstanding), 0),
    },
  }
}

export type Operations = ReturnType<typeof selectOperations>
