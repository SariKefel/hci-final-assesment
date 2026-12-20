import { expect, test, type Locator, type Page } from "@playwright/test"

type Rgba = [number, number, number, number]

async function waitForDialogReady(page: Page, dialog: Locator) {
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole("button", { name: "Close dialog" })).toBeFocused()
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
}

async function auditNormalTextContrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!

    function parseColor(color: string): Rgba {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = "rgba(0,0,0,0)"
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }

    function compositeOver(fg: Rgba, bg: Rgba): Rgba {
      const alpha = fg[3] + bg[3] * (1 - fg[3])
      if (alpha === 0) return [255, 255, 255, 1]
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / alpha,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / alpha,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / alpha,
        alpha,
      ]
    }

    function luminance([r, g, b]: Rgba): number {
      const channel = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }

    function contrastRatio(c1: Rgba, c2: Rgba): number {
      const l1 = luminance(c1)
      const l2 = luminance(c2)
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    }

    function getEffectiveBackground(el: Element): Rgba {
      const layers: Rgba[] = []
      let current: Element | null = el
      while (current) {
        const style = getComputedStyle(current)
        const bg = parseColor(style.backgroundColor)
        const opacity = parseFloat(style.opacity)
        if (bg[3] > 0) layers.push([bg[0], bg[1], bg[2], bg[3] * opacity])
        current = current.parentElement
      }
      let result: Rgba = [255, 255, 255, 1]
      for (let i = layers.length - 1; i >= 0; i--) {
        result = compositeOver(layers[i], result)
      }
      return result
    }

    function getEffectiveOpacity(el: Element): number {
      let opacity = 1
      let current: Element | null = el
      while (current) {
        opacity *= parseFloat(getComputedStyle(current).opacity)
        current = current.parentElement
      }
      return opacity
    }

    function isVisibleElement(el: Element): boolean {
      const style = getComputedStyle(el)
      if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) return false
      if (el.closest('[aria-hidden="true"]')) return false
      if (el.classList.contains("sr-only") || el.classList.contains("skip-link")) return false
      const rect = el.getBoundingClientRect()
      return rect.width > 1 && rect.height > 1
    }

    const violations: { text: string; ratio: number; required: number }[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
      const text = node.textContent?.trim()
      if (!text) continue
      const el = node.parentElement
      if (!el || !isVisibleElement(el)) continue
      if (el.closest("button:disabled, input:disabled, select:disabled, [aria-disabled='true'], [data-disabled]")) continue

      const style = getComputedStyle(el)
      const fontSize = parseFloat(style.fontSize)
      const fontWeight = parseInt(style.fontWeight, 10) || 400
      const required = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700) ? 3.0 : 4.5
      const bg = getEffectiveBackground(el)
      const rawFg = parseColor(style.color)
      const fg = compositeOver([rawFg[0], rawFg[1], rawFg[2], rawFg[3] * getEffectiveOpacity(el)], bg)
      const ratio = contrastRatio(fg, bg)

      if (ratio < required) {
        violations.push({ text: text.slice(0, 50), ratio: Math.round(ratio * 100) / 100, required })
      }
    }
    return violations
  })
}

async function switchRole(page: Page, role: "Coordinator" | "Tanker driver" | "Site representative") {
  await page.getByRole("button", { name: /^Role:/ }).click()
  await page.getByRole("menuitem", { name: role, exact: true }).click()
}

async function demoAction(page: Page, action: string | RegExp) {
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: action }).click()
}

async function resetDemo(page: Page) {
  await demoAction(page, "Reset demo")
  await page.getByRole("dialog", { name: "Reset the simulation?" }).getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
}

