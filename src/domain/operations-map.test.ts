import { expect, test } from "bun:test"
import { advanceClock } from "./commands"
import { confirmDispatch } from "./dispatch"
import { confirmReplacement, triggerBreakdown } from "./incidents"
import { selectOperationsMap, siteCoordinates, depotCoordinates, maintenanceYardCoordinates } from "./operations-map"
import { createDemoScenario, minute, selectOperations, type Scenario } from "./scenario"

test("projects synthetic Klang Valley coordinates, discrete tanker positions, and active routes from scenario state", () => {
  const start = createDemoScenario()
  const initialMap = selectOperationsMap(selectOperations(start))

  // All four fictional sites have distinct synthetic Klang Valley coordinates.
  expect(initialMap.siteMarkers).toHaveLength(4)
  for (const marker of initialMap.siteMarkers) {
    const [lng, lat] = marker.coordinates
    expect(lng).toBeGreaterThan(101.3)
    expect(lng).toBeLessThan(101.8)
    expect(lat).toBeGreaterThan(2.9)
    expect(lat).toBeLessThan(3.3)
  }

  // At reset: T-01 is available at its staging depot, T-04 is en route (midpoint to Hill Court), T-05 is out of service at North maintenance yard.
  const t01 = initialMap.tankers.find(({ tanker }) => tanker.id === "T-01")
  const t04 = initialMap.tankers.find(({ tanker }) => tanker.id === "T-04")
  const t05 = initialMap.tankers.find(({ tanker }) => tanker.id === "T-05")
  expect(t01?.coordinates).toEqual(depotCoordinates["T-01"])
  expect(t05?.coordinates).toEqual(maintenanceYardCoordinates)
  expect(t04?.coordinates).toEqual([
    (depotCoordinates["T-04"][0] + siteCoordinates.hill[0]) / 2,
    (depotCoordinates["T-04"][1] + siteCoordinates.hill[1]) / 2,
  ])

  // Active route connects T-04's current route to Hill Court in en-route state.
  expect(initialMap.routes).toEqual([
    expect.objectContaining({
      tripId: "D-100",
      requestId: "R-104",
      tankerId: "T-04",
      state: "en route",
      from: depotCoordinates["T-04"],
      to: siteCoordinates.hill,
    }),
  ])

  // Dispatch T-01 to R-101 -> moves T-01 to midpoint towards Cedar Flats.
  const dispatched = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!dispatched.ok) throw new Error("Expected dispatch to succeed")

  const afterDispatch = selectOperationsMap(selectOperations(dispatched.scenario))
  expect(afterDispatch.tankers.find(({ tanker }) => tanker.id === "T-01")?.coordinates).toEqual([
    (depotCoordinates["T-01"][0] + siteCoordinates.cedar[0]) / 2,
    (depotCoordinates["T-01"][1] + siteCoordinates.cedar[1]) / 2,
  ])

  // Breakdown at 09:05 -> T-01 moves to North maintenance yard, D-101 route becomes blocked.
  const at0905 = advanceClock(dispatched.scenario, dispatched.scenario.now + 5 * minute)
  if (!at0905.ok) throw new Error("Expected advance to 09:05")
  const broken = triggerBreakdown(at0905.scenario, dispatched.trip)
  if (!broken.ok) throw new Error("Expected breakdown")

  const afterBreakdown = selectOperationsMap(selectOperations(broken.scenario))
  expect(afterBreakdown.tankers.find(({ tanker }) => tanker.id === "T-01")?.coordinates).toEqual(maintenanceYardCoordinates)
  expect(afterBreakdown.routes.find(({ tripId }) => tripId === "D-101")).toMatchObject({
    state: "blocked",
    tankerId: "T-01",
    to: siteCoordinates.cedar,
  })

  // Replacement with T-03 -> T-03 moves to midpoint toward Cedar Flats, route resumes en route.
  const replaced = confirmReplacement(broken.scenario, {
    incidentId: broken.incident.id,
    instanceId: broken.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected replacement")

  const afterReplacement = selectOperationsMap(selectOperations(replaced.scenario))
  expect(afterReplacement.tankers.find(({ tanker }) => tanker.id === "T-03")?.coordinates).toEqual([
    (depotCoordinates["T-03"][0] + siteCoordinates.cedar[0]) / 2,
    (depotCoordinates["T-03"][1] + siteCoordinates.cedar[1]) / 2,
  ])
  expect(afterReplacement.routes.find(({ tripId }) => tripId === "D-101")).toMatchObject({
    state: "en route",
    tankerId: "T-03",
  })

  // Advance to T-03 arrival (09:35) -> T-03 moves to Cedar Flats destination, route state becomes awaiting receipt.
  const arrived = advanceClock(replaced.scenario, Date.parse("2026-12-17T09:35:00+08:00"))
  if (!arrived.ok) throw new Error("Expected arrival")
  const afterArrival = selectOperationsMap(selectOperations(arrived.scenario))
  expect(afterArrival.tankers.find(({ tanker }) => tanker.id === "T-03")?.coordinates).toEqual(siteCoordinates.cedar)
  expect(afterArrival.routes.find(({ tripId }) => tripId === "D-101")?.state).toBe("awaiting receipt")

  // Completing the trip with a receipt returns T-03 to its staging depot and clears its active route.
  const completedScenario: Scenario = {
    ...arrived.scenario,
    trips: arrived.scenario.trips.map((trip) => trip.id === "D-101" ? { ...trip, state: "completed" } : trip),
    receipts: [...arrived.scenario.receipts, { tripId: "D-101", litres: 5_000, confirmedAt: arrived.scenario.now }],
  }
  const afterReceipt = selectOperationsMap(selectOperations(completedScenario))
  expect(afterReceipt.tankers.find(({ tanker }) => tanker.id === "T-03")?.coordinates).toEqual(depotCoordinates["T-03"])
  expect(afterReceipt.routes.find(({ tripId }) => tripId === "D-101")).toBeUndefined()
})

test("synchronizes search, layer, site/district, and status filters across requests, site markers, tankers, and routes", () => {
  const start = createDemoScenario()
  const view = selectOperations(start)

  // Search for Cedar Flats matches R-101, Cedar Flats marker, and T-01 (Cedar depot)
  const cedarSearch = selectOperationsMap(view, { search: "cedar" })
  expect(cedarSearch.hasActiveFilters).toBe(true)
  expect(cedarSearch.requests.map(({ id }) => id)).toEqual(["R-101"])
  expect(cedarSearch.siteMarkers.map(({ site }) => site.id)).toEqual(["cedar"])
  expect(cedarSearch.tankers.map(({ tanker }) => tanker.id)).toEqual(["T-01"])
  expect(cedarSearch.routes).toEqual([])

  // Kind filter: sites hides tankers; tankers hides site requests & markers
  const sitesOnly = selectOperationsMap(view, { kind: "sites" })
  expect(sitesOnly.requests).toHaveLength(4)
  expect(sitesOnly.siteMarkers).toHaveLength(4)
  expect(sitesOnly.tankers).toHaveLength(0)

  const tankersOnly = selectOperationsMap(view, { kind: "tankers" })
  expect(tankersOnly.requests).toHaveLength(0)
  expect(tankersOnly.siteMarkers).toHaveLength(0)
  expect(tankersOnly.tankers).toHaveLength(5)
  expect(tankersOnly.routes).toHaveLength(1)

  // District filter: Klang shows Bay Clinic & Hill Court requests and T-04 serving Hill Court
  const klang = selectOperationsMap(view, { district: "Klang" })
  expect(klang.requests.map(({ id }) => id)).toEqual(["R-102", "R-104"])
  expect(klang.siteMarkers.map(({ site }) => site.id)).toEqual(["bay", "hill"])
  expect(klang.tankers.map(({ tanker }) => tanker.id)).toEqual(["T-04"])
  expect(klang.routes.map(({ tripId }) => tripId)).toEqual(["D-100"])

  // Site filter: hill shows only R-104 and T-04
  const hill = selectOperationsMap(view, { siteId: "hill" })
  expect(hill.requests.map(({ id }) => id)).toEqual(["R-104"])
  expect(hill.siteMarkers.map(({ site }) => site.id)).toEqual(["hill"])
  expect(hill.tankers.map(({ tanker }) => tanker.id)).toEqual(["T-04"])

  // Request status filter ("en route") shows R-104, its site marker, linked tanker T-04, and route D-100
  const enRoute = selectOperationsMap(view, { status: "en route" })
  expect(enRoute.requests.map(({ id }) => id)).toEqual(["R-104"])
  expect(enRoute.tankers.map(({ tanker }) => tanker.id)).toEqual(["T-04"])
  expect(enRoute.routes.map(({ tripId }) => tripId)).toEqual(["D-100"])

  // Fleet status filter ("out of service") shows T-05 and no sites
  const oos = selectOperationsMap(view, { status: "out of service" })
  expect(oos.requests).toEqual([])
  expect(oos.siteMarkers).toEqual([])
  expect(oos.tankers.map(({ tanker }) => tanker.id)).toEqual(["T-05"])

  // No matching records sets noMatches=true and emptyQueue=false
  const noMatch = selectOperationsMap(view, { search: "Nonexistent site" })
  expect(noMatch.hasActiveFilters).toBe(true)
  expect(noMatch.noMatches).toBe(true)
  expect(noMatch.emptyQueue).toBe(false)
})

test("groups multiple requests at the same site into one marker with +N count and distinguishes empty queue from filtered no-matches", () => {
  const start = createDemoScenario()
  const withSecondCedar: Scenario = {
    ...start,
    requests: [
      ...start.requests,
      {
        id: "R-105",
        siteId: "cedar",
        createdAt: start.now,
        requestedLitres: 2_000,
        priority: "critical",
        history: [{ at: start.now, description: "Request added to the queue." }],
      },
    ],
  }

  const map = selectOperationsMap(selectOperations(withSecondCedar))
  expect(map.siteMarkers).toHaveLength(4)
  const cedar = map.siteMarkers.find(({ site }) => site.id === "cedar")
  expect(cedar).toMatchObject({
    extraCount: 1,
    outstanding: 7_000,
    hasCritical: true,
    primaryRequest: { id: "R-105" },
  })
  expect(cedar?.requests.map(({ id }) => id)).toEqual(["R-105", "R-101"])

  // When no requests are queued at all and user filters by "queued", emptyQueue is true and noMatches is false.
  const allFulfilled: Scenario = {
    ...start,
    trips: [
      ...start.trips,
      { id: "D-101", requestId: "R-101", tankerId: "T-01", plannedLitres: 5000, state: "completed", eta: start.now, history: [] },
      { id: "D-102", requestId: "R-102", tankerId: "T-02", plannedLitres: 4000, state: "completed", eta: start.now, history: [] },
      { id: "D-103", requestId: "R-103", tankerId: "T-03", plannedLitres: 10000, state: "completed", eta: start.now, history: [] },
    ],
    receipts: [
      { tripId: "D-101", litres: 5000, confirmedAt: start.now },
      { tripId: "D-102", litres: 4000, confirmedAt: start.now },
      { tripId: "D-103", litres: 10000, confirmedAt: start.now },
    ],
  }
  const queuedView = selectOperationsMap(selectOperations(allFulfilled), { status: "queued" })
  expect(queuedView.requests).toHaveLength(0)
  expect(queuedView.emptyQueue).toBe(true)
  expect(queuedView.noMatches).toBe(false)

  // With kind="sites" and search="Nonexistent", it's a filtered no-match, not an empty queue.
  const filteredOut = selectOperationsMap(selectOperations(allFulfilled), { status: "queued", search: "Cedar" })
  expect(filteredOut.emptyQueue).toBe(false)
  expect(filteredOut.noMatches).toBe(true)

  // Once a critical site is dispatched or fulfilled, its marker reflects active/fulfilled status instead of staying queued-critical.
  const dispatchedBay = confirmDispatch(start, {
    requestId: "R-102",
    destination: "Bay Clinic",
    plannedLitres: 4_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
  })
  if (!dispatchedBay.ok) throw new Error("Expected Bay Clinic dispatch to succeed")
  const bayAfterDispatch = selectOperationsMap(selectOperations(dispatchedBay.scenario))
    .siteMarkers.find(({ site }) => site.id === "bay")
  expect(bayAfterDispatch).toMatchObject({ status: "en route", hasCritical: false })
})


