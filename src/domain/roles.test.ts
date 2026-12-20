import { expect, test } from "bun:test"
import { advanceClock, reportArrival } from "./commands"
import { confirmDispatch } from "./dispatch"
import { confirmReplacement, triggerBreakdown } from "./incidents"
import { confirmReceipt } from "./receipts"
import {
  clearRoleState,
  defaultRoleState,
  loadRoleState,
  saveRoleState,
  selectDriverView,
  selectSiteView,
} from "./roles"
import { createDemoScenario, minute, selectOperations } from "./scenario"

function createMemoryStorage(): Storage {
  const data = new Map<string, string>()
  return {
    get length() { return data.size },
    clear() { data.clear() },
    getItem(key) { return data.get(key) ?? null },
    key(index) { return [...data.keys()][index] ?? null },
    removeItem(key) { data.delete(key) },
    setItem(key, value) { data.set(key, value) },
  }
}

test("driver view projects T-04 active trip, T-01 staging point, and T-05 maintenance status at reset", () => {
  const scenario = createDemoScenario()
  const view = selectOperations(scenario)

  const t04 = selectDriverView(scenario, view, "T-04")
  expect(t04.tanker).toMatchObject({ id: "T-04", status: "assigned", position: "En route to Hill Court" })
  expect(t04.activeTrip).toMatchObject({
    id: "D-100",
    requestId: "R-104",
    plannedLitres: 3_000,
    eta: Date.parse("2026-12-17T09:15:00+08:00"),
  })
  expect(t04.destination).toMatchObject({ id: "R-104", site: { name: "Hill Court", district: "Klang" } })
  expect(t04.canReportBreakdown).toBe(true)
  expect(t04.canReportArrival).toBe(true)

  const t01 = selectDriverView(scenario, view, "T-01")
  expect(t01.tanker).toMatchObject({ id: "T-01", status: "available", position: "Cedar depot" })
  expect(t01.activeTrip).toBeUndefined()
  expect(t01.canReportBreakdown).toBe(false)
  expect(t01.canReportArrival).toBe(false)

  const t05 = selectDriverView(scenario, view, "T-05")
  expect(t05.tanker).toMatchObject({ id: "T-05", status: "out of service", position: "North maintenance yard" })
  expect(t05.activeTrip).toBeUndefined()
  expect(t05.canReportBreakdown).toBe(false)
  expect(t05.canReportArrival).toBe(false)
})

