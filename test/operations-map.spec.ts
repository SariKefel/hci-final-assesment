import { expect, test, type Page } from "@playwright/test"
import { createDemoScenario } from "../src/domain/scenario"
import { scenarioKey } from "../src/domain/store"

async function demoAction(page: Page, action: string | RegExp) {
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: action }).click()
}

async function resetDemo(page: Page) {
  await demoAction(page, "Reset demo")
  await page.getByRole("dialog", { name: "Reset the simulation?" }).getByRole("button", { name: "Reset demo" }).click()
}

test("operations map syncs filters, selections, tanker details, multi-request popups and empty states", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Operations map is the 2nd item in the Dispatch nav rail
  const navLinks = page.getByRole("navigation", { name: "Dispatch workspace" }).getByRole("link")
  await expect(navLinks.nth(2)).toHaveText("Operations map")
  await page.getByRole("link", { name: "Operations map", exact: true }).click()

  await expect(page.getByRole("heading", { name: "Operations map", exact: true })).toBeVisible()
  await expect(page.getByText("Simulation · Synthetic Klang Valley locations")).toBeVisible()

  const legend = page.getByRole("region", { name: "Map legend" })
  await expect(legend).toContainText("Critical (queued)")
  await expect(legend).toContainText("Blocked")
  await expect(legend).toContainText("Awaiting receipt")
  await expect(legend).toContainText("Available")
  await expect(legend).toContainText("Out of service")

  const list = page.getByRole("complementary", { name: "Map records list" })
  await expect(list).toContainText("4 requests · 5 tankers")

  // Selecting R-101 from the list opens Cedar Flats with balance and actions, and preserves context on close
  const cedarRow = list.getByRole("button", { name: /Cedar Flats.*R-101/ })
  await cedarRow.click()
  const cedarDrawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(cedarDrawer).toContainText("R-101")
  await expect(cedarDrawer).toContainText("5,000 L remaining")
  await expect(cedarDrawer.getByRole("radio", { name: /T-02.*Too small/ })).toBeDisabled()
  await expect(cedarDrawer.getByRole("radio", { name: /T-04.*Busy serving R-104/ })).toBeDisabled()
  await page.keyboard.press("Escape")
  await expect(cedarRow).toBeFocused()
  await expect(cedarRow).toHaveAttribute("aria-current", "true")

  // Selecting R-101 from the map marker reveals the same Cedar Flats drawer
  const cedarPin = page.getByRole("button", { name: /Cedar Flats · R-101/ })
  await cedarPin.click()
  await expect(cedarDrawer).toContainText("5,000 L remaining")
  await page.keyboard.press("Escape")

  // Selecting busy tanker T-04 opens the Tanker drawer with its linked trip D-100
  await list.getByRole("button", { name: /T-04.*5,000 L/ }).click()
  const t04Drawer = page.getByRole("dialog", { name: "Tanker T-04" })
  await expect(t04Drawer).toContainText("Linked trip D-100")
  await expect(t04Drawer).toContainText("Hill Court · R-104")
  await expect(t04Drawer).toContainText("T-04 is en route on trip D-100")
  await t04Drawer.getByRole("button", { name: /Inspect R-104 · Hill Court/ }).click()
  await expect(t04Drawer).toHaveCount(0)
  const hillDrawer = page.getByRole("dialog", { name: "Hill Court" })
  await expect(hillDrawer).toContainText("3,000 L remaining")
  await page.keyboard.press("Escape")
  await expect(hillDrawer).toHaveCount(0)

  // Available tanker shows eligible queued requests; out-of-service tanker shows maintenance yard
  await list.getByRole("button", { name: /T-01.*5,000 L/ }).click()
  const t01Drawer = page.getByRole("dialog", { name: "Tanker T-01" })
  await expect(t01Drawer).toContainText("Eligible queued requests")
  await expect(t01Drawer).toContainText("Bay Clinic")
  await expect(t01Drawer).toContainText("Cedar Flats")
  await page.keyboard.press("Escape")

  await list.getByRole("button", { name: /T-05.*10,000 L/ }).click()
  await expect(page.getByRole("dialog", { name: "Tanker T-05" })).toContainText("North maintenance yard")
  await page.keyboard.press("Escape")

  // Shared filters synchronize map markers and list rows
  await list.getByLabel("Site or district").selectOption("district:Klang")
  await expect(list).toContainText("2 requests · 1 tanker")
  await expect(page.getByRole("button", { name: /Cedar Flats · R-101/ })).toHaveCount(0)
  await expect(page.getByRole("button", { name: /Bay Clinic · R-102/ })).toBeVisible()
  await expect(page.getByRole("button", { name: /Tanker T-04/ })).toBeVisible()

  // Collapsing the list shows the Filtered indicator and moves focus cleanly between controls
  const collapse = list.getByRole("button", { name: "Collapse list panel" })
  await collapse.click()
  const reopen = page.getByRole("button", { name: /Show list.*Filtered/ })
  await expect(reopen).toBeVisible()
  await expect(reopen).toBeFocused()
  await reopen.click()
  await expect(list).toBeVisible()
  await expect(collapse).toBeFocused()

  // No matching records shows Clear filters and restores full view
  await list.getByRole("searchbox", { name: "Search" }).fill("Nowhere station")
  await expect(list.getByRole("heading", { name: "No matching records" })).toBeVisible()
  await list.getByRole("button", { name: "Clear filters" }).last().click()
  await expect(list).toContainText("4 requests · 5 tankers")

  // Multi-request site renders one marker with +1 badge and opens a picker popup
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: "Add request" }).click()
  const addDialog = page.getByRole("dialog", { name: "Add water request" })
  await addDialog.getByLabel("Delivery site").selectOption("cedar")
  await addDialog.getByLabel("Requested litres").fill("2000")
  await addDialog.getByLabel("Priority").selectOption("critical")
  await addDialog.getByRole("button", { name: "Save request" }).click()

  await page.getByRole("link", { name: "Operations map", exact: true }).click()
  const multiPin = page.getByRole("button", { name: /Cedar Flats \(2 requests, 7,000 L remaining\)/ })
  await expect(multiPin).toContainText("+1")
  await multiPin.click()
  const firstPopupChoice = page.getByRole("dialog", { name: "Cedar Flats requests" }).getByRole("button").first()
  await expect(firstPopupChoice).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(multiPin).toBeFocused()
  await multiPin.click()
  await page.getByRole("button", { name: /R-101.*5,000 L remaining/ }).click()
  await expect(page.getByRole("dialog", { name: "Cedar Flats" })).toContainText("R-101")
  await page.keyboard.press("Escape")
})

