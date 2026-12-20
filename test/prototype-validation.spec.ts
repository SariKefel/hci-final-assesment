import { expect, test, type Locator, type Page } from "@playwright/test"

type Rgba = [number, number, number, number]

const ROUTES = ["/", "/#map", "/#requests", "/#fleet", "/#deliveries", "/#incidents", "/#analytics"] as const

async function demoAction(page: Page, action: string | RegExp) {
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: action }).click()
}

async function resetDemo(page: Page) {
  await demoAction(page, "Reset demo")
  await page.getByRole("dialog", { name: "Reset the simulation?" }).getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
}

async function doubleClick(button: Locator) {
  await button.evaluate((el: HTMLButtonElement) => {
    el.click()
    el.click()
  })
}

async function dispatchCedar(page: Page, tankerPattern: RegExp, reason = "Longest wait") {
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const cedar = page.getByRole("dialog", { name: "Cedar Flats" })
  await cedar.getByRole("radio", { name: tankerPattern }).check()
  await cedar.getByLabel(/Reason for skipping/).selectOption(reason)
  await cedar.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await cedar.getByRole("link", { name: "View delivery" }).click()
}

async function assertOverviewTotals(
  page: Page,
  expected: { queued: number; active: number; available: number; outstanding: string },
) {
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  await expect(page.getByRole("link", { name: new RegExp(`Queued requests ${expected.queued}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Active trips ${expected.active}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Available tankers ${expected.available}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Outstanding water ${expected.outstanding}`) })).toBeVisible()
}

async function tabUntilFocused(page: Page, target: Locator, maxTabs = 25) {
  for (let i = 0; i < maxTabs; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return
    await page.keyboard.press("Tab")
  }
  await expect(target).toBeFocused()
}

interface ContrastViolation {
  text: string
  selector: string
  fg: string
  bg: string
  ratio: number
  required: number
  fontSize: number
  fontWeight: number
}

