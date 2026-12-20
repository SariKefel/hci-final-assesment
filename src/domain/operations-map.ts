import { queryRequests } from "./request-query"
import {
  sites,
  type FleetStatus,
  type Operations,
  type RequestRecord,
  type RequestStatus,
  type Site,
  type SiteId,
  type TankerRecord,
  type Trip,
} from "./scenario"

export type Coordinates = readonly [number, number]

export const siteCoordinates: Record<SiteId, Coordinates> = {
  cedar: [101.608, 3.112],
  bay: [101.445, 3.044],
  lake: [101.582, 3.074],
  hill: [101.472, 3.068],
}

export const depotCoordinates: Record<string, Coordinates> = {
  "T-01": [101.635, 3.124],
  "T-02": [101.525, 3.088],
  "T-03": [101.615, 3.058],
  "T-04": [101.505, 3.095],
}

export const defaultDepotCoordinates: Coordinates = [101.555, 3.085]
export const maintenanceYardCoordinates: Coordinates = [101.545, 3.138]
export const mapDefaultCenter: Coordinates = [101.54, 3.09]
export const mapDefaultBounds: readonly [Coordinates, Coordinates] = [
  [101.425, 3.028],
  [101.655, 3.155],
]

export type MapSelection =
  | { kind: "request"; id: string }
  | { kind: "tanker"; id: string }

export function resolveMapSelectedTrip(view: Operations, selected?: MapSelection): Trip | undefined {
  if (!selected) return undefined
  if (selected.kind === "request") {
    return view.activeTrips.find(({ requestId }) => requestId === selected.id)
  }
  return view.tankers.find(({ id }) => id === selected.id)?.trip
}

export type MapLayerFilter = "all" | "sites" | "tankers"
export type MapStatusFilter = RequestStatus | FleetStatus | "outstanding"

export interface OperationsMapFilters {
  search?: string
  kind?: MapLayerFilter
  district?: Site["district"]
  siteId?: SiteId
  status?: MapStatusFilter
}

export interface SiteMapMarker {
  site: Site
  coordinates: Coordinates
  requests: readonly RequestRecord[]
  primaryRequest: RequestRecord
  extraCount: number
  outstanding: number
  status: RequestStatus
  hasCritical: boolean
}

export interface TankerMapItem {
  tanker: TankerRecord
  coordinates: Coordinates
  destinationRequest?: RequestRecord
}

export interface RouteMapSegment {
  tripId: string
  requestId: string
  tankerId: string
  state: Exclude<Trip["state"], "completed">
  from: Coordinates
  to: Coordinates
}

export interface OperationsMapProjection {
  requests: readonly RequestRecord[]
  siteMarkers: readonly SiteMapMarker[]
  tankers: readonly TankerMapItem[]
  routes: readonly RouteMapSegment[]
  hasActiveFilters: boolean
  emptyQueue: boolean
  noMatches: boolean
}

const fleetStatuses = new Set<FleetStatus>(["available", "assigned", "out of service"])
const requestStatuses = new Set<RequestStatus | "outstanding">([
  "queued",
  "en route",
  "blocked",
  "awaiting receipt",
  "fulfilled",
  "outstanding",
])
const siteStatusSeverity: Record<RequestStatus, number> = {
  blocked: 0,
  queued: 1,
  "awaiting receipt": 2,
  "en route": 3,
  fulfilled: 4,
}

function midpoint(a: Coordinates, b: Coordinates): Coordinates {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
}

function tankerDepot(tankerId: string): Coordinates {
  return depotCoordinates[tankerId] ?? defaultDepotCoordinates
}

function tankerPosition(
  tanker: TankerRecord,
  destinationRequest?: RequestRecord,
): Coordinates {
  if (tanker.outOfService) return maintenanceYardCoordinates
  const depot = tankerDepot(tanker.id)
  if (!tanker.trip || !destinationRequest) return depot
  const destination = siteCoordinates[destinationRequest.siteId]
  if (tanker.trip.state === "awaiting receipt") return destination
  return midpoint(depot, destination)
}

function isFleetStatus(status: MapStatusFilter | undefined): status is FleetStatus {
  return status !== undefined && fleetStatuses.has(status as FleetStatus)
}

function isRequestStatus(status: MapStatusFilter | undefined): status is RequestStatus | "outstanding" {
  return status !== undefined && requestStatuses.has(status as RequestStatus | "outstanding")
}