test("tanker driver view inspects T-04, T-01, T-05 and reports arrival without reducing outstanding litres", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Default role is Coordinator
  await expect(page.getByRole("button", { name: "Role: Coordinator" })).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Dispatch workspace" })).toBeVisible()

  // Switch to Tanker driver
  await switchRole(page, "Tanker driver")
  await expect(page.getByRole("button", { name: "Role: Tanker driver" })).toBeVisible()
  const nav = page.getByRole("navigation", { name: "Tanker driver workspace" })
  await expect(nav.getByRole("link", { name: /My assignment/ })).toBeVisible()
  await expect(nav.getByRole("link", { name: /Trip timeline/ })).toBeVisible()
  await expect(nav.getByRole("link", { name: "Water requests" })).toHaveCount(0)
  await expect(page.getByRole("link", { name: /open incident/i })).toHaveCount(0)

  const vehicleSelect = page.getByLabel("Vehicle")

  // T-01 at reset -> Available at Cedar depot
  await vehicleSelect.selectOption("T-01")
  await expect(page.getByText("Standing by at Cedar depot")).toBeVisible()
  await expect(page.getByText("Available", { exact: true }).first()).toBeVisible()

  // Demo controls disabled breakdown reason is scoped to the driver role
  await page.getByRole("button", { name: "Demo controls" }).click()
  await expect(page.getByRole("menuitem", { name: "Trigger breakdown (T-01 has no en-route trip)" })).toBeDisabled()
  await page.keyboard.press("Escape")

  // T-05 at reset -> Out of service at North maintenance yard
  await vehicleSelect.selectOption("T-05")
  await expect(page.getByText("Out of service · North maintenance yard")).toBeVisible()

  // T-04 at reset -> D-100 to Hill Court (3,000 L, ETA 09:15 MYT)
  await vehicleSelect.selectOption("T-04")
  const tripPanel = page.getByRole("region", { name: "Trip D-100 · Hill Court" })
  await expect(tripPanel).toBeVisible()
  await expect(tripPanel).toContainText("3,000 L")
  await expect(tripPanel).toContainText("09:15 MYT")

  // Escape cancels confirmation and returns focus to Report arrival button
  const arrivalButton = page.getByRole("button", { name: "Report arrival" })
  await arrivalButton.click()
  const arrivalDialog = page.getByRole("dialog", { name: "Confirm trip arrival?" })
  await waitForDialogReady(page, arrivalDialog)
  await page.keyboard.press("Escape")
  await expect(arrivalDialog).toHaveCount(0)
  await expect(arrivalButton).toBeFocused()

  // Confirm arrival updates D-100 to awaiting receipt without reducing outstanding litres
  await arrivalButton.click()
  await arrivalDialog.getByRole("button", { name: "Confirm arrival" }).click()
  await expect(page.getByText("Arrival reported · awaiting receipt")).toBeVisible()

  // Trip timeline shows read-only driver history
  await nav.getByRole("link", { name: /Trip timeline/ }).click()
  await expect(page.getByRole("heading", { name: "Trip timeline", exact: true })).toBeVisible()
  await expect(page.getByText("T-04 arrived on trip D-100 (reported by driver).")).toBeVisible()

  // Coordinator still sees 22,000 L outstanding (arrival alone changes no delivered volume)
  await switchRole(page, "Coordinator")
  await expect(page.getByRole("link", { name: /Outstanding water 22,000 L/ })).toBeVisible()
})

