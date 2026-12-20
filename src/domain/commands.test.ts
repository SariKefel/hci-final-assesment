import { expect, test } from "bun:test"
import { advanceClock, correctRequest, createRequest, reportArrival } from "./commands"
import { confirmDispatch } from "./dispatch"
import { confirmReplacement, triggerBreakdown } from "./incidents"
import { createDemoScenario, minute, selectOperations } from "./scenario"

test("creation accepts 1 to 10,000 whole litres and records the current simulation time", () => {
  const scenario = { ...createDemoScenario(), now: Date.parse("2026-12-17T09:05:00+08:00") }

  for (const litres of ["", "1.5", "0", "-1", "10001", "1e3"]) {
    expect(createRequest(scenario, { siteId: "bay", priority: "critical", litres })).toMatchObject({
      ok: false, errors: { litres: expect.any(String) },
    })
  }
  expect(createRequest(scenario, { siteId: "", priority: "", litres: "1" })).toMatchObject({
    ok: false, errors: { siteId: expect.any(String), priority: expect.any(String) },
  })
  const result = createRequest(scenario, { siteId: "bay", priority: "critical", litres: "10000" })
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error("The valid request was rejected")

  const view = selectOperations(result.scenario)
  expect(view.requests.at(-1)).toMatchObject({
    id: "R-105", status: "queued", createdAt: scenario.now, requestedLitres: 10000, history: [{ at: scenario.now }],
  })
  expect(view.summary).toMatchObject({ queued: 4, outstanding: 32000 })
  expect(scenario.requests).toHaveLength(4)
})

test("corrections keep the original timestamp and any trip locks the demand", () => {
  const scenario = createDemoScenario()
  const input = { siteId: "hill", litres: "6000" }

  expect(correctRequest(scenario, "R-104", input)).toMatchObject({
    ok: false, errors: { form: expect.stringContaining("dispatched") },
  })
  const result = correctRequest(scenario, "R-101", input)
  if (!result.ok) throw new Error("The valid correction was rejected")

  expect(selectOperations(result.scenario).requests[0]).toMatchObject({
    siteId: "hill", outstanding: 6000, ageMinutes: 180, priorityRank: 2,
  })
  expect(result.scenario.requests[0].history.at(-1)?.description).toContain("Hill Court")
  expect(scenario.requests[0]).toMatchObject({ siteId: "cedar", requestedLitres: 5000 })
})

test("advance to the next ETA records D-100 arrival without reducing outstanding demand", () => {
  const scenario = createDemoScenario()
  expect(advanceClock(scenario, Number.NaN)).toEqual({
    ok: false, message: expect.any(String),
  })
  expect(advanceClock(scenario, scenario.now - 60_000)).toMatchObject({ ok: false })
  const result = advanceClock(scenario, "next ETA")
  if (!result.ok) throw new Error("D-100 has an ETA")

  expect(new Date(result.scenario.now).toISOString()).toBe("2026-12-17T01:15:00.000Z")
  expect(result.scenario.trips[0]).toMatchObject({
    state: "awaiting receipt",
    history: [{ description: "T-04 is en route on trip D-100 at the start of the simulation." }, { at: result.scenario.now, description: "T-04 arrived on trip D-100." }],
  })
  expect(selectOperations(result.scenario).summary).toMatchObject({ active: 1, outstanding: 22000 })
  expect(advanceClock(result.scenario, "next ETA")).toMatchObject({ ok: false })
})

test("a stale review cannot resolve an incident recreated from reset", () => {
  const original = createDemoScenario()
  const first = triggerBreakdown(original, original.trips[0])
  const reset = createDemoScenario()
  const second = triggerBreakdown(reset, reset.trips[0])
  if (!first.ok || !second.ok) throw new Error("D-100 should be eligible for breakdown after each reset")

  const review = {
    incidentId: first.incident.id,
    instanceId: first.incident.instanceId,
    tankerId: "T-02",
    eta: Date.parse("2026-12-17T09:15:00+08:00"),
    plannedLitres: 3_000,
  }
  expect(second.incident.id).toBe(review.incidentId)
  expect(confirmReplacement(second.scenario, review)).toMatchObject({ ok: false })
  expect(selectOperations(second.scenario).openIncidents).toHaveLength(1)
  expect(confirmReplacement(second.scenario, { ...review, instanceId: second.incident.instanceId })).toMatchObject({ ok: true })
})

