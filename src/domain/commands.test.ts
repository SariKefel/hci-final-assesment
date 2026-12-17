import { expect, test } from "bun:test"
import { correctRequest, createRequest } from "./commands"
import { createDemoScenario, selectOperations } from "./scenario"

test("creation accepts 1–10,000 whole litres and records the current simulation time", () => {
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