test("driver view keeps breakdown history on the failed tanker and blocks a second breakdown on the replacement", () => {
  const start = createDemoScenario()
  const dispatched = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!dispatched.ok) throw new Error("Expected dispatch to succeed")

  const at0905 = advanceClock(dispatched.scenario, dispatched.scenario.now + 5 * minute)
  if (!at0905.ok) throw new Error("Expected advance to succeed")

  const broken = triggerBreakdown(at0905.scenario, dispatched.trip)
  if (!broken.ok) throw new Error("Expected breakdown to succeed")

  const replaced = confirmReplacement(broken.scenario, {
    incidentId: broken.incident.id,
    instanceId: broken.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected replacement to succeed")

  const replacedView = selectOperations(replaced.scenario)
  const t01 = selectDriverView(replaced.scenario, replacedView, "T-01")
  expect(t01.tanker).toMatchObject({ status: "out of service", position: "North maintenance yard" })
  expect(t01.activeTrip).toBeUndefined()
  expect(t01.relatedIncidents.map(({ id }) => id)).toEqual(["I-100"])
  expect(t01.trips.map(({ trip }) => trip.id)).toEqual(["D-101"])

  const t03 = selectDriverView(replaced.scenario, replacedView, "T-03")
  expect(t03.activeTrip).toMatchObject({
    id: "D-101",
    state: "en route",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
  })
  expect(t03.canReportArrival).toBe(true)
  expect(t03.canReportBreakdown).toBe(false)
})

test("site view isolates the selected site and tracks ETA changes, breakdown notices, and partial receipts", () => {
  const start = createDemoScenario()
  const initialCedar = selectSiteView(start, selectOperations(start), "cedar")
  expect(initialCedar.site).toEqual({ id: "cedar", name: "Cedar Flats", district: "Petaling" })
  expect(initialCedar.requests.map(({ request }) => request.id)).toEqual(["R-101"])
  expect(initialCedar.summary).toEqual({
    queuedCount: 1,
    activeTripCount: 0,
    awaitingReceiptCount: 0,
    requestedLitres: 5_000,
    deliveredLitres: 0,
    outstandingLitres: 5_000,
  })

  const dispatched = confirmDispatch(start, {
    requestId: "R-101",
    destination: "Cedar Flats",
    plannedLitres: 5_000,
    tankerId: "T-01",
    eta: Date.parse("2026-12-17T09:20:00+08:00"),
    override: { bypassedId: "R-102", reason: "Longest wait" },
  })
  if (!dispatched.ok) throw new Error("Expected dispatch to succeed")

  const at0905 = advanceClock(dispatched.scenario, dispatched.scenario.now + 5 * minute)
  if (!at0905.ok) throw new Error("Expected advance to succeed")

  const broken = triggerBreakdown(at0905.scenario, dispatched.trip)
  if (!broken.ok) throw new Error("Expected breakdown to succeed")

  const blockedCedar = selectSiteView(broken.scenario, selectOperations(broken.scenario), "cedar")
  expect(blockedCedar.requests[0].openIncident).toMatchObject({
    id: "I-100",
    failedTankerId: "T-01",
    previousEta: Date.parse("2026-12-17T09:20:00+08:00"),
  })
  expect(blockedCedar.awaitingReceiptTrips).toHaveLength(0)

  const replaced = confirmReplacement(broken.scenario, {
    incidentId: broken.incident.id,
    instanceId: broken.incident.instanceId,
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
    plannedLitres: 5_000,
  })
  if (!replaced.ok) throw new Error("Expected replacement to succeed")

  const resumedCedar = selectSiteView(replaced.scenario, selectOperations(replaced.scenario), "cedar")
  expect(resumedCedar.requests[0].activeTrip).toMatchObject({
    id: "D-101",
    tankerId: "T-03",
    eta: Date.parse("2026-12-17T09:35:00+08:00"),
  })
  expect(resumedCedar.requests[0].resolvedIncidents).toHaveLength(1)

  const arrived = reportArrival(replaced.scenario, replaced.scenario.trips[1])
  if (!arrived.ok) throw new Error("Expected driver arrival to succeed")

  const awaitingCedar = selectSiteView(arrived.scenario, selectOperations(arrived.scenario), "cedar")
  expect(awaitingCedar.awaitingReceiptTrips).toHaveLength(1)
  expect(awaitingCedar.awaitingReceiptTrips[0].trip.id).toBe("D-101")

  const receipt = confirmReceipt(arrived.scenario, {
    tripId: "D-101",
    instanceId: arrived.trip.instanceId,
    requestId: "R-101",
    tankerId: "T-03",
    plannedLitres: 5_000,
    deliveredLitres: 3_500,
  })
  if (!receipt.ok) throw new Error("Expected partial receipt to succeed")

  const afterPartial = selectSiteView(receipt.scenario, selectOperations(receipt.scenario), "cedar")
  expect(afterPartial.summary).toEqual({
    queuedCount: 1,
    activeTripCount: 0,
    awaitingReceiptCount: 0,
    requestedLitres: 5_000,
    deliveredLitres: 3_500,
    outstandingLitres: 1_500,
  })
  expect(afterPartial.awaitingReceiptTrips).toHaveLength(0)
})

test("role state persists across reloads, ignores corrupted saves, and resets to coordinator", () => {
  const storage = createMemoryStorage()
  expect(loadRoleState(() => storage)).toEqual(defaultRoleState())

  saveRoleState(() => storage, { role: "site", tankerId: "T-04", siteId: "bay" })
  expect(loadRoleState(() => storage)).toEqual({ role: "site", tankerId: "T-04", siteId: "bay" })

  storage.setItem("aquadispatch-role-state", "{broken json")
  expect(loadRoleState(() => storage)).toEqual(defaultRoleState())

  saveRoleState(() => storage, { role: "driver", tankerId: "T-05", siteId: "hill" })
  clearRoleState(() => storage)
  expect(loadRoleState(() => storage)).toEqual(defaultRoleState())

  const blocked = () => { throw new Error("Storage blocked") }
  expect(loadRoleState(blocked)).toEqual(defaultRoleState())
  expect(() => saveRoleState(blocked, { role: "driver", tankerId: "T-04", siteId: "cedar" })).not.toThrow()
  expect(() => clearRoleState(blocked)).not.toThrow()
})
