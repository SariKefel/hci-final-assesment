import { expect, test, type Page } from "@playwright/test"
import { createDemoScenario } from "../src/domain/scenario"
import { scenarioKey } from "../src/domain/store"

async function openReset(page: Page) {
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: "Reset demo" }).click()
  return page.getByRole("dialog", { name: "Reset the simulation?" })
}

test("overview shows the seeded operations and links every metric to its records", async ({ page }) => {
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
  await expect(page.getByText("09:00 MYT", { exact: true })).toBeVisible()
  await expect(page.getByText("17 December 2026", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: "0 open incidents" })).toBeVisible()

  const longestWait = page.getByRole("region", { name: "Longest wait" })
  await expect(longestWait).toBeInViewport({ ratio: 1 })
  await expect(longestWait).toContainText("Cedar Flats")
  await expect(longestWait).toContainText("3 hours")
  await expect(page.getByRole("region", { name: "Incident status" })).toBeInViewport({ ratio: 1 })

  await page.getByRole("link", { name: /Queued requests 3/ }).click()
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("queued")
  await expect(page.getByRole("row")).toHaveCount(4)
  await page.getByRole("link", { name: "Overview", exact: true }).click()

  await page.getByRole("link", { name: /Active trips 1/ }).click()
  await expect(page.getByRole("heading", { name: "Active trips" })).toBeVisible()
  await expect(page.getByRole("row", { name: /D-100.*Hill Court.*T-04.*3,000 L.*09:15 MYT/ })).toBeVisible()
  await page.getByRole("link", { name: "Overview", exact: true }).click()

  await page.getByRole("link", { name: /Available tankers 3/ }).click()
  await expect(page.getByRole("heading", { name: "Available tankers" })).toBeVisible()
  await expect(page.getByRole("row")).toHaveCount(4)
  await expect(page.getByRole("row", { name: /T-04|T-05/ })).toHaveCount(0)
  await page.getByRole("link", { name: "Overview", exact: true }).click()

  await page.getByRole("link", { name: /Outstanding water 22,000 L/ }).click()
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("outstanding")
  await expect(page.getByRole("row", { name: /Hill Court.*3,000 L.*En route/ })).toBeVisible()
})

test("queue sorting, filtering and keyboard details retain original ranks and list context", async ({ page }) => {
  await page.goto("/#requests")
  const rows = page.getByRole("row")
  await expect(rows.nth(1)).toContainText(/1.*Bay Clinic/)
  await page.getByLabel("Sort by").selectOption("oldest")
  await expect(rows.nth(1)).toContainText(/2.*Cedar Flats.*3 hours/)
  await page.getByLabel("District").selectOption("Petaling")

  const cedar = page.getByRole("button", { name: "Cedar Flats R-101", exact: true })
  await cedar.focus()
  await page.keyboard.press("Enter")
  const details = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(details).toContainText("Queue rank 2")
  await expect(details).toContainText("Request received.")
  await page.keyboard.press("Escape")
  await expect(cedar).toBeFocused()
  await expect(page.getByLabel("District")).toHaveValue("Petaling")
  await expect(page.getByLabel("Sort by")).toHaveValue("oldest")

  await page.getByRole("searchbox").fill("nothing matches this")
  await expect(page.getByRole("heading", { name: "No matching requests" })).toBeVisible()
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(rows.nth(1)).toContainText("Cedar Flats")
  await expect(page.getByRole("searchbox")).toHaveValue("")
})

test("confirmed changes survive reload and reset restores the clock and filters", async ({ page }) => {
  await page.goto("/#requests")
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: "Advance 5 minutes" }).click()

  const add = page.getByRole("button", { name: "Add request" })
  await add.click()
  const form = page.getByRole("dialog", { name: "Add water request" })
  const save = form.getByRole("button", { name: "Save request" })
  const quantity = form.getByLabel("Requested litres")
  await save.click()
  await expect(form.getByText("Choose a delivery site.")).toBeVisible()
  await expect(form.getByText("Choose a priority.")).toBeVisible()
  await expect(form.getByText("Enter the requested litres.")).toBeVisible()
  await form.getByLabel("Delivery site").selectOption("lake")
  await form.getByLabel("Priority").selectOption("standard")
  for (const invalid of ["0", "10001", "12.5"]) {
    await quantity.fill(invalid)
    await save.click()
    await expect(form.getByText("Enter a whole number from 1 to 10,000.")).toBeVisible()
  }
  await quantity.fill("1250")
  await save.click()
  await expect(add).toBeFocused()
  await expect(page.getByRole("row", { name: /R-105/ })).toHaveCount(1)
  await expect(page.getByRole("status").filter({ hasText: "R-105 added to the queue for Lake Hall." })).toBeVisible()

  await page.getByRole("button", { name: "Lake Hall R-105" }).click()
  const detail = page.getByRole("dialog", { name: "Lake Hall" })
  await expect(detail).toContainText("09:05 MYT")
  await detail.getByRole("button", { name: "Correct demand" }).click()
  await detail.getByLabel("Delivery site").selectOption("hill")
  await detail.getByLabel("Requested litres").fill("2000")
  await page.keyboard.press("Escape")
  await expect(detail.getByRole("button", { name: "Correct demand" })).toBeFocused()
  await expect(detail).toContainText("1,250 L")
  await detail.getByRole("button", { name: "Correct demand" }).click()
  await detail.getByLabel("Delivery site").selectOption("hill")
  await detail.getByLabel("Requested litres").fill("2000")
  await detail.getByRole("button", { name: "Save correction" }).click()
  const corrected = page.getByRole("dialog", { name: "Hill Court" })
  await expect(corrected).toContainText("Demand corrected to 2,000 L for Hill Court.")
  await expect(corrected.getByRole("status")).toHaveText("R-105 updated.")
  await page.keyboard.press("Escape")

  await page.reload()
  await expect(page.getByRole("button", { name: "Hill Court R-105" })).toBeVisible()
  await expect(page.getByText("09:05 MYT", { exact: true })).toBeVisible()
  await page.getByRole("button", { name: "Hill Court R-104" }).click()
  await expect(page.getByRole("dialog")).toContainText("locked because this request has already been dispatched")
  await page.keyboard.press("Escape")

  const cancelledReset = await openReset(page)
  await cancelledReset.getByRole("button", { name: "Cancel" }).click()
  await expect(page.getByRole("button", { name: "Demo controls" })).toBeFocused()
  await expect(page.getByRole("button", { name: "Hill Court R-105" })).toBeVisible()

  await page.getByRole("searchbox").fill("R-105")
  const confirmedReset = await openReset(page)
  await confirmedReset.getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
  await expect(page.getByText("09:00 MYT", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: /Outstanding water 22,000 L/ })).toBeVisible()
  await page.reload()
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await expect(page.getByRole("searchbox")).toHaveValue("")
  await expect(page.getByRole("combobox", { name: "Status", exact: true })).toHaveValue("")
  await expect(page.getByRole("row")).toHaveCount(5)
})

