import { expect, test } from "bun:test"
import { createDemoScenario, selectOperations } from "./scenario"
import { queryRequests } from "./request-query"

test("reset opens at 09:00 MYT with the four requests and D-100 reflected in the totals", () => {
  const scenario = createDemoScenario()
  const view = selectOperations(scenario)

  expect(new Date(scenario.now).toISOString()).toBe("2026-12-17T01:00:00.000Z")
  expect(view.requests.map(({ id }) => id)).toEqual(["R-101", "R-102", "R-103", "R-104"])
  expect(view.activeTrips.map(({ id }) => id)).toEqual(["D-100"])
  expect(view.tankers.map(({ id }) => id)).toEqual(["T-01", "T-02", "T-03", "T-04", "T-05"])
  expect(view.summary).toEqual({ queued: 3, active: 1, available: 3, outstanding: 22000 })
})

test("age sorting and filters preserve the original queue rank", () => {
  const { requests } = selectOperations(createDemoScenario())

  expect(queryRequests(requests).map(({ id }) => id)).toEqual(["R-102", "R-101", "R-103", "R-104"])
  const oldest = queryRequests(requests, { sort: "oldest", status: "queued" })[0]
  expect(oldest).toMatchObject({ id: "R-101", priorityRank: 2, ageMinutes: 180 })
  expect(queryRequests(requests, { district: "Petaling", search: " flats " })[0]).toMatchObject({ priorityRank: 2 })
})
