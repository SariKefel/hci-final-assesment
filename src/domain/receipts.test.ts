import { expect, test } from "bun:test"
import { advanceClock, correctRequest } from "./commands"
import { confirmDispatch } from "./dispatch"
import { confirmReplacement, triggerBreakdown } from "./incidents"
import { confirmReceipt, validateReceiptLitres } from "./receipts"
import { createDemoScenario, minute, selectOperations } from "./scenario"

test("receipt validation requires positive whole litres up to the planned volume", () => {
  expect(validateReceiptLitres("", 5_000)).toEqual({
    ok: false,
    error: "Enter the delivered litres.",
  })
  expect(validateReceiptLitres("   ", 5_000)).toEqual({
    ok: false,
    error: "Enter the delivered litres.",
  })

  for (const invalid of ["0", "-10", "12.5", "1e3", "abc"]) {
    expect(validateReceiptLitres(invalid, 5_000)).toMatchObject({
      ok: false,
      error: expect.stringContaining("whole number"),
    })
  }

  expect(validateReceiptLitres("5001", 5_000)).toEqual({
    ok: false,
    error: "Delivered litres cannot exceed the planned 5,000 L.",
  })

  expect(validateReceiptLitres("1", 5_000)).toEqual({ ok: true, litres: 1 })
  expect(validateReceiptLitres(" 3500 ", 5_000)).toEqual({ ok: true, litres: 3_500 })
  expect(validateReceiptLitres("5000", 5_000)).toEqual({ ok: true, litres: 5_000 })
})

