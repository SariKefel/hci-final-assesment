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

async function checkCheckpoints(
  page: Page,
  expected: { queued: number; active: number; available: number; outstanding: string },
) {
  await page.getByRole("link", { name: "Overview", exact: true }).click()
  await expect(page.getByRole("link", { name: new RegExp(`Queued requests ${expected.queued}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Active trips ${expected.active}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Available tankers ${expected.available}\\b`) })).toBeVisible()
  await expect(page.getByRole("link", { name: new RegExp(`Outstanding water ${expected.outstanding}`) })).toBeVisible()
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

    function parseColor(color: string): [number, number, number, number] {
      ctx.clearRect(0, 0, 1, 1)
      ctx.fillStyle = "rgba(0,0,0,0)"
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }

    function compositeOver(
      fg: [number, number, number, number],
      bg: [number, number, number, number],
    ): [number, number, number, number] {
      const alpha = fg[3] + bg[3] * (1 - fg[3])
      if (alpha === 0) return [255, 255, 255, 1]
      return [
        (fg[0] * fg[3] + bg[0] * bg[3] * (1 - fg[3])) / alpha,
        (fg[1] * fg[3] + bg[1] * bg[3] * (1 - fg[3])) / alpha,
        (fg[2] * fg[3] + bg[2] * bg[3] * (1 - fg[3])) / alpha,
        alpha,
      ]
    }

    function luminance([r, g, b]: [number, number, number, number]): number {
      const channel = (v: number) => {
        const s = v / 255
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
      }
      return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
    }

    function contrastRatio(c1: [number, number, number, number], c2: [number, number, number, number]): number {
      const l1 = luminance(c1)
      const l2 = luminance(c2)
      const lighter = Math.max(l1, l2)
      const darker = Math.min(l1, l2)
      return (lighter + 0.05) / (darker + 0.05)
    }

    function getEffectiveBackground(el: Element): [number, number, number, number] {
      const layers: [number, number, number, number][] = []
      let current: Element | null = el
      while (current) {
        const style = getComputedStyle(current)
        const bg = parseColor(style.backgroundColor)
        const opacity = parseFloat(style.opacity)
        if (bg[3] > 0) {
          layers.push([bg[0], bg[1], bg[2], bg[3] * opacity])
        }
        current = current.parentElement
      }
      // Base canvas is white
      let result: [number, number, number, number] = [255, 255, 255, 1]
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
      if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
        return false
      }
      if (el.closest('[aria-hidden="true"]')) return false
      if (el.classList.contains("sr-only") || el.classList.contains("skip-link")) return false
      const rect = el.getBoundingClientRect()
      if (rect.width <= 1 || rect.height <= 1) return false
      // Skip sr-only patterns (clip-path / 1px box)
      if (style.position === "absolute" && rect.width <= 1 && rect.height <= 1) return false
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
      // Skip MapLibre attribution/canvas internals that are third-party controls
      if (el.closest(".maplibregl-ctrl-attrib")) continue
      // Skip disabled controls (WCAG 1.4.3 exempts inactive/disabled UI components)
      const disabledControl = el.closest("button:disabled, input:disabled, select:disabled, [aria-disabled='true'], [data-disabled]")
      if (disabledControl) continue

      const style = getComputedStyle(el)
      const fontSize = parseFloat(style.fontSize)
      const fontWeight = parseInt(style.fontWeight, 10) || 400
      const isLarge = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700)
      const required = isLarge ? 3.0 : 4.5

      const bg = getEffectiveBackground(el)
      const rawFg = parseColor(style.color)
      const effectiveOpacity = getEffectiveOpacity(el)
      const fg = compositeOver([rawFg[0], rawFg[1], rawFg[2], rawFg[3] * effectiveOpacity], bg)
      const ratio = contrastRatio(fg, bg)

      if (ratio < required) {
        const cls = typeof el.className === "string" && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join(".")}` : ""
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

test("all seven connected views and key drawers meet WCAG AA 4.5:1 normal text contrast", async ({ page }) => {
  await page.route("**/basemaps.cartocdn.com/**", (route) => route.abort("failed"))
  await page.goto("/")
  await resetDemo(page)

  const routes = ["/", "/#map", "/#requests", "/#fleet", "/#deliveries", "/#incidents", "/#analytics"]
  const allViolations: { route: string; violations: ContrastViolation[] }[] = []

  for (const route of routes) {
    await page.goto(route)
    await expect(page.locator("#page-title")).toBeVisible()
    const violations = await auditNormalTextContrast(page)
    if (violations.length) allViolations.push({ route, violations })
  }

  // Also inspect RequestDetails drawer (including R-103 warning notice), TankerDetails, Add Request errors, Incident I-100, and Delivery awaiting receipt
  await page.goto("/#requests")
  await page.getByRole("button", { name: "Lake Hall R-103", exact: true }).click()
  const r103Dialog = page.getByRole("dialog", { name: "Lake Hall" })
  await expect(r103Dialog).toBeVisible()
  await expect.poll(() => r103Dialog.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThanOrEqual(0.99)
  const r103Violations = await auditNormalTextContrast(page)
  if (r103Violations.length) allViolations.push({ route: "drawer:R-103", violations: r103Violations })
  await page.keyboard.press("Escape")

  // Add request dialog with inline validation errors
  await page.getByRole("button", { name: "Add request" }).click()
  const addDialog = page.getByRole("dialog", { name: "Add water request" })
  await expect(addDialog).toBeVisible()
  await addDialog.getByRole("button", { name: "Save request" }).click()
  await expect(addDialog.getByText("Choose a delivery site.")).toBeVisible()
  await expect.poll(() => addDialog.evaluate((el) => parseFloat(getComputedStyle(el).opacity))).toBeGreaterThanOrEqual(0.99)
  const addFormViolations = await auditNormalTextContrast(page)
  if (addFormViolations.length) allViolations.push({ route: "dialog:add-request-errors", violations: addFormViolations })
  await page.keyboard.press("Escape")

  // Delivery detail awaiting receipt
  await page.goto("/#deliveries?trip=D-100")
  await demoAction(page, /Advance to selected ETA/)
  await expect(page.getByRole("region", { name: "Delivery D-100" })).toContainText("Awaiting receipt")
  const receiptViolations = await auditNormalTextContrast(page)
  if (receiptViolations.length) allViolations.push({ route: "delivery:D-100-awaiting", violations: receiptViolations })

  // Open incident view after breakdown
  await resetDemo(page)
  await page.goto("/#deliveries?trip=D-100")
  await demoAction(page, /Trigger breakdown/)
  await page.getByRole("region", { name: "Delivery D-100" }).getByRole("link", { name: "Open incident" }).click()
  await expect(page.getByRole("region", { name: "Incident I-100" })).toBeVisible()
  const incidentViolations = await auditNormalTextContrast(page)
  if (incidentViolations.length) allViolations.push({ route: "incident:I-100-open", violations: incidentViolations })

  expect(allViolations, JSON.stringify(allViolations, null, 2)).toEqual([])
})

test("viewport checks at 1280x720, 1366x768, 1440x900 and 200% zoom reflow with contained table scrolling", async ({ page }) => {
  await page.route("**/basemaps.cartocdn.com/**", (route) => route.abort("failed"))
  const routes = ["/", "/#map", "/#requests", "/#fleet", "/#deliveries", "/#incidents", "/#analytics"]

  for (const size of [
    { width: 1280, height: 720 },
    { width: 1440, height: 900 },
  ]) {
    await page.setViewportSize(size)
    for (const route of routes) {
      await page.goto(route)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(size.width)
      // Primary topbar actions stay reachable without horizontal scroll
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
    for (const route of routes) {
      await page.goto(route)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(zoomed.width)
    }

    // Verify table regions contain horizontal scrolling instead of expanding the page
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

  // 20 distinct local interactions across the dispatch workspace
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
  const confirmDispatch = page.getByRole("button", { name: "Confirm dispatch" })
  await confirmDispatch.evaluate((btn: HTMLButtonElement) => {
    btn.click()
    btn.click()
  })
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
  const confirmReplacement = page.getByRole("dialog", { name: "Review replacement" }).getByRole("button", { name: "Confirm replacement" })
  await confirmReplacement.evaluate((btn: HTMLButtonElement) => {
    btn.click()
    btn.click()
  })
  await expect(page.getByRole("dialog", { name: "Review replacement" })).toHaveCount(0)
  await expect(incident).toContainText("Resolved")
  await expect(page.getByRole("link", { name: "0 open incidents" })).toBeVisible()

  // Rapid double-click on Confirm receipt records only one receipt (FR-11, FR-12)
  await incident.getByRole("link", { name: "D-101", exact: true }).click()
  await demoAction(page, /Advance to selected ETA \(D-101 · 09:35 MYT\)/)
  const delivery = page.getByRole("region", { name: "Delivery D-101" })
  await delivery.getByLabel("Delivered litres").fill("3500")
  await delivery.getByRole("button", { name: "Review receipt" }).click()
  const confirmReceiptBtn = page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" })
  await confirmReceiptBtn.evaluate((btn: HTMLButtonElement) => {
    btn.click()
    btn.click()
  })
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
    await checkCheckpoints(page, { queued: 3, active: 1, available: 3, outstanding: "22,000 L" })

    // Checkpoint 2: Assign T-01 to R-101 using "Longest wait", ETA 09:20
    await page.getByRole("link", { name: "Water requests", exact: true }).click()
    await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
    const cedar = page.getByRole("dialog", { name: "Cedar Flats" })
    await cedar.getByRole("radio", { name: /T-01/ }).check()
    await cedar.getByLabel(/Reason for skipping/).selectOption("Longest wait")
    await cedar.getByRole("button", { name: "Review assignment" }).click()
    await page.getByRole("button", { name: "Confirm dispatch" }).click()
    await cedar.getByRole("link", { name: "View delivery" }).click()
    await expect(page.getByRole("region", { name: "Delivery D-101" })).toContainText("09:20 MYT")
    await checkCheckpoints(page, { queued: 2, active: 2, available: 2, outstanding: "22,000 L" })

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
    await checkCheckpoints(page, { queued: 2, active: 2, available: 1, outstanding: "22,000 L" })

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
    await checkCheckpoints(page, { queued: 3, active: 1, available: 2, outstanding: "18,500 L" })

    // Checkpoint 5: Dispatch T-02 with reason, advance to 09:50 MYT, confirm 1,500 L -> R-101 closes, Petaling 10,000 L outstanding / 5,000 L delivered
    await page.getByRole("link", { name: "Water requests", exact: true }).click()
    await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
    await cedar.getByRole("radio", { name: /T-02/ }).check()
    await cedar.getByLabel(/Reason for skipping/).selectOption("Longest wait")
    await cedar.getByRole("button", { name: "Review assignment" }).click()
    await page.getByRole("button", { name: "Confirm dispatch" }).click()
    await cedar.getByRole("link", { name: "View delivery" }).click()

    const delivery2 = page.getByRole("region", { name: "Delivery D-102" })
    await expect(delivery2).toContainText("09:50 MYT")
    await demoAction(page, /Advance to selected ETA \(D-102 · 09:50 MYT\)/)
    await expect(page.getByLabel("Simulation date and time")).toContainText("09:50 MYT")
    await delivery2.getByLabel("Delivered litres").fill("1500")
    await delivery2.getByRole("button", { name: "Review receipt" }).click()
    await page.getByRole("dialog", { name: "Review delivery receipt" }).getByRole("button", { name: "Confirm receipt" }).click()
    await expect(delivery2).toContainText("R-101 is closed as fulfilled")
    await expect(page.getByRole("row", { name: /D-100.*Hill Court.*T-04.*Awaiting receipt/ })).toBeVisible()
    await checkCheckpoints(page, { queued: 2, active: 1, available: 2, outstanding: "17,000 L" })

    await page.getByRole("link", { name: "Analytics", exact: true }).click()
    const volumeTable = page.getByRole("region", { name: "District volume reconciliation table" })
    await expect(volumeTable.getByRole("row", { name: /Petaling.*2.*15,000 L.*5,000 L.*10,000 L/ })).toBeVisible()
    await expect(volumeTable.getByRole("row", { name: /Total.*4.*22,000 L.*5,000 L.*17,000 L/ })).toBeVisible()
  }
})
