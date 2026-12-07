import { expect, test } from "@playwright/test";

test("login page links to sign up", async ({ page }) => {
  await page.goto("/login");

  await expect(
    page.getByRole("heading", { name: "Welcome back!" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Create an account" }).click();

  await expect(page).toHaveURL(/\/signup/);
});

test("signup page links to log in", async ({ page }) => {
  await page.goto("/signup");

  await expect(
    page.getByRole("heading", { name: "Join the Trybe" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Log in" }).click();

  await expect(page).toHaveURL(/\/login/);
});
