import { expect, type Page } from "@playwright/test";

export async function findInventoryAlert(page: Page, title: string | RegExp, group: "críticas" | "de stock bajo") {
  const region = page.getByRole("region", { name: "Listado de alertas operativas" });
  await expect(region).not.toHaveAttribute("aria-busy", "true");
  const card = '[role="alert"], [role="status"]';
  const matches = { has: page.getByText(title, { exact: typeof title === "string" }) };
  const direct = region.locator(card).filter(matches);
  const expand = region.getByRole("button", { name: new RegExp(`Ver más.*Alertas ${group}`, "i") });
  await expect(direct.or(expand).first()).toBeVisible();
  if (await expand.isVisible()) {
    await expand.click();
    return page.getByRole("dialog").locator(card).filter(matches);
  }
  return direct;
}
