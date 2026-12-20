import { oldestFirst, selectOperations, sites, type RequestRecord, type Scenario, type Site } from "./scenario"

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
  tripCount: number
  receiptCount: number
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

export function selectDistrictAnalytics(scenario: Scenario): DistrictAnalytics {
  const view = selectOperations(scenario)
  const requestDistrict = new Map<string, District>(
    view.requests.map((request) => [request.id, request.site.district]),
  )
  const tripDistrict = new Map<string, District>()
  const tripCountByDistrict = new Map<District, number>()
  const receiptCountByDistrict = new Map<District, number>()
  const deliveredByDistrict = new Map<District, number>()

  for (const trip of scenario.trips) {
    const district = requestDistrict.get(trip.requestId)
    if (!district) continue
    tripDistrict.set(trip.id, district)
    tripCountByDistrict.set(district, (tripCountByDistrict.get(district) ?? 0) + 1)
  }

  for (const receipt of scenario.receipts) {
    const district = tripDistrict.get(receipt.tripId)
    if (!district) continue
    deliveredByDistrict.set(district, (deliveredByDistrict.get(district) ?? 0) + receipt.litres)
    receiptCountByDistrict.set(district, (receiptCountByDistrict.get(district) ?? 0) + 1)
  }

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
      deliveredLitres: deliveredByDistrict.get(district) ?? 0,
      outstandingLitres: requests.reduce((sum, { outstanding }) => sum + Math.max(0, outstanding), 0),
      oldestQueuedWaitMinutes: oldestQueuedRequest ? oldestQueuedRequest.ageMinutes : null,
      oldestQueuedRequest,
      requests,
      tripCount: tripCountByDistrict.get(district) ?? 0,
      receiptCount: receiptCountByDistrict.get(district) ?? 0,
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
