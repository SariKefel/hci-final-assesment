import { breakdownRestriction } from "./incidents"
import {
  sites,
  type Incident,
  type Operations,
  type Receipt,
  type RequestRecord,
  type Scenario,
  type Site,
  type SiteId,
  type TankerRecord,
  type Trip,
} from "./scenario"

export type WorkspaceRole = "coordinator" | "driver" | "site"

export const workspaceRoles = [
  {
    id: "coordinator",
    label: "Coordinator",
    title: "Water distribution coordinator",
    defaultHash: "#overview",
  },
  {
    id: "driver",
    label: "Tanker driver",
    title: "Tanker driver",
    defaultHash: "#driver-assignment",
  },
  {
    id: "site",
    label: "Site representative",
    title: "Site representative",
    defaultHash: "#site-status",
  },
] as const

export interface RoleState {
  role: WorkspaceRole
  tankerId: string
  siteId: SiteId
}

export const roleStateKey = "aquadispatch-role-state"

const validRoles = new Set<string>(workspaceRoles.map(({ id }) => id))
const validSiteIds = new Set<string>(sites.map(({ id }) => id))

export function defaultRoleState(): RoleState {
  return { role: "coordinator", tankerId: "T-01", siteId: "cedar" }
}

export function loadRoleState(getStorage: () => Storage): RoleState {
  const fallback = defaultRoleState()
  try {
    const raw = getStorage().getItem(roleStateKey)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<RoleState>
    const role = typeof parsed.role === "string" && validRoles.has(parsed.role)
      ? (parsed.role as WorkspaceRole)
      : fallback.role
    const tankerId = typeof parsed.tankerId === "string" && /^T-\d+$/.test(parsed.tankerId)
      ? parsed.tankerId
      : fallback.tankerId
    const siteId = typeof parsed.siteId === "string" && validSiteIds.has(parsed.siteId)
      ? (parsed.siteId as SiteId)
      : fallback.siteId
    return { role, tankerId, siteId }
  } catch {
    return fallback
  }
}

export function saveRoleState(getStorage: () => Storage, state: RoleState) {
  try {
    getStorage().setItem(roleStateKey, JSON.stringify(state))
  } catch {
    // Session-only fallback when browser storage is blocked.
  }
}

export function clearRoleState(getStorage: () => Storage) {
  try {
    getStorage().removeItem(roleStateKey)
  } catch {
    // Ignore storage failures when storage is unavailable.
  }
}

export interface DriverTripSummary {
  trip: Trip
  destination?: RequestRecord
  receipt?: Receipt
  incident?: Incident
}

export interface DriverView {
  tanker: TankerRecord
  activeTrip?: Trip
  destination?: RequestRecord
  openIncident?: Incident
  relatedIncidents: Incident[]
  trips: DriverTripSummary[]
  canReportBreakdown: boolean
  breakdownBlockedReason?: string
  canReportArrival: boolean
  arrivalBlockedReason?: string
}

export function selectDriverView(scenario: Scenario, view: Operations, tankerId: string): DriverView {
  const tanker = view.tankers.find(({ id }) => id === tankerId) ?? view.tankers[0]
  const activeTrip = tanker.trip
  const destination = activeTrip ? view.requests.find(({ id }) => id === activeTrip.requestId) : undefined
  const openIncident = activeTrip
    ? view.openIncidents.find(({ tripId }) => tripId === activeTrip.id)
    : undefined

  const relatedIncidents = scenario.incidents
    .filter(({ failedTankerId, replacement }) =>
      failedTankerId === tanker.id || replacement?.tankerId === tanker.id)
    .sort((a, b) => b.openedAt - a.openedAt || b.id.localeCompare(a.id))

  const receiptsByTrip = new Map(scenario.receipts.map((receipt) => [receipt.tripId, receipt]))
  const incidentsByTrip = new Map(scenario.incidents.map((incident) => [incident.tripId, incident]))

  const trips = scenario.trips
    .filter((trip) => {
      if (trip.tankerId === tanker.id) return true
      const incident = incidentsByTrip.get(trip.id)
      return incident?.failedTankerId === tanker.id
    })
    .map((trip): DriverTripSummary => ({
      trip,
      destination: view.requests.find(({ id }) => id === trip.requestId),
      receipt: receiptsByTrip.get(trip.id),
      incident: incidentsByTrip.get(trip.id),
    }))
    .sort((a, b) => {
      if (a.trip.id === activeTrip?.id) return -1
      if (b.trip.id === activeTrip?.id) return 1
      return b.trip.id.localeCompare(a.trip.id, "en", { numeric: true })
    })

  const breakdownRestrictionMessage = activeTrip
    ? breakdownRestriction(activeTrip, scenario.incidents)
    : `${tanker.id} has no active en-route trip`

  const arrivalBlockedReason = !activeTrip
    ? `${tanker.id} has no active en-route trip`
    : activeTrip.state !== "en route"
      ? `${activeTrip.id} is ${activeTrip.state}`
      : undefined

  return {
    tanker,
    activeTrip,
    destination,
    openIncident,
    relatedIncidents,
    trips,
    canReportBreakdown: Boolean(activeTrip && !breakdownRestrictionMessage),
    breakdownBlockedReason: breakdownRestrictionMessage,
    canReportArrival: Boolean(activeTrip && !arrivalBlockedReason),
    arrivalBlockedReason,
  }
}