test("blocked writes show session-only mode and keep the request usable until reload", async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException("Storage blocked", "SecurityError") }
  })
  await page.goto("/#requests")
  await expect(page.getByText("Changes are kept for this session only.", { exact: false })).toBeVisible()
  await page.getByRole("button", { name: "Add request" }).click()
  const form = page.getByRole("dialog")
  await form.getByLabel("Delivery site").selectOption("cedar")
  await form.getByLabel("Requested litres").fill("1")
  await form.getByLabel("Priority").selectOption("standard")
  await form.getByRole("button", { name: "Save request" }).click()
  await expect(page.getByRole("row", { name: /R-105/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("row", { name: /R-105/ })).toHaveCount(0)
})

test("an open breakdown is visible above the fold and links to the incident", async ({ page }) => {
  const scenario = createDemoScenario()
  await page.addInitScript(({ key, records }) => localStorage.setItem(key, records), {
    key: scenarioKey,
    records: JSON.stringify({
      version: 1,
      scenario: {
        ...scenario,
        trips: scenario.trips.map((trip) => ({ ...trip, state: "blocked", eta: null })),
        incidents: [{ id: "I-100", tripId: "D-100", failedTankerId: "T-04", openedAt: scenario.now, resolvedAt: null, reason: "Tanker breakdown" }],
      },
    }),
  })
  await page.goto("/")
  await expect(page.getByRole("link", { name: "1 open incident" })).toBeVisible()
  const incident = page.getByRole("region", { name: "Incident status" })
  await expect(incident.getByText("Tanker breakdown")).toBeInViewport({ ratio: 1 })
  await incident.getByRole("link", { name: "View incidents" }).click()
  await expect(page.getByRole("row", { name: /I-100.*Tanker breakdown.*D-100.*T-04/ })).toBeVisible()
})

test("at a zoomed width only the request table scrolls horizontally", async ({ page }) => {
  await page.setViewportSize({ width: 683, height: 720 })
  await page.goto("/#requests")
  await expect(page.getByRole("button", { name: "Add request" })).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(683)
  expect(await page.getByRole("region", { name: "Water requests" }).evaluate((table) =>
    table.scrollWidth > table.clientWidth
  )).toBe(true)
})

test("two tabs share one saved scenario and allocate distinct IDs", async ({ context, page }) => {
  const second = await context.newPage()
  await Promise.all([page.goto("/#requests"), second.goto("/#requests")])

  async function prepare(target: Page, site: string) {
    await target.getByRole("button", { name: "Add request" }).click()
    const dialog = target.getByRole("dialog")
    await dialog.getByLabel("Delivery site").selectOption(site)
    await dialog.getByLabel("Requested litres").fill("2500")
    await dialog.getByLabel("Priority").selectOption("standard")
    return dialog.getByRole("button", { name: "Save request" })
  }

  const saves = await Promise.all([prepare(page, "cedar"), prepare(second, "bay")])
  await Promise.all(saves.map((save) => save.click()))
  await expect(page.getByRole("row", { name: /R-106/ })).toBeVisible()
  await expect(second.getByRole("row", { name: /R-106/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("row", { name: /R-105/ })).toHaveCount(1)
  await expect(page.getByRole("row", { name: /R-106/ })).toHaveCount(1)
  await expect(page.getByRole("row", { name: /Cedar Flats R-10[56].*2,500 L/ })).toBeVisible()
  await expect(page.getByRole("row", { name: /Bay Clinic R-10[56].*2,500 L/ })).toBeVisible()
})

test("an empty queue identifies that nobody is waiting", async ({ page }) => {
  const scenario = createDemoScenario()
  await page.addInitScript(({ key, records }) => localStorage.setItem(key, records), {
    key: scenarioKey,
    records: JSON.stringify({
      version: 1,
      scenario: { ...scenario, requests: scenario.requests.filter(({ id }) => id === "R-104") },
    }),
  })
  await page.goto("/")
  await page.getByRole("link", { name: /Queued requests 0/ }).click()
  await expect(page.getByRole("heading", { name: "The queue is empty" })).toBeVisible()
  await expect(page.getByRole("heading", { name: "No matching requests" })).toHaveCount(0)
  await page.getByRole("button", { name: "Clear filters" }).click()
  await expect(page.getByRole("searchbox")).toBeFocused()
  await expect(page.getByRole("row", { name: /Hill Court.*R-104/ })).toBeVisible()
})
