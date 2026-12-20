import { expect, test } from "bun:test"
import { selectDistrictAnalytics } from "./analytics"
import { advanceClock } from "./commands"
import { confirmDispatch } from "./dispatch"
import { confirmReplacement, triggerBreakdown } from "./incidents"
import { confirmReceipt } from "./receipts"
import { createDemoScenario, minute } from "./scenario"

test("computes seeded district totals, oldest queued waits, and counts at reset", () => {
  const analytics = selectDistrictAnalytics(createDemoScenario())

  expect(analytics.districts.map(({ district }) => district)).toEqual(["Petaling", "Klang"])
  expect(analytics.districts[0]).toMatchObject({
    district: "Petaling",
    requestCount: 2,
    queuedCount: 2,
    activeCount: 0,
    fulfilledCount: 0,
    requestedLitres: 15_000,
    deliveredLitres: 0,
    outstandingLitres: 15_000,
    oldestQueuedWaitMinutes: 180,
    oldestQueuedRequest: { id: "R-101" },
  })
  expect(analytics.districts[1]).toMatchObject({
    district: "Klang",
    requestCount: 2,
    queuedCount: 1,
    activeCount: 1,
    fulfilledCount: 0,
    requestedLitres: 7_000,
    deliveredLitres: 0,
    outstandingLitres: 7_000,
    oldestQueuedWaitMinutes: 30,
    oldestQueuedRequest: { id: "R-102" },
  })
  expect(analytics.totals).toMatchObject({
    requestCount: 4,
    queuedCount: 3,
    activeCount: 1,
    fulfilledCount: 0,
    requestedLitres: 22_000,
    deliveredLitres: 0,
    outstandingLitres: 22_000,
    oldestQueuedWaitMinutes: 180,
  })
})

test("reconciles partial and final receipts without double-counting original demand across two trips", () => {
  const start = createDemoScenario()
  const firstDispatch = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!firstDispatch.ok) throw new Error("Expected dispatch")
  const at0905 = advanceClock(firstDispatch.scenario, firstDispatch.scenario.now + 5 * minute)
  if (!at0905.ok) throw new Error("Expected 09:05")
  const broken = triggerBreakdown(at0905.scenario, firstDispatch.trip)
  if (!broken.ok) throw new Error("Expected breakdown")
  const replaced = confirmReplacement(broken.scenario, {
    incidentId: broken.incident.id,
    instanceId: broken.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected replacement")
  const arrived1 = advanceClock(replaced.scenario, Date.parse("2026-12-17T09:35:00+08:00"))
  if (!arrived1.ok) throw new Error("Expected arrival")
  const receipt1 = confirmReceipt(arrived1.scenario, {
    tripId: "D-101",
    instanceId: firstDispatch.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-03",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })
  if (!receipt1.ok) throw new Error("Expected partial receipt")

  // After partial receipt: total outstanding 18,500 L; Petaling 11,500 L outstanding, 3,500 L delivered, 15,000 L original demand
  const afterPartial = selectDistrictAnalytics(receipt1.scenario)
  expect(afterPartial.totals).toMatchObject({
    requestedLitres: 22_000,
    deliveredLitres: 3_500,
    outstandingLitres: 18_500,
  })
  expect(afterPartial.districts[0]).toMatchObject({
    district: "Petaling",
    requestCount: 2,
    queuedCount: 2,
    fulfilledCount: 0,
    requestedLitres: 15_000,
    deliveredLitres: 3_500,
    outstandingLitres: 11_500,
    oldestQueuedWaitMinutes: 215,
    oldestQueuedRequest: { id: "R-101" },
  })

  // Dispatch T-02 for remaining 1,500 L, arrive at 09:50 MYT, confirm 1,500 L
  const secondDispatch = confirmDispatch(receipt1.scenario, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 1_500,
    tankerId: "T-02",
    eta: Date.parse("2026-12-17T09:50:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!secondDispatch.ok) throw new Error("Expected second dispatch")
  const arrived2 = advanceClock(secondDispatch.scenario, Date.parse("2026-12-17T09:50:00+08:00"))
  if (!arrived2.ok) throw new Error("Expected 09:50 arrival")
  const receipt2 = confirmReceipt(arrived2.scenario, {
    tripId: "D-102",
    instanceId: secondDispatch.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-02",
    plannedLitres: 1_500,
    deliveredLitres: 1_500,
  })
  if (!receipt2.ok) throw new Error("Expected final receipt")

  const afterFinal = selectDistrictAnalytics(receipt2.scenario)
  expect(afterFinal.totals).toMatchObject({
    requestedLitres: 22_000,
    deliveredLitres: 5_000,
    outstandingLitres: 17_000,
  })
  expect(afterFinal.districts[0]).toMatchObject({
    district: "Petaling",
    requestCount: 2,
    queuedCount: 1,
    activeCount: 0,
    fulfilledCount: 1,
    requestedLitres: 15_000,
    deliveredLitres: 5_000,
    outstandingLitres: 10_000,
    oldestQueuedWaitMinutes: 125,
    oldestQueuedRequest: { id: "R-103" },
  })
  expect(afterFinal.districts[0].requests.find(({ id }) => id === "R-101")).toMatchObject({
    tripCount: 2,
    delivered: 5_000,
    outstanding: 0,
  })
})

test("distinguishes null wait (no queued requests) from a 0-minute queued wait", () => {
  const start = createDemoScenario()
  const dispatchedBay = confirmDispatch(start, {
    requestId: "R-102",
    destination: "Bay Clinic",
    plannedLitres: 4_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
  })
  if (!dispatchedBay.ok) throw new Error("Expected R-102 dispatch")

  const noneQueued = selectDistrictAnalytics(dispatchedBay.scenario)
  expect(noneQueued.districts.find(({ district }) => district === "Klang")).toMatchObject({
    district: "Klang",
    queuedCount: 0,
    activeCount: 2,
    oldestQueuedWaitMinutes: null,
    oldestQueuedRequest: undefined,
  })

  const withFreshKlang = {
    ...dispatchedBay.scenario,
    requests: [
      ...dispatchedBay.scenario.requests,
      {
        id: "R-105",
        siteId: "bay" as const,
        createdAt: dispatchedBay.scenario.now,
        requestedLitres: 1_000,
        priority: "standard" as const,
        history: [{ at: dispatchedBay.scenario.now, description: "Request added to the queue." }],
      },
    ],
  }
  const freshQueued = selectDistrictAnalytics(withFreshKlang)
  expect(freshQueued.districts.find(({ district }) => district === "Klang")).toMatchObject({
    district: "Klang",
    queuedCount: 1,
    oldestQueuedWaitMinutes: 0,
    oldestQueuedRequest: { id: "R-105" },
  })
})
