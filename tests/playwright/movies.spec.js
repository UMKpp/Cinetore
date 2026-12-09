const fs = require("node:fs");
const path = require("node:path");
const { expect, test } = require("@playwright/test");

const runtimeState = JSON.parse(fs.readFileSync(
  path.resolve(__dirname, "../../test-results/.runtime-state.json"),
  "utf8"
));

async function searchMovies(page, { title = "", genre = "" } = {}) {
  await page.goto("/Movies");

  if (title) {
    await page.locator('input[name="searchString"]').fill(title);
  }

  if (genre) {
    await page.getByRole("button", { name: genre, exact: true }).click();
  }

  await page.getByRole("button", { name: "Search", exact: true }).click();
}

test("homepage navigation opens the movie browser", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Make your day with Cinetore" })).toBeVisible();

  await page.getByRole("link", { name: "Genres", exact: true }).click();
  await expect(page).toHaveURL(/\/Movies(?:\?.*)?$/);
  await expect(page.getByRole("heading", { name: "Explore Movies by Genre" })).toBeVisible();
});

test("searches by part of a movie title", async ({ page }) => {
  await searchMovies(page, { title: "Not" });

  await expect(page.locator(".genre-movie-title").filter({ hasText: "Red Notice" })).toHaveCount(1);
  await expect(page.locator(".genre-movie-title").filter({ hasText: "Marriage Story" })).toHaveCount(0);
});

test("searches by genre", async ({ page }) => {
  await searchMovies(page, { genre: "Action" });

  await expect(page.locator(".genre-movie-title").filter({ hasText: "Red Notice" })).toHaveCount(1);
  await expect(page.locator(".genre-movie-title").filter({ hasText: "Marriage Story" })).toHaveCount(0);
});

test("applies the title and genre filters together", async ({ page }) => {
  await searchMovies(page, { title: "Red", genre: "Action" });
  await expect(page.locator(".genre-movie-title").filter({ hasText: "Red Notice" })).toHaveCount(1);

  await searchMovies(page, { title: "Red", genre: "Drama" });
  await expect(page.locator(".genre-empty-state")).toHaveText("No movies found.");
});

test("empty search input leaves the full catalog available", async ({ page }) => {
  await searchMovies(page);

  await expect(page.locator(".genre-movie-title").filter({ hasText: "Red Notice" })).toHaveCount(1);
  await expect(page.locator(".genre-movie-title").filter({ hasText: "Extraction" })).toHaveCount(1);
});

test("shows an empty state when a title does not match", async ({ page }) => {
  await searchMovies(page, { title: "CinetoreNoMatchingMovie" });

  await expect(page.locator(".genre-empty-state")).toHaveText("No movies found.");
});

test("matches title searches without regard to case when the database collation supports it", async ({ page }) => {
  test.skip(!runtimeState.caseInsensitive, `Database collation ${runtimeState.collation} is case-sensitive.`);

  await searchMovies(page, { title: "red notice" });
  await expect(page.locator(".genre-movie-title").filter({ hasText: "Red Notice" })).toHaveCount(1);
});

test("creates, reads, edits, and confirms deletion of a movie", async ({ page }) => {
  const title = `Playwright Movie ${Date.now()}`;
  const editedTitle = `${title} Edited`;

  await page.goto("/Movies");
  await page.getByRole("link", { name: "Add a movie", exact: true }).click();
  await expect(page).toHaveURL(/\/Movies\/Create$/);

  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Genre").fill("Science Fiction");
  await page.getByLabel("Description").fill("Created by the Playwright end-to-end test.");
  await page.getByLabel("Price").fill("14.50");
  await page.getByRole("button", { name: "Create", exact: true }).click();

  await expect(page).toHaveURL(/\/Movies\/Details\/\d+$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  await expect(page.getByText("Created by the Playwright end-to-end test.")).toBeVisible();

  await page.getByRole("link", { name: /Edit/ }).click();
  await expect(page).toHaveURL(/\/Movies\/Edit\/\d+$/);
  await page.getByLabel("Title").fill(editedTitle);
  await page.getByLabel("Genre").fill("Adventure");
  await page.getByLabel("Description").fill("Updated by the Playwright end-to-end test.");
  await page.getByLabel("Price").fill("25.00");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();

  await expect(page).toHaveURL(/\/Movies(?:\?.*)?$/);
  await expect(page.locator(".genre-movie-title").filter({ hasText: editedTitle })).toHaveCount(1);
  await page.locator(".genre-movie-title").filter({ hasText: editedTitle }).click();
  await expect(page.getByRole("heading", { name: editedTitle })).toBeVisible();
  await expect(page.getByText("Updated by the Playwright end-to-end test.")).toBeVisible();

  await page.getByRole("link", { name: /Delete/ }).click();
  await expect(page).toHaveURL(/\/Movies\/Delete\/\d+$/);
  await expect(page.getByRole("heading", { name: "Confirm Delete" })).toBeVisible();
  await page.getByRole("button", { name: "Yes, Delete", exact: true }).click();
  await expect(page).toHaveURL(/\/Movies(?:\?.*)?$/);
  await page.locator('input[name="searchString"]').fill(editedTitle);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.locator(".genre-empty-state")).toHaveText("No movies found.");
});

test("validates missing required fields on the server", async ({ page }) => {
  await page.goto("/Movies/Create");
  await page.getByLabel("Title").fill("");
  await page.getByLabel("Genre").fill("");
  await expect(page.locator('form input[name="__RequestVerificationToken"]')).toHaveCount(1);

  const postResponse = page.waitForResponse((response) =>
    response.url().endsWith("/Movies/Create") && response.request().method() === "POST"
  );
  await page.locator('form[action="/Movies/Create"]')
    .evaluate((form) => HTMLFormElement.prototype.submit.call(form));
  expect((await postResponse).status()).toBe(200);

  await expect(page.locator('[data-valmsg-for="Title"]')).toHaveText("The Title field is required.");
  await expect(page.locator('[data-valmsg-for="Genre"]')).toHaveText("The Genre field is required.");
});

test("validates an out-of-range price on the server", async ({ page }) => {
  await page.goto("/Movies/Create");
  await page.getByLabel("Title").fill("Invalid price fixture");
  await page.getByLabel("Genre").fill("Drama");
  await page.getByLabel("Price").fill("1001");
  await expect(page.locator('form input[name="__RequestVerificationToken"]')).toHaveCount(1);

  const postResponse = page.waitForResponse((response) =>
    response.url().endsWith("/Movies/Create") && response.request().method() === "POST"
  );
  await page.locator('form[action="/Movies/Create"]')
    .evaluate((form) => HTMLFormElement.prototype.submit.call(form));
  expect((await postResponse).status()).toBe(200);

  await expect(page.locator('[data-valmsg-for="Price"]')).toHaveText(
    "The field Price must be between 0 and 1000."
  );
});
