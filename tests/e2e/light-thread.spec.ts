import { expect, test } from "@playwright/test";

test("the light thread ends at the red recording button and respects reduced motion", async ({
  page,
}) => {
  await page.goto("/privacy");
  await expect(page.getByTestId("light-thread")).toBeAttached();
  await page.evaluate(() =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
  );
  await expect
    .poll(() =>
      page
        .locator(".record-halo")
        .evaluate((element) => Number(getComputedStyle(element).opacity)),
    )
    .toBeGreaterThan(0.95);
  const alignment = await page.evaluate(() => {
    const svg = document.querySelector<SVGSVGElement>(".light-thread")!;
    const paths = document.querySelectorAll<SVGPathElement>(".thread-guide");
    const button = document
      .querySelector(".record-orb")!
      .getBoundingClientRect();
    return Array.from(paths, (path) => {
      const point = path
        .getPointAtLength(path.getTotalLength())
        .matrixTransform(svg.getScreenCTM()!);
      return Math.hypot(
        point.x - (button.left + button.width / 2),
        point.y - (button.top + button.height / 2),
      );
    });
  });
  expect(alignment).toHaveLength(2);
  expect(Math.max(...alignment)).toBeLessThan(2);
  await expect(page.locator(".record-orb")).toHaveCSS(
    "background-image",
    /249, 92, 85/,
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload();
  await expect(
    page.getByRole("link", { name: "Record a story", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".record-shimmer")).toBeHidden();
  await expect(page.locator(".light-thread circle")).toHaveCount(0);
});

test("a selected photo carries its question into the camera preview", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Explore Our song" }).click();
  await expect(page.locator(".album-question h2")).toContainText("What song");
  await page.getByRole("button", { name: "The long way home" }).click();
  await page.getByRole("link", { name: "Tell this story" }).click();
  await page.getByRole("link", { name: "Record a story", exact: true }).click();
  await expect(page.getByLabel("Microphone level")).toBeVisible();
  await expect(page.locator(".prompt-panel h2")).toHaveText(
    "Which trip with a friend would you take all over again?",
  );
});
