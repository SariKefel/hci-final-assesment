import { expect, test, type Page } from "@playwright/test"

async function demoAction(page: Page, action: string | RegExp) {
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: action }).click()
}

async function resetDemo(page: Page) {
  await demoAction(page, "Reset demo")
  await page.getByRole("dialog", { name: "Reset the simulation?" }).getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
}

async function dispatchRequest(page: Page, requestId: string, siteName: string, tankerPattern: RegExp, reason?: string) {
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: `${siteName} ${requestId}`, exact: true }).click()
  const drawer = page.getByRole("dialog", { name: siteName })
  await drawer.getByRole("radio", { name: tankerPattern }).check()
  if (reason) {
    await drawer.getByLabel(/Reason for skipping/).selectOption(reason)
  }
  await drawer.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await drawer.getByRole("link", { name: "View delivery" }).click()
}

test("validates receipts, supports keyboard review/cancel, completes two-trip direct delivery, updates analytics, persists and resets", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Direct assignment of T-01 to R-101
  await dispatchRequest(page, "R-101", "Cedar Flats", /T-01/, "Longest wait")
  const delivery1 = page.getByRole("region", { name: "Delivery D-101" })
  await expect(delivery1).toBeVisible()
  // Receipt verification unavailable while en route
  await expect(delivery1.getByLabel("Delivered litres")).toHaveCount(0)

  // Advance to D-101 arrival (09:20 MYT)
  await demoAction(page, /Advance to selected ETA/)
  await expect(delivery1).toContainText("Awaiting receipt")
  await expect(delivery1).toContainText("09:20 MYT")

  const input = delivery1.getByLabel("Delivered litres")
  const reviewButton = delivery1.getByRole("button", { name: "Review receipt" })

  // Reject blank, zero, fraction and 5,001 L against 5,000 L
  await reviewButton.click()
  await expect(delivery1.getByText("Enter the delivered litres.")).toBeVisible()
  await expect(input).toBeFocused()

  for (const invalid of ["0", "12.5", "-5"]) {
    await input.fill(invalid)
    await reviewButton.click()
    await expect(delivery1.getByText("Enter a whole number from 1 to 5,000.")).toBeVisible()
  }

  await input.fill("5001")
  await reviewButton.click()
  await expect(delivery1.getByText("Delivered litres cannot exceed the planned 5,000 L.")).toBeVisible()

  // Keyboard review and Escape cancel leaves no receipt
  await input.fill("3500")
  await reviewButton.focus()
  await page.keyboard.press("Enter")
  const reviewDialog = page.getByRole("dialog", { name: "Review delivery receipt" })
  await expect(reviewDialog).toContainText("3,500 L")
  await expect(reviewDialog).toContainText("1,500 L (returns to queue)")
  await page.keyboard.press("Escape")
  await expect(reviewDialog).toHaveCount(0)
  await expect(reviewButton).toBeFocused()
  await expect(delivery1).toContainText("Awaiting receipt")

  // Keyboard confirm records 3,500 L partial receipt
  await page.keyboard.press("Enter")
  const confirmButton = reviewDialog.getByRole("button", { name: "Confirm receipt" })
  await confirmButton.focus()
  await page.keyboard.press("Enter")

  await expect(delivery1.getByRole("status")).toContainText("Receipt recorded for D-101: 3,500 L delivered. 1,500 L remaining for R-101.")
  await expect(delivery1).toContainText("Completed")
  await expect(delivery1).toContainText("Receipt final · 3,500 L delivered")
  await expect(delivery1.getByLabel("Delivered litres")).toHaveCount(0)

  // Check Overview and Analytics after partial receipt (18,500 L outstanding)
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  await expect(page.getByRole("link", { name: /Queued requests 3/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Active trips 1/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Outstanding water 18,500 L/ })).toBeVisible()

  // T-01 is immediately available again
  await page.getByRole("link", { name: "Fleet", exact: true }).click()
  await expect(page.getByRole("row", { name: /T-01.*Available/ })).toBeVisible()

  // R-101 is requeued with 1,500 L, original wait preserved, demand still locked
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const cedarDrawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(cedarDrawer).toContainText("1,500 L remaining")
  await expect(cedarDrawer).toContainText("locked because this request has already been dispatched")
  await expect(cedarDrawer.getByRole("button", { name: "Correct demand" })).toHaveCount(0)
  await expect(cedarDrawer).toContainText("17 Dec, 06:00 MYT")

  // Dispatch T-02 with a reason for remaining 1,500 L
  await cedarDrawer.getByRole("radio", { name: /T-02/ }).check()
  await cedarDrawer.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await cedarDrawer.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await cedarDrawer.getByRole("link", { name: "View delivery" }).click()

  const delivery2 = page.getByRole("region", { name: "Delivery D-102" })
  await expect(delivery2).toBeVisible()
  // Revisiting D-101 while D-102 is en route reflects active follow-up status instead of claiming queued
  await page.getByRole("link", { name: "D-101", exact: true }).click()
  await expect(delivery1).toContainText("1,500 L remains outstanding for R-101 (en route).")
  await page.getByRole("link", { name: "D-102", exact: true }).click()
  // In-transit 1,500 L stays included in outstanding demand (18,500 L)
  await demoAction(page, /Advance to selected ETA/)
  await expect(delivery2).toContainText("Awaiting receipt")
  await delivery2.getByLabel("Delivered litres").fill("1500")
  await delivery2.getByRole("button", { name: "Review receipt" }).click()
  await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
  await expect(delivery2.getByRole("status")).toContainText("Receipt recorded for D-102: 1,500 L delivered. R-101 is fulfilled (0 L remaining).")
  await expect(delivery2).toContainText("Completed")

  // Reload and verify persistence and no replay controls
  await page.reload()
  await expect(delivery2).toContainText("Completed")
  await expect(delivery2.getByLabel("Delivered litres")).toHaveCount(0)

  // Inspect R-101 history shows both trips and receipts and Fulfilled status
  await delivery2.getByRole("button", { name: "Cedar Flats · R-101" }).click()
  const fulfilledDrawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(fulfilledDrawer).toContainText("Fulfilled")
  await expect(fulfilledDrawer).toContainText("D-101 · T-01")
  await expect(fulfilledDrawer).toContainText("Receipt 3,500 L")
  await expect(fulfilledDrawer).toContainText("D-102 · T-02")
  await expect(fulfilledDrawer).toContainText("Receipt 1,500 L")
  await page.keyboard.press("Escape")

  // Verify Analytics reconciliation and drilldown
  await page.getByRole("link", { name: "Analytics", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible()

  const volumeTable = page.getByRole("region", { name: "District volume reconciliation table" })
  await expect(volumeTable.getByRole("row", { name: /Petaling.*2.*15,000 L.*5,000 L.*10,000 L/ })).toBeVisible()
  await expect(volumeTable.getByRole("row", { name: /Klang.*2.*7,000 L.*0 L.*7,000 L/ })).toBeVisible()
  await expect(volumeTable.getByRole("row", { name: /Total.*4.*22,000 L.*5,000 L.*17,000 L/ })).toBeVisible()

  const waitTable = page.getByRole("region", { name: "District waiting time and status counts table" })
  await expect(waitTable.getByRole("row", { name: /Petaling.*1.*0.*1.*Lake Hall · R-103/ })).toBeVisible()

  // Inspect underlying Petaling requests
  await volumeTable.getByRole("button", { name: "Inspect Petaling" }).click()
  const underlying = page.getByRole("region", { name: "Underlying district requests" })
  await expect(underlying.getByRole("row", { name: /Cedar Flats R-101.*Petaling.*Fulfilled.*2.*5,000 L.*5,000 L.*0 L/ })).toBeVisible()
  await expect(underlying.getByRole("row", { name: /Lake Hall R-103.*Petaling.*Queued.*0.*10,000 L.*0 L.*10,000 L/ })).toBeVisible()
  await expect(underlying.getByRole("row", { name: /Bay Clinic/ })).toHaveCount(0)

  // Reset restores original totals and removes receipts
  await resetDemo(page)
  await expect(page.getByText("09:00 MYT", { exact: true })).toBeVisible()
  await expect(page.getByRole("link", { name: /Outstanding water 22,000 L/ })).toBeVisible()
  await page.getByRole("link", { name: "Analytics", exact: true }).click()
  await expect(volumeTable.getByRole("row", { name: /Petaling.*2.*15,000 L.*0 L.*15,000 L/ })).toBeVisible()
  await expect(volumeTable.getByRole("row", { name: /Total.*4.*22,000 L.*0 L.*22,000 L/ })).toBeVisible()
})

test("full PRD walkthrough with T-03 replacing T-01 closes R-101 at 09:50 MYT with exact district totals", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // 09:00 -> Assign T-01 to R-101 (ETA 09:20 MYT)
  await dispatchRequest(page, "R-101", "Cedar Flats", /T-01/, "Longest wait")
  await expect(page.getByRole("region", { name: "Delivery D-101" })).toContainText("09:20 MYT")

  // 09:05 -> Trigger breakdown on D-101 and replace T-01 with T-03 (ETA 09:35 MYT)
  await demoAction(page, "Advance 5 minutes")
  await demoAction(page, /Trigger breakdown/)
  await page.getByRole("region", { name: "Delivery D-101" }).getByRole("link", { name: "Open incident" }).click()

  const incident = page.getByRole("region", { name: "Incident I-100" })
  await incident.getByRole("radio", { name: /T-03/ }).check()
  await incident.getByRole("button", { name: "Review replacement" }).click()
  await page.getByRole("dialog", { name: "Review replacement" }).getByRole("button", { name: "Confirm replacement" }).click()
  await expect(incident).toContainText("09:35 MYT")

  // Advance to 09:35 MYT arrival and record 3,500 L partial receipt
  await incident.getByRole("link", { name: "D-101", exact: true }).click()
  await demoAction(page, /Advance to selected ETA/)
  const delivery1 = page.getByRole("region", { name: "Delivery D-101" })
  await expect(delivery1).toContainText("09:35 MYT")
  await delivery1.getByLabel("Delivered litres").fill("3500")
  await delivery1.getByRole("button", { name: "Review receipt" }).click()
  await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()

  // Checkpoint after first receipt: 3 queued, 1 active, 2 available, 18,500 L outstanding
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  for (const metric of [/Queued requests 3/, /Active trips 1/, /Available tankers 2/, /Outstanding water 18,500 L/]) {
    await expect(page.getByRole("link", { name: metric })).toBeVisible()
  }

  // Assign T-02 to remaining 1,500 L (ETA 09:50 MYT), advance to arrival and confirm 1,500 L
  await dispatchRequest(page, "R-101", "Cedar Flats", /T-02/, "Longest wait")
  const delivery2 = page.getByRole("region", { name: "Delivery D-102" })
  await expect(delivery2).toContainText("09:50 MYT")
  await demoAction(page, /Advance to selected ETA/)
  await expect(page.getByLabel("Simulation date and time")).toContainText("09:50 MYT")
  await delivery2.getByLabel("Delivered litres").fill("1500")
  await delivery2.getByRole("button", { name: "Review receipt" }).click()
  await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
  await expect(delivery2).toContainText("17 Dec, 09:50 MYT")
  await expect(delivery2).toContainText("R-101 is closed as fulfilled")

  // Final checkpoint: 2 queued, 1 active, 2 available, 17,000 L outstanding
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  for (const metric of [/Queued requests 2/, /Active trips 1/, /Available tankers 2/, /Outstanding water 17,000 L/]) {
    await expect(page.getByRole("link", { name: metric })).toBeVisible()
  }

  // Analytics verifies Petaling 10,000 L outstanding and exactly 5,000 L delivered
  await page.getByRole("link", { name: "Analytics", exact: true }).click()
  const volumeTable = page.getByRole("region", { name: "District volume reconciliation table" })
  await expect(volumeTable.getByRole("row", { name: /Petaling.*2.*15,000 L.*5,000 L.*10,000 L/ })).toBeVisible()
  await expect(volumeTable.getByRole("row", { name: /Total.*4.*22,000 L.*5,000 L.*17,000 L/ })).toBeVisible()
})

test("prevents duplicate receipt confirmation across two tabs sharing a save", async ({ context, page }) => {
  await page.goto("/#deliveries?trip=D-100")
  await resetDemo(page)
  await page.goto("/#deliveries?trip=D-100")
  await demoAction(page, /Advance to selected ETA/)

  const second = await context.newPage()
  await second.goto("/#deliveries?trip=D-100")

  const firstDelivery = page.getByRole("region", { name: "Delivery D-100" })
  const secondDelivery = second.getByRole("region", { name: "Delivery D-100" })

  await firstDelivery.getByLabel("Delivered litres").fill("3000")
  await firstDelivery.getByRole("button", { name: "Review receipt" }).click()
  await secondDelivery.getByLabel("Delivered litres").fill("2000")
  await secondDelivery.getByRole("button", { name: "Review receipt" }).click()

  // Second tab confirms first
  await second.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
  await expect(secondDelivery).toContainText("Receipt final · 2,000 L delivered")

  // First tab tries to confirm stale review -> rejected cleanly
  await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
  await expect(firstDelivery.getByRole("alert")).toContainText("already been recorded")
  await expect(firstDelivery).toContainText("Receipt final · 2,000 L delivered")
})