test("breakdown preserves active trip totals and replacement revises ETA from 09:20 to 09:35 MYT", () => {
  const start = createDemoScenario()
  const dispatched = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!dispatched.ok) throw new Error("Expected R-101 dispatch with T-01 to succeed")

  const advanced = advanceClock(dispatched.scenario, dispatched.scenario.now + 5 * minute)
  if (!advanced.ok) throw new Error("Expected 5-minute clock advance to succeed")

  const blocked = triggerBreakdown(advanced.scenario, dispatched.trip)
  if (!blocked.ok) throw new Error("Expected D-101 breakdown at 09:05 to succeed")

  const blockedView = selectOperations(blocked.scenario)
  expect(blocked.incident).toMatchObject({
    id: "I-100",
    tripId: "D-101",
    failedTankerId: "T-01",
    reason: "Tanker breakdown",
    openedAt: Date.parse("2026-12-17T09:05:00+08:00"),
    previousEta: Date.parse("2026-12-17T09:20:00+08:00"),
    resolvedAt: null,
  })
  expect(blocked.scenario.trips.find(({ id }) => id === "D-101")).toMatchObject({
    tankerId: "T-01",
    state: "blocked",
    eta: null,
  })
  expect(blockedView.tankers.find(({ id }) => id === "T-01")).toMatchObject({ status: "out of service" })
  expect(blockedView.summary).toEqual({ queued: 2, active: 2, available: 2, outstanding: 22_000 })
  expect(triggerBreakdown(blocked.scenario, blocked.scenario.trips[1])).toMatchObject({ ok: false })

  const replaced = confirmReplacement(blocked.scenario, {
    incidentId: blocked.incident.id,
    instanceId: blocked.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected T-03 replacement to succeed")

  const replacedView = selectOperations(replaced.scenario)
  expect(replaced.incident).toMatchObject({
    resolvedAt: Date.parse("2026-12-17T09:05:00+08:00"),
    replacement: { tankerId: "T-03", eta: Date.parse("2026-12-17T09:35:00+08:00") },
  })
  expect(replacedView.openIncidents).toHaveLength(0)
  expect(replacedView.tankers.find(({ id }) => id === "T-01")).toMatchObject({ status: "out of service", trip: undefined })
  expect(replacedView.summary).toEqual({ queued: 2, active: 2, available: 1, outstanding: 22_000 })
  expect(triggerBreakdown(replaced.scenario, replaced.scenario.trips[1])).toMatchObject({ ok: false })
})

test("driver arrival report moves an en-route trip to awaiting receipt without reducing outstanding litres", () => {
  const scenario = { ...createDemoScenario(), now: Date.parse("2026-12-17T09:12:00+08:00") }
  const trip = scenario.trips[0]

  const arrived = reportArrival(scenario, trip)
  expect(arrived.ok).toBe(true)
  if (!arrived.ok) throw new Error("Expected D-100 arrival report to succeed")

  expect(arrived.scenario.now).toBe(scenario.now)
  expect(arrived.scenario.trips[0]).toMatchObject({
    id: "D-100",
    state: "awaiting receipt",
    arrivedAt: scenario.now,
  })
  expect(arrived.scenario.trips[0].history.at(-1)).toEqual({
    at: scenario.now,
    description: "T-04 arrived on trip D-100 (reported by driver).",
  })
  expect(arrived.scenario.requests.find(({ id }) => id === "R-104")?.history.at(-1)).toEqual({
    at: scenario.now,
    description: "T-04 arrived on trip D-100 (reported by driver).",
  })
  expect(selectOperations(arrived.scenario).summary).toEqual({
    queued: 3,
    active: 1,
    available: 3,
    outstanding: 22_000,
  })

  // Repeating arrival or reporting arrival on a blocked or stale trip is rejected with no state change.
  expect(reportArrival(arrived.scenario, arrived.scenario.trips[0])).toMatchObject({ ok: false })
  const broken = triggerBreakdown(scenario, trip)
  if (!broken.ok) throw new Error("Expected breakdown on D-100 to succeed")
  expect(reportArrival(broken.scenario, broken.scenario.trips[0])).toMatchObject({ ok: false })
  expect(reportArrival(scenario, { ...trip, instanceId: "stale-instance" })).toMatchObject({ ok: false })
})
