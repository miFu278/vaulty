import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import type { Env } from "../src/index";

declare module "cloudflare:test" {
  interface ProvidedEnv extends Env {}
}

const url = "https://example.com/mpu/create";

describe("bearer token auth", () => {
  it("rejects a request without Authorization", async () => {
    const res = await SELF.fetch(url, { method: "POST" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("rejects a wrong token", async () => {
    const res = await SELF.fetch(url, {
      method: "POST",
      headers: { Authorization: "Bearer wrong-token" },
    });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "unauthorized" });
  });

  it("accepts the test token and returns 404 for the unimplemented route", async () => {
    const res = await SELF.fetch(url, {
      method: "POST",
      headers: { Authorization: "Bearer test-token" },
    });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not found" });
  });
});
