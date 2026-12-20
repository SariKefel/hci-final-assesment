import { expect, test } from "@playwright/test"

test("diceui data tables support column sorting, faceted filtering, column visibility and reset", async ({ page }) => {
  await page.goto("/#fleet")
  const rows = page.getByRole("row")
  await expect(rows).toHaveCount(6)

  // Filter via DiceUI DataTableToolbar global search
  const fleetSearch = page.getByLabel("Search tankers...")
  await fleetSearch.fill("Lakeside")
  await expect(rows).toHaveCount(2)
  await expect(rows.nth(1)).toContainText("T-03")

  // Reset via DiceUI toolbar Reset button
  await page.getByRole("button", { name: "Reset filters" }).click()
  await expect(rows).toHaveCount(6)
  await expect(fleetSearch).toHaveValue("")

  // Sort by Capacity descending via DiceUI DataTableColumnHeader
  await page.getByRole("button", { name: "Capacity" }).click()
  await page.getByRole("menuitemcheckbox", { name: "Desc" }).click()
  await expect(rows.nth(1)).toContainText(/T-05.*10,000 L/)
  await expect(page).toHaveURL(/fleet\.sort=capacity\.desc/)

  // Faceted Status filter via DiceUI DataTableFacetedFilter
  await page.getByRole("button", { name: "Status" }).first().click()
  await page.getByRole("option", { name: "Available" }).click()
  await page.keyboard.press("Escape")
  await expect(rows).toHaveCount(4)
  await expect(rows.nth(1)).toContainText(/T-03.*8,000 L/)

  // Toggle column visibility via DiceUI DataTableViewOptions
  await page.getByRole("button", { name: "View columns" }).click()
  await page.getByRole("option", { name: "Simulated position" }).click()
  await page.keyboard.press("Escape")
  await expect(page.getByRole("columnheader", { name: "Simulated position" })).toHaveCount(0)

  // Demo reset clears URL table query state and returns to Overview
  await page.getByRole("button", { name: "Demo controls" }).click()
  await page.getByRole("menuitem", { name: "Reset demo" }).click()
  await page.getByRole("dialog", { name: "Reset the simulation?" }).getByRole("button", { name: "Reset demo" }).click()
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible()
  await expect(page).not.toHaveURL(/fleet\./)
})