test("cross-role workflow: Coordinator -> Driver breakdown -> Coordinator replacement -> Site representative receipt -> Reload -> Reset", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // 1. Coordinator assigns T-01 to R-101 (Cedar Flats, 5,000 L, ETA 09:20 MYT) and advances 5 minutes
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await drawer.getByRole("radio", { name: /T-01/ }).check()
  await drawer.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await drawer.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await demoAction(page, "Advance 5 minutes")
  await expect(page.getByLabel("Simulation date and time")).toContainText("09:05 MYT")

  // 2. Tanker driver (T-01) reports breakdown on D-101
  await switchRole(page, "Tanker driver")
  await page.getByLabel("Vehicle").selectOption("T-01")
  await expect(page.getByRole("heading", { name: "Trip D-101 · Cedar Flats" })).toBeVisible()
  await expect(page.getByText("09:20 MYT").first()).toBeVisible()

  const breakdownButton = page.getByRole("button", { name: "Report breakdown" })
  await breakdownButton.click()
  const breakdownDialog = page.getByRole("dialog", { name: "Report tanker breakdown?" })
  await waitForDialogReady(page, breakdownDialog)
  await page.keyboard.press("Escape")
  await expect(breakdownDialog).toHaveCount(0)
  await expect(breakdownButton).toBeFocused()

  await breakdownButton.click()
  await breakdownDialog.getByRole("button", { name: "Confirm breakdown" }).click()
  await expect(page.getByText("Trip D-101 is blocked")).toBeVisible()
  await expect(page.getByRole("button", { name: "Report breakdown" })).toHaveCount(0)

  // 3. Site representative (Cedar Flats) sees ONLY Cedar Flats and sees the breakdown delay notice
  await switchRole(page, "Site representative")
  const siteNav = page.getByRole("navigation", { name: "Site representative workspace" })
  await expect(siteNav.getByRole("link", { name: /Site status/ })).toBeVisible()
  await expect(siteNav.getByRole("link", { name: /My requests/ })).toBeVisible()
  await expect(siteNav.getByRole("link", { name: /Delivery verification/ })).toBeVisible()
  await expect(page.getByLabel("Delivery site")).toHaveValue("cedar")
  await expect(page.getByText("Delivery delayed · D-101 blocked")).toBeVisible()
  await expect(page.getByText("R-101 · Cedar Flats")).toBeVisible()
  await expect(page.getByText("R-102")).toHaveCount(0)
  await expect(page.getByText("R-103")).toHaveCount(0)
  await expect(page.getByText("R-104")).toHaveCount(0)

  // 4. Coordinator sees the incident immediately and replaces T-01 with T-03 (revised ETA 09:35 MYT)
  await switchRole(page, "Coordinator")
  await expect(page.getByRole("link", { name: "1 open incident" })).toBeVisible()
  await page.getByRole("link", { name: "1 open incident" }).click()
  await page.getByRole("link", { name: "I-100", exact: true }).click()
  const incident = page.getByRole("region", { name: "Incident I-100" })
  await incident.getByRole("radio", { name: /T-03.*09:35 MYT/ }).check()
  await incident.getByRole("button", { name: "Review replacement" }).click()
  await page.getByRole("dialog", { name: "Review replacement" }).getByRole("button", { name: "Confirm replacement" }).click()
  await expect(incident).toContainText("Resolved")

  // 5. Site representative sees revised 09:35 MYT ETA
  await switchRole(page, "Site representative")
  await expect(page.getByText("Revised ETA 09:35 MYT · T-03 on D-101")).toBeVisible()

  // 6. Tanker driver (T-03) sees D-101, cannot trigger a second breakdown, and reports arrival
  await switchRole(page, "Tanker driver")
  await page.getByLabel("Vehicle").selectOption("T-03")
  await expect(page.getByRole("heading", { name: "Trip D-101 · Cedar Flats" })).toBeVisible()
  await expect(page.getByRole("button", { name: "Report breakdown" })).toBeDisabled()
  await page.getByRole("button", { name: "Report arrival" }).click()
  await page.getByRole("dialog", { name: "Confirm trip arrival?" }).getByRole("button", { name: "Confirm arrival" }).click()
  await expect(page.getByText("Arrival reported · awaiting receipt")).toBeVisible()

  // 7. Site representative verifies delivery: rejects 5,001 L, confirms 3,500 L -> 1,500 L queued
  await switchRole(page, "Site representative")
  await page.getByRole("link", { name: /Verify delivery/ }).click()
  await expect(page.getByRole("heading", { name: "Delivery verification", exact: true })).toBeVisible()

  const litresInput = page.getByLabel("Delivered litres")
  await litresInput.fill("5001")
  await page.getByRole("button", { name: "Review receipt" }).click()
  await expect(page.getByText("Delivered litres cannot exceed the planned 5,000 L.")).toBeVisible()
  await expect(litresInput).toBeFocused()

  await litresInput.fill("3500")
  const reviewReceiptBtn = page.getByRole("button", { name: "Review receipt" })
  await reviewReceiptBtn.click()
  const receiptDialog = page.getByRole("dialog", { name: "Review delivery receipt" })
  await waitForDialogReady(page, receiptDialog)
  await expect(receiptDialog).toContainText("1,500 L (returns to queue)")
  await page.keyboard.press("Escape")
  await expect(receiptDialog).toHaveCount(0)
  await expect(reviewReceiptBtn).toBeFocused()

  await reviewReceiptBtn.click()
  await receiptDialog.getByRole("button", { name: "Confirm receipt" }).click()
  await expect(page.locator(".role-status-banner")).toContainText("3,500 L delivered. 1,500 L remaining for R-101.")
  await expect(page.locator("#page-title")).toBeFocused()
  await expect(page.getByText("1,500 L still owed (queued)")).toBeVisible()

  // 8. Verify 1,500 L remaining and T-03 released across Driver and Coordinator views
  await switchRole(page, "Tanker driver")
  await page.getByLabel("Vehicle").selectOption("T-03")
  await expect(page.getByText("Standing by at Lakeside depot")).toBeVisible()

  await switchRole(page, "Coordinator")
  await expect(page.getByRole("link", { name: /Queued requests 3\b/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Active trips 1\b/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Available tankers 2\b/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Outstanding water 18,500 L/ })).toBeVisible()

  // 9. Site representative submits a pre-bound request for Cedar Flats with Escape cancel and validation
  await switchRole(page, "Site representative")
  const submitRequestBtn = page.getByRole("button", { name: "Submit water request" })
  await submitRequestBtn.click()
  const addDialog = page.getByRole("dialog", { name: "Submit water request · Cedar Flats" })
  await waitForDialogReady(page, addDialog)
  await page.keyboard.press("Escape")
  await expect(addDialog).toHaveCount(0)
  await expect(submitRequestBtn).toBeFocused()

  await submitRequestBtn.click()
  await expect(addDialog).toContainText("Cedar Flats · Petaling")
  await addDialog.getByLabel("Requested litres").fill("10001")
  await addDialog.getByRole("button", { name: "Save request" }).click()
  await expect(addDialog.getByText("Enter a whole number from 1 to 10,000.")).toBeVisible()

  await addDialog.getByLabel("Requested litres").fill("2000")
  await addDialog.getByLabel("Priority").selectOption("standard")
  await addDialog.getByRole("button", { name: "Save request" }).click()
  await expect(addDialog).toHaveCount(0)
  await expect(page.getByText("R-105 · Cedar Flats")).toBeVisible()

  // 10. Reload preserves active role, site selection, and scenario state
  await page.reload()
  await expect(page.getByRole("button", { name: "Role: Site representative" })).toBeVisible()
  await expect(page.getByLabel("Delivery site")).toHaveValue("cedar")
  await expect(page.getByText("R-105 · Cedar Flats")).toBeVisible()

  // 11. Reset demo restores Coordinator role, clears filters, and returns to Overview at 09:00 MYT
  await resetDemo(page)
  await expect(page.getByRole("button", { name: "Role: Coordinator" })).toBeVisible()
  await expect(page.getByLabel("Simulation date and time")).toContainText("09:00 MYT")
  await expect(page.getByRole("link", { name: /Queued requests 3\b/ })).toBeVisible()
  await expect(page.getByRole("link", { name: /Outstanding water 22,000 L/ })).toBeVisible()
})