export function selectOperationsMap(
  view: Operations,
  filters: OperationsMapFilters = {},
): OperationsMapProjection {
  const search = filters.search?.trim().toLowerCase() ?? ""
  const kind = filters.kind ?? "all"
  const { district, siteId, status } = filters
  const hasActiveFilters = Boolean(search || kind !== "all" || district || siteId || status)

  const requestsById = new Map(view.requests.map((request) => [request.id, request]))
  const showSites = kind !== "tankers"
  const showTankers = kind !== "sites"

  const orderedRequests = queryRequests(view.requests, {
    search: search || undefined,
    district,
    status: isRequestStatus(status) ? status : undefined,
  })
  const requests = showSites && !isFleetStatus(status)
    ? orderedRequests.filter((request) => !siteId || request.siteId === siteId)
    : []

  const siteMarkers: SiteMapMarker[] = showSites
    ? sites.flatMap((site) => {
        const matching = requests.filter((request) => request.siteId === site.id)
        if (!matching.length) return []
        const primaryRequest = [...matching].sort((a, b) =>
          siteStatusSeverity[a.status] - siteStatusSeverity[b.status] ||
          Number(b.priority === "critical") - Number(a.priority === "critical") ||
          (a.priorityRank ?? Infinity) - (b.priorityRank ?? Infinity),
        )[0]
        return [{
          site,
          coordinates: siteCoordinates[site.id],
          requests: matching,
          primaryRequest,
          extraCount: Math.max(0, matching.length - 1),
          outstanding: matching.reduce((total, record) => total + Math.max(0, record.outstanding), 0),
          status: primaryRequest.status,
          hasCritical: matching.some(({ priority, status: requestStatus }) => priority === "critical" && requestStatus === "queued"),
        }]
      })
    : []

  const tankers: TankerMapItem[] = showTankers
    ? view.tankers.flatMap((tanker) => {
        const destinationRequest = tanker.trip ? requestsById.get(tanker.trip.requestId) : undefined
        if (district && destinationRequest?.site.district !== district) return []
        if (siteId && destinationRequest?.siteId !== siteId) return []
        if (isFleetStatus(status) && tanker.status !== status) return []
        if (isRequestStatus(status)) {
          if (status === "outstanding") {
            if (!destinationRequest || destinationRequest.outstanding <= 0) return []
          } else if (destinationRequest?.status !== status) {
            return []
          }
        }
        if (search) {
          const haystacks = [
            tanker.id,
            tanker.status,
            tanker.position,
            tanker.trip?.id,
            destinationRequest?.id,
            destinationRequest?.site.name,
            destinationRequest?.site.district,
          ]
          if (!haystacks.some((value) => value?.toLowerCase().includes(search))) return []
        }
        return [{
          tanker,
          coordinates: tankerPosition(tanker, destinationRequest),
          destinationRequest,
        }]
      })
    : []

  const visibleRequestIds = new Set(requests.map(({ id }) => id))
  const visibleTankerIds = new Set(tankers.map(({ tanker }) => tanker.id))

  const routes: RouteMapSegment[] = view.activeTrips.flatMap((trip) => {
    if (trip.state === "completed") return []
    const request = requestsById.get(trip.requestId)
    if (!request) return []
    const included =
      (showSites && visibleRequestIds.has(trip.requestId)) ||
      (showTankers && visibleTankerIds.has(trip.tankerId))
    if (!included) return []
    const tanker = view.tankers.find(({ id }) => id === trip.tankerId)
    const from = tanker?.outOfService ? maintenanceYardCoordinates : tankerDepot(trip.tankerId)
    return [{
      tripId: trip.id,
      requestId: trip.requestId,
      tankerId: trip.tankerId,
      state: trip.state,
      from,
      to: siteCoordinates[request.siteId],
    }]
  })

  const totalVisible = requests.length + tankers.length
  const queueEmpty = !view.requests.some((request) => request.status === "queued")
  const hasNarrowingFilter = Boolean(search || district || siteId)
  const emptyQueue = totalVisible === 0 && (
    (status === "queued" && kind !== "tankers" && !hasNarrowingFilter && queueEmpty) ||
    (!hasActiveFilters && view.requests.length === 0 && view.tankers.length === 0)
  )
  const noMatches = totalVisible === 0 && !emptyQueue

  return {
    requests,
    siteMarkers,
    tankers,
    routes,
    hasActiveFilters,
    emptyQueue,
    noMatches,
  }
}
