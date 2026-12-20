import { expect, test } from "@playwright/test"

const routes = ["/", "/#map", "/#requests", "/#fleet", "/#deliveries", "/#incidents", "/#analytics"]
const widths = [390, 768, 1024, 1366, 1440]

test("no horizontal page overflow across routes and responsive breakpoints", async ({ page }) => {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    for (const route of routes) {
      await page.goto(route)
      await expect(page.locator("#page-title")).toBeVisible()
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(width)
    }
  }
})

test("desktop navigation rail folds into an icon rail and unfolds", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.goto("/")

  const nav = page.getByRole("navigation", { name: "Dispatch workspace" })
  const collapse = page.getByRole("button", { name: "Collapse navigation" })
  await expect(collapse).toHaveAttribute("aria-expanded", "true")

  await collapse.click()
  await expect(nav).toHaveAttribute("data-collapsed", "")
  const expand = page.getByRole("button", { name: "Expand navigation" })
  await expect(expand).toHaveAttribute("aria-expanded", "false")
  await expect(page.getByLabel("Fictional simulation")).toBeVisible()

  await expand.click()
  await expect(nav).not.toHaveAttribute("data-collapsed", "")
  await expect(page.getByRole("link", { name: "Water requests", exact: true })).toBeVisible()
})

test("narrow viewports switch navigation to a drawer and keep request details usable", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto("/")

  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
  await expect(page.getByLabel("Fictional simulation")).toBeVisible()

  await page.getByRole("button", { name: "Open navigation" }).click()
  const nav = page.getByRole("navigation", { name: "Dispatch workspace" })
  await expect(nav).toBeVisible()
  await nav.getByRole("link", { name: "Water requests", exact: true }).click()
  await expect(page.getByRole("heading", { name: "Water requests", exact: true })).toBeVisible()

  const search = page.getByRole("searchbox", { name: "Search" })
  await search.fill("Cedar")
  await expect(page.getByRole("row")).toHaveCount(2)
  await page.getByRole("button", { name: "Clear search" }).click()
  await expect(search).toHaveValue("")
  await expect(search).toBeFocused()

  await page.getByRole("button", { name: "Cedar Flats R-101", exact: true }).click()
  const drawer = page.getByRole("dialog", { name: "Cedar Flats" })
  await expect(drawer).toBeVisible()
  await expect(drawer).toContainText("5,000 L remaining")
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(390)

  await page.keyboard.press("Escape")
  await expect(drawer).toHaveCount(0)
})
