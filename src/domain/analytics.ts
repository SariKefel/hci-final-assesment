import { oldestFirst, selectOperations, sites, type Operations, type RequestRecord, type Scenario, type Site } from "./scenario"

export type District = Site["district"]

export const districts: readonly District[] = [...new Set(sites.map(({ district }) => district))]

export interface DistrictSummary {
  district: District
  requestCount: number
  queuedCount: number
  activeCount: number
  fulfilledCount: number
  requestedLitres: number
  deliveredLitres: number
  outstandingLitres: number
  oldestQueuedWaitMinutes: number | null
  oldestQueuedRequest?: RequestRecord
  requests: readonly RequestRecord[]
}

export interface DistrictAnalytics {
  districts: readonly DistrictSummary[]
  totals: {
    requestCount: number
    queuedCount: number
    activeCount: number
    fulfilledCount: number
    requestedLitres: number
    deliveredLitres: number
    outstandingLitres: number
    oldestQueuedWaitMinutes: number | null
    oldestQueuedRequest?: RequestRecord
  }
}

export function selectDistrictAnalytics(scenario: Scenario, view: Operations = selectOperations(scenario)): DistrictAnalytics {
  const summaries: DistrictSummary[] = districts.map((district) => {
    const requests = view.requests.filter((request) => request.site.district === district)
    const queued = requests.filter(({ status }) => status === "queued").sort(oldestFirst)
    const active = requests.filter(({ status }) => status !== "queued" && status !== "fulfilled")
    const fulfilled = requests.filter(({ status }) => status === "fulfilled")
    const oldestQueuedRequest = queued[0]

    return {
      district,
      requestCount: requests.length,
      queuedCount: queued.length,
      activeCount: active.length,
      fulfilledCount: fulfilled.length,
      requestedLitres: requests.reduce((sum, { requestedLitres }) => sum + requestedLitres, 0),
      deliveredLitres: requests.reduce((sum, { delivered }) => sum + delivered, 0),
      outstandingLitres: requests.reduce((sum, { outstanding }) => sum + Math.max(0, outstanding), 0),
      oldestQueuedWaitMinutes: oldestQueuedRequest ? oldestQueuedRequest.ageMinutes : null,
      oldestQueuedRequest,
      requests,
    }
  })

  return {
    districts: summaries,
    totals: {
      requestCount: view.requests.length,
      queuedCount: view.summary.queued,
      activeCount: view.requests.filter(({ status }) => status !== "queued" && status !== "fulfilled").length,
      fulfilledCount: view.requests.filter(({ status }) => status === "fulfilled").length,
      requestedLitres: view.requests.reduce((sum, { requestedLitres }) => sum + requestedLitres, 0),
      deliveredLitres: summaries.reduce((sum, { deliveredLitres }) => sum + deliveredLitres, 0),
      outstandingLitres: view.summary.outstanding,
      oldestQueuedWaitMinutes: view.oldest ? view.oldest.ageMinutes : null,
      oldestQueuedRequest: view.oldest,
    },
  }
}