async function auditNormalTextContrast(page: Page): Promise<ContrastViolation[]> {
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
      if (rect.width <= 1 || rect.height <= 1) return false
      return true
    }

    const violations: ContrastViolation[] = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    let node: Node | null
    while ((node = walker.nextNode())) {
      const text = node.textContent?.trim()
      if (!text) continue
      const el = node.parentElement
      if (!el || !isVisibleElement(el)) continue
      if (el.closest(".maplibregl-ctrl-attrib")) continue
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
        const cls = typeof el.className === "string" && el.className.trim()
          ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}`
          : ""
        violations.push({
          text: text.slice(0, 50),
          selector: `${el.tagName.toLowerCase()}${cls}`,
          fg: `rgb(${Math.round(fg[0])}, ${Math.round(fg[1])}, ${Math.round(fg[2])})`,
          bg: `rgb(${Math.round(bg[0])}, ${Math.round(bg[1])}, ${Math.round(bg[2])})`,
          ratio: Math.round(ratio * 100) / 100,
          required,
          fontSize: Math.round(fontSize * 10) / 10,
          fontWeight,
        })
      }
    }
    return violations
  })
}

async function waitForDialogSettled(dialog: Locator) {
  await expect(dialog).toBeVisible()
  await expect.poll(() => dialog.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThanOrEqual(0.99)
  await dialog.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(undefined)))))
}

test("all seven connected views, drawers and review dialogs meet WCAG AA 4.5:1 normal text contrast", async ({ page }) => {
  await page.route("**/basemaps.cartocdn.com/**", (route) => route.abort("failed"))
  await page.goto("/")
  await resetDemo(page)

  const allViolations: { surface: string; violations: ContrastViolation[] }[] = []
  async function checkSurface(surface: string) {
    const violations = await auditNormalTextContrast(page)
    if (violations.length) allViolations.push({ surface, violations })
  }

  for (const route of ROUTES) {
    await page.goto(route)
    await expect(page.locator("#page-title")).toBeVisible()
    await checkSurface(route)
  }

  // TankerDetails drawer from Operations map
  await page.goto("/#map")
  await page.getByRole("complementary", { name: "Map records list" }).getByRole("button", { name: /T-04.*5,000 L/ }).click()
  await waitForDialogSettled(page.getByRole("dialog", { name: "Tanker T-04" }))
  await checkSurface("drawer:TankerDetails")
  await page.keyboard.press("Escape")

  // RequestDetails drawer (R-103 no-capacity warning)
  await page.goto("/#requests")
  await page.getByRole("button", { name: "Lake Hall R-103", exact: true }).click()
  await waitForDialogSettled(page.getByRole("dialog", { name: "Lake Hall" }))
  await checkSurface("drawer:R-103")
  await page.keyboard.press("Escape")

  // Add request dialog with inline validation errors
  await page.getByRole("button", { name: "Add request" }).click()
  const addDialog = page.getByRole("dialog", { name: "Add water request" })
  await waitForDialogSettled(addDialog)
  await addDialog.getByRole("button", { name: "Save request" }).click()
  await expect(addDialog.getByText("Choose a delivery site.")).toBeVisible()
  await checkSurface("dialog:add-request-errors")
  await page.keyboard.press("Escape")

  // Review assignment dialog
  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const cedar = page.getByRole("dialog", { name: "Cedar Flats" })
  await waitForDialogSettled(cedar)
  await cedar.getByRole("radio", { name: /T-01/ }).check()
  await cedar.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await cedar.getByRole("button", { name: "Review assignment" }).click()
  await waitForDialogSettled(page.getByRole("dialog", { name: "Review assignment" }))
  await checkSurface("dialog:review-assignment")
  await page.keyboard.press("Escape")
  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await page.keyboard.press("Escape")
  await expect(cedar).toHaveCount(0)

  // Reset confirmation dialog
  await demoAction(page, "Reset demo")
  await waitForDialogSettled(page.getByRole("dialog", { name: "Reset the simulation?" }))
  await checkSurface("dialog:reset")
  await page.keyboard.press("Escape")

  // Delivery detail awaiting receipt + Review delivery receipt dialog
  await page.goto("/#deliveries?trip=D-100")
  await demoAction(page, /Advance to selected ETA/)
  const delivery = page.getByRole("region", { name: "Delivery D-100" })
  await expect(delivery).toContainText("Awaiting receipt")
  await checkSurface("delivery:D-100-awaiting")
  await delivery.getByLabel("Delivered litres").fill("2500")
  await delivery.getByRole("button", { name: "Review receipt" }).click()
  await waitForDialogSettled(page.getByRole("dialog", { name: "Review delivery receipt" }))
  await checkSurface("dialog:review-receipt")
  await page.keyboard.press("Escape")

  // Open incident view + Review replacement dialog
  await resetDemo(page)
  await page.goto("/#deliveries?trip=D-100")
  await demoAction(page, /Trigger breakdown/)
  await page.getByRole("region", { name: "Delivery D-100" }).getByRole("link", { name: "Open incident" }).click()
  const incident = page.getByRole("region", { name: "Incident I-100" })
  await expect(incident).toBeVisible()
  await checkSurface("incident:I-100-open")
  await incident.getByRole("radio", { name: /T-02/ }).check()
  await incident.getByRole("button", { name: "Review replacement" }).click()
  await waitForDialogSettled(page.getByRole("dialog", { name: "Review replacement" }))
  await checkSurface("dialog:review-replacement")

  expect(allViolations, JSON.stringify(allViolations, null, 2)).toEqual([])
})

test("supports logical Tab keyboard order, visible focus, Escape cancel and focus return through dispatch, recovery and receipts", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Navigate to Water requests via logical Tab order from the top skip-link and open R-101
  const requestsLink = page.getByRole("link", { name: "Water requests", exact: true })
  await page.locator(".skip-link").focus()
  await tabUntilFocused(page, requestsLink)
  await expect(requestsLink).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(page.getByRole("heading", { name: "Water requests", exact: true })).toBeVisible()

  const cedarRowButton = page.getByRole("button", { name: "Cedar Flats R-101", exact: true })
  await tabUntilFocused(page, cedarRowButton, 30)
  await expect(cedarRowButton).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")

  // Dispatch flow via Tab traversal: choose T-01, override reason, Review assignment -> Escape cancel creates nothing -> Cancel button creates nothing -> Confirm
  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(drawer).toBeVisible()
  const t01Radio = drawer.getByRole("radio", { name: /T-01/ })
  await tabUntilFocused(page, t01Radio)
  await expect(t01Radio).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Space")
  await expect(t01Radio).toBeChecked()

  const overrideSelect = drawer.getByLabel(/Reason for skipping/)
  await tabUntilFocused(page, overrideSelect)
  await expect(overrideSelect).toHaveCSS("outline-style", "solid")
  await overrideSelect.selectOption("Longest wait")

  const reviewDispatchBtn = drawer.getByRole("button", { name: "Review assignment" })
  await tabUntilFocused(page, reviewDispatchBtn)
  await expect(reviewDispatchBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")

  // FR-07: Escape cancels assignment without creating a trip and restores focus
  const reviewDispatchDialog = page.getByRole("dialog", { name: "Review assignment" })
  await expect(reviewDispatchDialog).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(reviewDispatchDialog).toHaveCount(0)
  await expect(reviewDispatchBtn).toBeFocused()
  await expect(drawer).toContainText("Queued")

  // FR-07: Clicking Cancel button also creates nothing and restores focus
  await page.keyboard.press("Enter")
  await expect(reviewDispatchDialog).toBeVisible()
  const cancelDispatchBtn = reviewDispatchDialog.getByRole("button", { name: "Cancel" })
  await tabUntilFocused(page, cancelDispatchBtn)
  await expect(cancelDispatchBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(reviewDispatchDialog).toHaveCount(0)
  await expect(reviewDispatchBtn).toBeFocused()
  await expect(drawer).toContainText("Queued")

  // Confirm dispatch via keyboard
  await page.keyboard.press("Enter")
  const confirmDispatchBtn = reviewDispatchDialog.getByRole("button", { name: "Confirm dispatch" })
  await tabUntilFocused(page, confirmDispatchBtn)
  await expect(confirmDispatchBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(reviewDispatchDialog).toHaveCount(0)
  const viewDeliveryLink = drawer.getByRole("link", { name: "View delivery" })
  await expect(viewDeliveryLink).toBeFocused()
  await expect(viewDeliveryLink).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")

  // Trigger breakdown at 09:05 MYT and recover via Tab traversal
  await expect(page.getByRole("heading", { name: "Delivery D-101" })).toBeVisible()
  await demoAction(page, "Advance 5 minutes")
  await demoAction(page, /Trigger breakdown \(D-101\)/)
  const openIncidentLink = page.getByRole("region", { name: "Delivery D-101" }).getByRole("link", { name: "Open incident" })
  await openIncidentLink.click()

  const incident = page.getByRole("region", { name: "Incident I-100" })
  await expect(incident.getByRole("heading", { name: "Incident I-100" })).toBeFocused()
  const t03Radio = incident.getByRole("radio", { name: /T-03.*09:35 MYT/ })
  await tabUntilFocused(page, t03Radio)
  await expect(t03Radio).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Space")

  const reviewReplacementBtn = incident.getByRole("button", { name: "Review replacement" })
  await tabUntilFocused(page, reviewReplacementBtn)
  await expect(reviewReplacementBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  const reviewReplacementDialog = page.getByRole("dialog", { name: "Review replacement" })
  await waitForDialogSettled(reviewReplacementDialog)
  await page.keyboard.press("Escape")
  await expect(reviewReplacementDialog).toHaveCount(0)
  await expect(reviewReplacementBtn).toBeFocused()

  await page.keyboard.press("Enter")
  const confirmReplacementBtn = reviewReplacementDialog.getByRole("button", { name: "Confirm replacement" })
  await tabUntilFocused(page, confirmReplacementBtn)
  await expect(confirmReplacementBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(incident).toContainText("Resolved")

  // Advance to 09:35 MYT and confirm 3,500 L receipt via Tab traversal with visible focus checks
  await incident.getByRole("link", { name: "D-101", exact: true }).click()
  await demoAction(page, /Advance to selected ETA \(D-101 · 09:35 MYT\)/)
  const delivery = page.getByRole("region", { name: "Delivery D-101" })
  const litresInput = delivery.getByLabel("Delivered litres")
  await tabUntilFocused(page, litresInput)
  await page.keyboard.type("3500")

  const reviewReceiptBtn = delivery.getByRole("button", { name: "Review receipt" })
  await tabUntilFocused(page, reviewReceiptBtn)
  await expect(reviewReceiptBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")

  const reviewReceiptDialog = page.getByRole("dialog", { name: "Review delivery receipt" })
  await waitForDialogSettled(reviewReceiptDialog)
  await expect(reviewReceiptDialog.getByRole("button", { name: "Close dialog" })).toBeFocused()
  await page.keyboard.press("Escape")
  await expect(reviewReceiptDialog).toHaveCount(0)
  await expect(reviewReceiptBtn).toBeFocused()

  await page.keyboard.press("Enter")
  const confirmReceiptBtn = reviewReceiptDialog.getByRole("button", { name: "Confirm receipt" })
  await tabUntilFocused(page, confirmReceiptBtn)
  await expect(confirmReceiptBtn).toHaveCSS("outline-style", "solid")
  await page.keyboard.press("Enter")
  await expect(delivery).toContainText("Receipt final · 3,500 L delivered")
})

test("viewport checks at 1280x720, 1366x768, 1440x900 and 200% zoom reflow with contained table scrolling", async ({ page }) => {
  await page.route("**/basemaps.cartocdn.com/**", (route) => route.abort("failed"))

  for (const size of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size)
    for (const route of ROUTES) {
      await page.goto(route)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(size.width)
      await expect(page.getByRole("button", { name: "Demo controls" })).toBeInViewport()
    }
    await page.goto("/")
    await expect(page.getByRole("link", { name: /View water requests/ })).toBeInViewport()
    await page.goto("/#requests")
    await expect(page.getByRole("button", { name: "Add request" })).toBeInViewport()
  }

  // 1366x768: oldest queued site and urgent incident visible above the fold
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto("/")
  await resetDemo(page)
  await page.getByRole("link", { name: "Deliveries", exact: true }).click()
  await page.getByRole("link", { name: "D-100", exact: true }).click()
  await demoAction(page, /Trigger breakdown/)
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  await expect(page.getByRole("region", { name: "Longest wait" })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole("region", { name: "Incident status" })).toBeInViewport({ ratio: 1 })
  await expect(page.getByRole("region", { name: "Incident status" })).toContainText("Tanker breakdown")

  // 200% zoom equivalent (683x384 from 1366x768, and 640x360 from 1280x720)
  for (const zoomed of [
    { width: 683, height: 384 },
    { width: 640, height: 360 },
  ]) {
    await page.setViewportSize(zoomed)
    for (const route of ROUTES) {
      await page.goto(route)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(zoomed.width)
    }

    for (const check of [
      { route: "/#requests", region: "Water requests" },
      { route: "/#fleet", region: "Tankers" },
      { route: "/#deliveries", region: "Delivery trips" },
      { route: "/#analytics", region: "District volume reconciliation table" },
    ]) {
      await page.goto(check.route)
      const region = page.getByRole("region", { name: check.region, exact: true })
      await expect(region).toBeVisible()
      const overflowContained = await region.evaluate((el) => {
        const style = getComputedStyle(el)
        const scrollable = el.scrollWidth > el.clientWidth
        const allowsScroll = style.overflowX === "auto" || style.overflowX === "scroll"
        return !scrollable || allowsScroll
      })
      expect(overflowContained, `${check.route} ${check.region} at ${zoomed.width}px`).toBe(true)
    }
  }
})

test("keeps list dispatch usable while map tiles are still loading", async ({ page }) => {
  // Hold map tile requests in-flight so tiles remain pending throughout dispatch
  await page.route("**/basemaps.cartocdn.com/**", () => {})
  await page.goto("/#map")
  await resetDemo(page)
  await page.getByRole("link", { name: "Operations map", exact: true }).click()

  const list = page.getByRole("complementary", { name: "Map records list" })
  await expect(list).toBeVisible()
  await list.getByRole("button", { name: /Cedar Flats.*R-101/ }).click()
  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await drawer.getByRole("radio", { name: /T-01/ }).check()
  await drawer.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await drawer.getByRole("button", { name: "Review assignment" }).click()
  await page.getByRole("button", { name: "Confirm dispatch" }).click()
  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await expect(drawer.getByText("T-01 assigned to R-101. ETA 09:20 MYT.")).toBeVisible()
  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
  await expect(list.getByRole("button", { name: /Cedar Flats.*R-101.*En route/ })).toBeVisible()
})

test("measures visible local feedback within 200 ms in at least 19 of 20 trials", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  const durations: number[] = []
  async function measure(action: () => Promise<unknown>, verify: () => Promise<void>) {
    const start = await page.evaluate(() => performance.now())
    await action()
    await verify()
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined))))
    const end = await page.evaluate(() => performance.now())
    durations.push(Math.round((end - start) * 10) / 10)
  }

  await measure(
    () => page.getByRole("link", { name: "Water requests", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Water requests", exact: true })).toBeVisible(),
  )
  await measure(
    () => page.getByLabel("Sort by").selectOption("oldest"),
    () => expect(page.getByRole("row").nth(1)).toContainText("Cedar Flats"),
  )
  await measure(
    () => page.getByLabel("Sort by").selectOption("priority"),
    () => expect(page.getByRole("row").nth(1)).toContainText("Bay Clinic"),
  )
  await measure(
    () => page.getByLabel("District").selectOption("Petaling"),
    () => expect(page.getByRole("row")).toHaveCount(3),
  )
  await measure(
    () => page.getByLabel("District").selectOption(""),
    () => expect(page.getByRole("row")).toHaveCount(5),
  )
  await measure(
    () => page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click(),
    () => expect(page.getByRole("dialog", { name: "Cedar Flats" })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("radio", { name: /T-01/ }).check(),
    () => expect(page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("radio", { name: /T-01/ })).toBeChecked(),
  )
  await measure(
    () => page.getByRole("dialog", { name: "Cedar Flats" }).getByLabel(/Reason for skipping/).selectOption("Longest wait"),
    () => expect(page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("button", { name: "Review assignment" })).toBeEnabled(),
  )
  await measure(
    () => page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("button", { name: "Review assignment" }).click(),
    () => expect(page.getByRole("dialog", { name: "Review assignment" })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("button", { name: "Confirm dispatch" }).click(),
    () => expect(page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("link", { name: "View delivery" })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("dialog", { name: "Cedar Flats" }).getByRole("link", { name: "View delivery" }).click(),
    () => expect(page.getByRole("heading", { name: "Delivery D-101" })).toBeVisible(),
  )
  await expect(page.getByRole("dialog")).toHaveCount(0)
  await measure(
    () => page.getByRole("link", { name: "Fleet", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Fleet", exact: true })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("link", { name: "Analytics", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("region", { name: "District volume reconciliation table" }).getByRole("button", { name: "Inspect Petaling" }).click(),
    () => expect(page.getByRole("heading", { name: "Underlying requests · Petaling" })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("region", { name: "District volume reconciliation table" }).getByRole("button", { name: "Inspect Klang" }).click(),
    () => expect(page.getByRole("heading", { name: "Underlying requests · Klang" })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("link", { name: "Incidents", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Incidents", exact: true })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("link", { name: "Overview", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible(),
  )
  await measure(
    () => page.getByRole("button", { name: "Demo controls" }).click(),
    () => expect(page.getByRole("menu")).toBeVisible(),
  )
  await measure(
    () => page.getByRole("menuitem", { name: "Advance 5 minutes" }).click(),
    () => expect(page.getByLabel("Simulation date and time")).toContainText("09:05 MYT"),
  )
  await expect(page.getByRole("menu")).toHaveCount(0)
  await measure(
    () => page.getByRole("link", { name: "Deliveries", exact: true }).click(),
    () => expect(page.getByRole("heading", { name: "Deliveries", exact: true })).toBeVisible(),
  )

  const withinBudget = durations.filter((ms) => ms <= 200).length
  expect(durations).toHaveLength(20)
  expect(withinBudget, `Durations (ms): ${durations.join(", ")}`).toBeGreaterThanOrEqual(19)
})

test("handles R-103 no eligible tanker, double-click duplicate confirmation guards, fictional labels and disabled demo actions", async ({ page }) => {
  await page.goto("/")
  await resetDemo(page)

  // Fictional simulation labelling & separate demo controls
  await expect(page.getByText("Fictional sites and fleet")).toBeVisible()
  await page.getByRole("button", { name: "Demo controls" }).click()
  await expect(page.getByRole("menuitem", { name: /Advance to selected ETA \(select an en-route trip/ })).toBeDisabled()
  await expect(page.getByRole("menuitem", { name: /Trigger breakdown \(select an en-route trip/ })).toBeDisabled()
  await page.keyboard.press("Escape")

  // Alternative test: R-103 immediately after reset -> only T-05 has capacity and is out of service
  await page.getByRole("link", { name: "Water requests", exact: true }).click()
  await page.getByRole("button", { name: "Lake Hall R-103", exact: true }).click()
  const r103Drawer = page.getByRole("dialog", { name: "Lake Hall" })
  await expect(r103Drawer).toContainText("Only T-05 has enough capacity and it is out of service.")
  await expect(r103Drawer).toContainText("R-103 stays queued.")
  await expect(r103Drawer.getByRole("button", { name: "Review assignment" })).toHaveCount(0)
  for (const tanker of [/T-01.*Too small/, /T-02.*Too small/, /T-03.*Too small/, /T-04.*Busy/, /T-05.*Out of service/]) {
    await expect(r103Drawer.getByRole("radio", { name: tanker })).toBeDisabled()
  }
  await page.keyboard.press("Escape")
  await expect(page.getByRole("row", { name: /Lake Hall R-103.*10,000 L.*Queued/ })).toBeVisible()

  // Rapid double-click on Confirm dispatch creates only one trip (FR-07)
  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const r101Drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await r101Drawer.getByRole("radio", { name: /T-01/ }).check()
  await r101Drawer.getByLabel(/Reason for skipping/).selectOption("Longest wait")
  await r101Drawer.getByRole("button", { name: "Review assignment" }).click()
  await doubleClick(page.getByRole("button", { name: "Confirm dispatch" }))
  await expect(page.getByRole("dialog", { name: "Review assignment" })).toHaveCount(0)
  await r101Drawer.getByRole("link", { name: "View delivery" }).click()
  await expect(page.getByRole("row", { name: /D-101/ })).toHaveCount(1)
  await expect(page.getByRole("row", { name: /D-102/ })).toHaveCount(0)

  // Rapid double-click on Confirm replacement resolves incident cleanly once (FR-09)
  await demoAction(page, "Advance 5 minutes")
  await demoAction(page, /Trigger breakdown \(D-101\)/)
  await page.getByRole("region", { name: "Delivery D-101" }).getByRole("link", { name: "Open incident" }).click()
  const incident = page.getByRole("region", { name: "Incident I-100" })
  await incident.getByRole("radio", { name: /T-03/ }).check()
  await incident.getByRole("button", { name: "Review replacement" }).click()
  await doubleClick(page.getByRole("dialog", { name: "Review replacement" }).getByRole("button", { name: "Confirm replacement" }))
  await expect(page.getByRole("dialog", { name: "Review replacement" })).toHaveCount(0)
  await expect(incident).toContainText("Resolved")
  await expect(page.getByRole("link", { name: "0 open incidents" })).toBeVisible()

  // Rapid double-click on Confirm receipt records only one receipt (FR-11, FR-12)
  await incident.getByRole("link", { name: "D-101", exact: true }).click()
  await demoAction(page, /Advance to selected ETA \(D-101 · 09:35 MYT\)/)
  const delivery = page.getByRole("region", { name: "Delivery D-101" })
  await delivery.getByLabel("Delivered litres").fill("3500")
  await delivery.getByRole("button", { name: "Review receipt" }).click()
  await doubleClick(page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }))
  await expect(page.getByRole("dialog", { name: "Review delivery receipt" })).toHaveCount(0)
  await expect(delivery).toContainText("Receipt final · 3,500 L delivered")
  await expect(delivery).toContainText("1,500 L remains queued for R-101")
})

test("replays the full PRD walkthrough twice consecutively from reset and verifies all five checkpoints and D-100", async ({ page }) => {
  await page.goto("/")

  for (let replay = 1; replay <= 2; replay++) {
    // Checkpoint 1: Reset at 09:00 MYT
    await resetDemo(page)
    await expect(page.getByLabel("Simulation date and time")).toContainText("09:00 MYT")
    await assertOverviewTotals(page, { queued: 3, active: 1, available: 3, outstanding: "22,000 L" })

    // Checkpoint 2: Assign T-01 to R-101 using "Longest wait", ETA 09:20
    await dispatchCedar(page, /T-01/)
    await expect(page.getByRole("region", { name: "Delivery D-101" })).toContainText("09:20 MYT")
    await assertOverviewTotals(page, { queued: 2, active: 2, available: 2, outstanding: "22,000 L" })

    // Checkpoint 3: Advance 5 min to 09:05, break down D-101, replace with T-03, ETA 09:35 (same trip ID D-101)
    await page.getByRole("link", { name: "Deliveries", exact: true }).click()
    await page.getByRole("link", { name: "D-101", exact: true }).click()
    await demoAction(page, "Advance 5 minutes")
    await expect(page.getByLabel("Simulation date and time")).toContainText("09:05 MYT")
    await demoAction(page, /Trigger breakdown \(D-101\)/)
    await page.getByRole("region", { name: "Delivery D-101" }).getByRole("link", { name: "Open incident" }).click()

    const incident = page.getByRole("region", { name: "Incident I-100" })
    await expect(incident).toContainText("D-101")
    await incident.getByRole("radio", { name: /T-03.*09:35 MYT/ }).check()
    await incident.getByRole("button", { name: "Review replacement" }).click()
    await page.getByRole("dialog", { name: "Review replacement" }).getByRole("button", { name: "Confirm replacement" }).click()
    await expect(incident).toContainText("Resolved")
    await expect(incident).toContainText("09:35 MYT")
    await assertOverviewTotals(page, { queued: 2, active: 2, available: 1, outstanding: "22,000 L" })

    // Checkpoint 4: Advance to 09:35 MYT, verify D-100 stays active awaiting receipt after 09:15, confirm 3,500 L leaving 1,500 L
    await page.getByRole("link", { name: "Deliveries", exact: true }).click()
    await page.getByRole("link", { name: "D-101", exact: true }).click()
    await demoAction(page, /Advance to selected ETA \(D-101 · 09:35 MYT\)/)
    await expect(page.getByLabel("Simulation date and time")).toContainText("09:35 MYT")
    await expect(page.getByRole("row", { name: /D-100.*Hill Court.*T-04.*Awaiting receipt/ })).toBeVisible()

    const delivery1 = page.getByRole("region", { name: "Delivery D-101" })
    await delivery1.getByLabel("Delivered litres").fill("3500")
    await delivery1.getByRole("button", { name: "Review receipt" }).click()
    await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
    await expect(delivery1).toContainText("Completed")
    await assertOverviewTotals(page, { queued: 3, active: 1, available: 2, outstanding: "18,500 L" })

    // Checkpoint 5: Dispatch T-02 with reason, advance to 09:50 MYT, confirm 1,500 L -> R-101 closes, Petaling 10,000 L outstanding / 5,000 L delivered
    await dispatchCedar(page, /T-02/)
    const delivery2 = page.getByRole("region", { name: "Delivery D-102" })
    await expect(delivery2).toContainText("09:50 MYT")
    await demoAction(page, /Advance to selected ETA \(D-102 · 09:50 MYT\)/)
    await expect(page.getByLabel("Simulation date and time")).toContainText("09:50 MYT")
    await delivery2.getByLabel("Delivered litres").fill("1500")
    await delivery2.getByRole("button", { name: "Review receipt" }).click()
    await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
    await expect(delivery2).toContainText("R-101 is closed as fulfilled")
    await expect(page.getByRole("row", { name: /D-100.*Hill Court.*T-04.*Awaiting receipt/ })).toBeVisible()
    await assertOverviewTotals(page, { queued: 2, active: 1, available: 2, outstanding: "17,000 L" })

    await page.getByRole("link", { name: "Analytics", exact: true }).click()
    const volumeTable = page.getByRole("region", { name: "District volume reconciliation table" })
    await expect(volumeTable.getByRole("row", { name: /Petaling.*2.*15,000 L.*5,000 L.*10,000 L/ })).toBeVisible()
    await expect(volumeTable.getByRole("row", { name: /Total.*4.*22,000 L.*5,000 L.*17,000 L/ })).toBeVisible()
  }
})
