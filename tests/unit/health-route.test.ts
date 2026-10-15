import { expect, it } from "vitest";

import { GET } from "@/app/api/health/route";

it("reports process liveness without configuration or infrastructure details", async () => {
  const response = GET();

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
});