test("partial receipt completes the trip, releases the tanker, requeues remaining litres and keeps demand locked", () => {
  const start = createDemoScenario()
  const dispatched = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!dispatched.ok) throw new Error("Expected R-101 dispatch")

  // Cannot record receipt while en route
  expect(confirmReceipt(dispatched.scenario, {
    tripId: dispatched.trip.id,
    instanceId: dispatched.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-01",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })).toMatchObject({ ok: false })

  // Breakdown at 09:05 -> cannot record receipt while blocked
  const at0905 = advanceClock(dispatched.scenario, dispatched.scenario.now + 5 * minute)
  if (!at0905.ok) throw new Error("Expected advance to 09:05")
  const blocked = triggerBreakdown(at0905.scenario, dispatched.trip)
  if (!blocked.ok) throw new Error("Expected breakdown")
  expect(confirmReceipt(blocked.scenario, {
    tripId: "D-101",
    instanceId: dispatched.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-01",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })).toMatchObject({ ok: false })

  // Replace with T-03 (ETA 09:35) and advance to arrival
  const replaced = confirmReplacement(blocked.scenario, {
    incidentId: blocked.incident.id,
    instanceId: blocked.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected replacement")
  const arrived = advanceClock(replaced.scenario, Date.parse("2026-12-17T09:35:00+08:00"))
  if (!arrived.ok) throw new Error("Expected arrival at 09:35")

  // Reject 5,001 L, 0, and non-integers at confirmation
  for (const bad of [0, -1, 1.5, 5_001]) {
    expect(confirmReceipt(arrived.scenario, {
      tripId: "D-101",
      instanceId: dispatched.trip.instanceId,
      requestId: "R-101",
      tankerId: "T-03",
      plannedLitres: 5_000,
      deliveredLitres: bad,
    })).toMatchObject({ ok: false })
  }

  // Confirm 3,500 L partial receipt
  const partial = confirmReceipt(arrived.scenario, {
    tripId: "D-101",
    instanceId: dispatched.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-03",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })
  if (!partial.ok) throw new Error(`Expected partial receipt to succeed: ${partial.message}`)

  expect(partial.receipt).toEqual({
    tripId: "D-101",
    litres: 3_500,
    confirmedAt: Date.parse("2026-12-17T09:35:00+08:00"),
  })
  expect(partial.remaining).toBe(1_500)

  const afterPartial = selectOperations(partial.scenario)
  expect(afterPartial.summary).toEqual({ queued: 3, active: 1, available: 2, outstanding: 18_500 })
  expect(afterPartial.tankers.find(({ id }) => id === "T-03")).toMatchObject({ status: "available", trip: undefined })
  expect(partial.scenario.trips.find(({ id }) => id === "D-101")).toMatchObject({ state: "completed" })

  const r101 = afterPartial.requests.find(({ id }) => id === "R-101")
  expect(r101).toMatchObject({
    status: "queued",
    outstanding: 1_500,
    createdAt: Date.parse("2026-12-17T06:00:00+08:00"),
    priority: "standard",
    hasDispatched: true,
    priorityRank: 2,
  })
  expect(r101?.history.at(-1)?.description).toContain("3,500 L")
  expect(r101?.history.at(-1)?.description).toContain("1,500 L")
  expect(correctRequest(partial.scenario, "R-101", { siteId: "hill", litres: "2000" })).toMatchObject({ ok: false })

  // Replay changes nothing
  expect(confirmReceipt(partial.scenario, {
    tripId: "D-101",
    instanceId: dispatched.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-03",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })).toMatchObject({ ok: false })
  expect(partial.scenario.receipts).toHaveLength(1)
})

test("a second trip closes R-101 at zero balance at 09:50 MYT and retains both trips and receipts", () => {
  const start = createDemoScenario()
  const firstDispatch = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!firstDispatch.ok) throw new Error("Expected first dispatch")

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
  if (!arrived1.ok) throw new Error("Expected 09:35 arrival")
  const receipt1 = confirmReceipt(arrived1.scenario, {
    tripId: "D-101",
    instanceId: firstDispatch.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-03",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })
  if (!receipt1.ok) throw new Error("Expected first receipt")

  // Dispatch T-02 for remaining 1,500 L (ETA 09:50 MYT)
  const secondDispatch = confirmDispatch(receipt1.scenario, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 1_500,
    tankerId: "T-02",
    eta: Date.parse("2026-12-17T09:50:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!secondDispatch.ok) throw new Error(`Expected second dispatch: ${secondDispatch.message}`)
  expect(secondDispatch.trip.id).toBe("D-102")
  // In-transit 1,500 L stays included in outstanding demand (18,500 L)
  expect(selectOperations(secondDispatch.scenario).summary.outstanding).toBe(18_500)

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
  if (!receipt2.ok) throw new Error(`Expected second receipt: ${receipt2.message}`)

  expect(receipt2.remaining).toBe(0)
  expect(receipt2.receipt).toEqual({
    tripId: "D-102",
    litres: 1_500,
    confirmedAt: Date.parse("2026-12-17T09:50:00+08:00"),
  })

  const finalView = selectOperations(receipt2.scenario)
  expect(finalView.summary).toEqual({ queued: 2, active: 1, available: 2, outstanding: 17_000 })
  expect(finalView.requests.find(({ id }) => id === "R-101")).toMatchObject({
    status: "fulfilled",
    outstanding: 0,
    priorityRank: null,
  })
  expect(finalView.tankers.find(({ id }) => id === "T-02")).toMatchObject({ status: "available" })
  expect(receipt2.scenario.trips.filter(({ requestId }) => requestId === "R-101").map(({ id }) => id)).toEqual(["D-101", "D-102"])
  expect(receipt2.scenario.receipts.map(({ tripId, litres }) => ({ tripId, litres }))).toEqual([
    { tripId: "D-101", litres: 3_500 },
    { tripId: "D-102", litres: 1_500 },
  ])
})

test("a stale receipt review cannot confirm a trip recreated after reset", () => {
  const first = advanceClock(createDemoScenario(), "next ETA")
  const second = advanceClock(createDemoScenario(), "next ETA")
  if (!first.ok || !second.ok) throw new Error("Expected D-100 to arrive")

  const staleReview = {
    tripId: "D-100",
    instanceId: first.scenario.trips[0].instanceId,
    requestId: "R-104",
    tankerId: "T-04",
    plannedLitres: 3_000,
    deliveredLitres: 3_000,
  }
  expect(confirmReceipt(second.scenario, staleReview)).toMatchObject({ ok: false })
  expect(second.scenario.receipts).toHaveLength(0)

  const currentReview = { ...staleReview, instanceId: second.scenario.trips[0].instanceId }
  expect(confirmReceipt(second.scenario, currentReview)).toMatchObject({ ok: true, remaining: 0 })
})