test("responsive layout has no horizontal overflow across all three roles at 390px, 640px (200% zoom), 1280px, and 1440px", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  const widths = [390, 640, 1280, 1440]

  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })

    await switchRole(page, "Coordinator").catch(() => {})
    await page.goto("/#overview")
    await expect(page.locator("#page-title")).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)

    await switchRole(page, "Tanker driver")
    await page.getByLabel("Vehicle").selectOption("T-04")
    for (const hash of ["/#driver-assignment", "/#driver-timeline"]) {
      await page.goto(hash)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
    }

    await switchRole(page, "Site representative")
    for (const hash of ["/#site-status", "/#site-requests", "/#site-verification"]) {
      await page.goto(hash)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
    }
  }
})

test("driver and site representative views meet WCAG AA 4.5:1 contrast and support keyboard role switching", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Keyboard access on role switcher via logical Tab order
  const roleButton = page.getByRole("button", { name: "Role: Coordinator" })
  await page.locator(".skip-link").focus()
  for (let i = 0; i < 20; i++) {
    if (await roleButton.evaluate((el) => el === document.activeElement)) break
    await page.keyboard.press("Tab")
  }
  await expect(roleButton).toBeFocused()
  await expect(roleButton).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("menu")).toBeVisible()
  const driverItem = page.getByRole("menuitem", { name: "Tanker driver", exact: true })
  for (let i = 0; i < 4; i++) {
    if (await driverItem.evaluate((el) => el === document.activeElement)) break
    await page.keyboard.press("ArrowDown")
  }
  await expect(driverItem).toBeFocused()
  await page.keyboard.press("Enter")
  await expect(page.getByRole("button", { name: "Role: Tanker driver" })).toBeVisible()

  const allViolations: { surface: string; violations: { text: string; ratio: number; required: number }[] }[] = []
  async function checkSurface(surface: string) {
    await expect(page.getByRole("menu")).toHaveCount(0)
    await expect.poll(() => auditNormalTextContrast(page), { timeout: 2000 }).toEqual([])
    const violations = await auditNormalTextContrast(page)
    if (violations.length) allViolations.push({ surface, violations })
  }

  await page.getByLabel("Vehicle").selectOption("T-04")
  await checkSurface("driver:assignment:T-04")
  await page.getByLabel("Vehicle").selectOption("T-01")
  await checkSurface("driver:assignment:T-01")
  await page.getByLabel("Vehicle").selectOption("T-05")
  await checkSurface("driver:assignment:T-05")
  await page.getByLabel("Vehicle").selectOption("T-04")
  await page.goto("/#driver-timeline")
  await expect(page.getByRole("heading", { name: "Trip timeline", exact: true })).toBeVisible()
  await checkSurface("driver:timeline:T-04")

  await switchRole(page, "Site representative")
  await checkSurface("site:status:cedar")
  await page.goto("/#site-requests")
  await expect(page.getByRole("heading", { name: "My requests", exact: true })).toBeVisible()
  await checkSurface("site:requests:cedar")
  await page.goto("/#site-verification")
  await expect(page.getByRole("heading", { name: "Delivery verification", exact: true })).toBeVisible()
  await checkSurface("site:verification:cedar")

  expect(allViolations, JSON.stringify(allViolations, null, 2)).toEqual([])
})