test("empty queue on map is distinct from filtered no-matches", async ({ page }) => {
  const scenario = createDemoScenario()
  await page.addInitScript(({ key, records }) => localStorage.setItem(key, records), {
    key: scenarioKey,
    records: JSON.stringify({
      version: 1,
      scenario: { ...scenario, requests: scenario.requests.filter(({ id }) => id === "R-104") },
    }),
  })
  await page.goto("/#map")
  const list = page.getByRole("complementary", { name: "Map records list" })
  await list.getByLabel("Status").selectOption("queued")
  await expect(list.getByRole("heading", { name: "The queue is empty" })).toBeVisible()
  await expect(list.getByRole("heading", { name: "No matching records" })).toHaveCount(0)
})

test("dispatch, breakdown from map demo controls, replacement, arrival and reset stay consistent across views", async ({ page }) => {
  await page.goto("/#map")
  await resetDemo(page)
  await page.getByRole("link", { name: "Operations map", exact: true }).click()

  const list = page.getByRole("complementary", { name: "Map records list" })
  await list.getByRole("button", { name: /Cedar Flats.*R-101/ }).click()
  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await drawer.getByRole("radio", { name: /T-01/ }).check()
  await drawer.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await drawer.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await expect(drawer.getByText("T-01 assigned to R-101. ETA 09:20 MYT.")).toBeVisible()
  await expect(drawer.getByRole("link", { name: "View delivery" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)

  // Map list reflects the new trip immediately
  await expect(list.getByRole("button", { name: /Cedar Flats.*R-101.*En route/ })).toBeVisible()
  await expect(list.getByRole("button", { name: /T-01.*D-101.*09:20 MYT/ })).toBeVisible()

  // Trigger breakdown directly from Operations map Demo controls using the selected trip
  await demoAction(page, "Advance 5 minutes")
  await demoAction(page, /Trigger breakdown \(D-101\)/)
  await expect(page.getByRole("status").filter({ hasText: "D-101 is blocked" })).toBeVisible()
  await expect(list.getByRole("button", { name: /Cedar Flats.*R-101.*Blocked/ })).toBeVisible()
  await expect(list.getByRole("button", { name: /T-01.*Out of service/ })).toBeVisible()

  // Replace T-01 with T-03 via Incidents
  await page.getByRole("link", { name: "1 open incident" }).click()
  await page.getByRole("link", { name: "I-100", exact: true }).click()
  const incident = page.getByRole("region", { name: "Incident I-100" })
  await incident.getByRole("radio", { name: /T-03.*09:35 MYT/ }).check()
  await incident.getByRole("button", { name: "Review replacement" }).click()
  await page.getByRole("button", { name: "Confirm replacement" }).click()
  await expect(incident).toContainText("Resolved")

  // Reopen Operations map: T-03 is assigned on D-101 (09:35 MYT), T-01 remains out of service
  await page.getByRole("link", { name: "Operations map", exact: true }).click()
  await expect(list.getByRole("button", { name: /T-03.*D-101.*09:35 MYT/ })).toBeVisible()
  await expect(list.getByRole("button", { name: /T-01.*Out of service/ })).toBeVisible()

  // Select T-03 and advance to selected ETA from Operations map Demo controls
  await list.getByRole("button", { name: /T-03.*D-101/ }).click()
  await expect(page.getByRole("dialog", { name: "Tanker T-03" })).toContainText("Linked trip D-101")
  await page.keyboard.press("Escape")
  await demoAction(page, /Advance to selected ETA \(D-101 · 09:35 MYT\)/)
  await expect(list.getByRole("button", { name: /Cedar Flats.*R-101.*Awaiting receipt/ })).toBeVisible()

  // Confirm cross-view consistency in Fleet and Deliveries
  await page.getByRole("link", { name: "Fleet", exact: true }).click()
  await expect(page.getByRole("row", { name: /T-03.*Assigned.*At Cedar Flats.*D-101/ })).toBeVisible()
  await page.getByRole("link", { name: "Deliveries", exact: true }).click()
  await expect(page.getByRole("row", { name: /D-101.*Cedar Flats.*T-03.*Awaiting receipt/ })).toBeVisible()

  // Apply a map filter, then reset -> clears selection & filters and returns to Overview
  await page.getByRole("link", { name: "Operations map", exact: true }).click()
  await list.getByRole("searchbox", { name: "Search" }).fill("Cedar")
  await resetDemo(page)
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
  await page.getByRole("link", { name: "Operations map", exact: true }).click()
  await expect(list.getByRole("searchbox", { name: "Search" })).toHaveValue("")
  await expect(list).toContainText("4 requests · 5 tankers")
  await expect(list.getByRole("button", { name: /T-01.*Available.*Cedar depot/ })).toBeVisible()
})

test("tile failure keeps markers visible, auto-opens list, and supports keyboard-only dispatch and narrow reflow", async ({ page }) => {
  await page.route("**/basemaps.cartocdn.com/**", (route) => route.abort("failed"))

  await page.goto("/#map")
  await resetDemo(page)
  await page.getByRole("link", { name: "Operations map", exact: true }).click()

  // Tile failure banner appears without blocking dispatch, and markers + list remain visible
  await expect(page.getByRole("status").filter({ hasText: "Map tiles unavailable — continue dispatching from the list" })).toBeVisible()
  const list = page.getByRole("complementary", { name: "Map records list" })
  await expect(list).toBeVisible()
  await expect(page.getByRole("button", { name: /Cedar Flats · R-101/ })).toBeVisible()

  // Collapsing the list and hitting an offline event auto-opens the list
  await list.getByRole("button", { name: "Collapse list panel" }).click()
  await expect(page.getByRole("button", { name: "Show list" })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event("offline")))
  await expect(list).toBeVisible()

  // Complete R-101 dispatch using keyboard + list only
  await page.keyboard.press("Tab")
  const cedarRow = list.getByRole("button", { name: /Cedar Flats.*R-101/ })
  await cedarRow.focus()
  await expect(cedarRow).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")

  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(drawer).toBeVisible()
  const t01 = drawer.getByRole("radio", { name: /T-01/ })
  await t01.focus()
  await page.keyboard.press("Space")
  await expect(t01).toBeChecked()
  const override = drawer.getByLabel(/Reason for skipping/)
  await override.focus()
  await override.selectOption("Longest wait")
  const reviewButton = drawer.getByRole("button", { name: "Review assignment" })
  await reviewButton.focus()
  await page.keyboard.press("Enter")

  const confirmButton = page.getByRole("button", { name: "Confirm dispatch" })
  await confirmButton.focus()
  await page.keyboard.press("Enter")

  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await expect(drawer.getByText("T-01 assigned to R-101. ETA 09:20 MYT.")).toBeVisible()
  await expect(page.getByRole("status").filter({ hasText: /T-01 assigned to R-101\.\s*ETA 09:20 MYT\./ })).toBeVisible()
  await expect(drawer.getByRole("link", { name: "View delivery" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(cedarRow).toBeFocused()
  await expect(list.getByRole("button", { name: /Cedar Flats.*R-101.*En route/ })).toBeVisible()

  // Narrow viewport / 200% zoom reflows cleanly to a vertical stack with no horizontal overflow
  await page.setViewportSize({ width: 640, height: 720 })
  await expect(list).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(640)
})