export interface SiteRequestView {
  request: RequestRecord
  activeTrip?: Trip
  trips: Trip[]
  receipts: Receipt[]
  openIncident?: Incident
  resolvedIncidents: Incident[]
}

export interface SiteVerificationItem {
  trip: Trip
  request: RequestRecord
}

export interface SiteView {
  site: Site
  requests: SiteRequestView[]
  awaitingReceiptTrips: SiteVerificationItem[]
  summary: {
    queuedCount: number
    activeTripCount: number
    awaitingReceiptCount: number
    requestedLitres: number
    deliveredLitres: number
    outstandingLitres: number
  }
}

export function selectSiteView(scenario: Scenario, view: Operations, siteId: SiteId): SiteView {
  const site = sites.find(({ id }) => id === siteId) ?? sites[0]
  const siteRequests = view.requests.filter((request) => request.siteId === site.id)
  const receiptsByTrip = new Map(scenario.receipts.map((receipt) => [receipt.tripId, receipt]))

  const requests: SiteRequestView[] = siteRequests.map((request) => {
    const trips = scenario.trips.filter(({ requestId }) => requestId === request.id)
    const activeTrip = view.activeTrips.find(({ requestId }) => requestId === request.id)
    const tripIds = new Set(trips.map(({ id }) => id))
    const receipts = trips
      .map(({ id }) => receiptsByTrip.get(id))
      .filter((receipt): receipt is Receipt => Boolean(receipt))
    const relatedIncidents = scenario.incidents.filter(({ tripId }) => tripIds.has(tripId))
    const openIncident = activeTrip
      ? relatedIncidents.find(({ tripId, resolvedAt }) => tripId === activeTrip.id && resolvedAt === null)
      : undefined
    const resolvedIncidents = relatedIncidents
      .filter(({ resolvedAt }) => resolvedAt !== null)
      .sort((a, b) => (b.resolvedAt ?? 0) - (a.resolvedAt ?? 0))

    return {
      request,
      activeTrip,
      trips,
      receipts,
      openIncident,
      resolvedIncidents,
    }
  })

  const awaitingReceiptTrips: SiteVerificationItem[] = requests.flatMap(({ request, activeTrip }) =>
    activeTrip && activeTrip.state === "awaiting receipt" && !receiptsByTrip.has(activeTrip.id)
      ? [{ trip: activeTrip, request }]
      : [],
  )

  return {
    site,
    requests,
    awaitingReceiptTrips,
    summary: {
      queuedCount: siteRequests.filter(({ status }) => status === "queued").length,
      activeTripCount: requests.filter(({ activeTrip }) => Boolean(activeTrip)).length,
      awaitingReceiptCount: awaitingReceiptTrips.length,
      requestedLitres: siteRequests.reduce((sum, { requestedLitres }) => sum + requestedLitres, 0),
      deliveredLitres: siteRequests.reduce((sum, { delivered }) => sum + delivered, 0),
      outstandingLitres: siteRequests.reduce((sum, { outstanding }) => sum + Math.max(0, outstanding), 0),
    },
  }
}
