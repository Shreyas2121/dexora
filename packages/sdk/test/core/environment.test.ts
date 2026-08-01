import { describe, expect, it } from "vitest";

import { systemClock, uuidGenerator } from "../../src/core/index.js";

describe("runtime environment", () => {
  it("returns current dates without sharing instances", () => {
    const first = systemClock.now();
    const second = systemClock.now();

    expect(first).toBeInstanceOf(Date);
    expect(Number.isNaN(first.getTime())).toBe(false);
    expect(second).not.toBe(first);
  });

  it("generates distinct UUIDs", () => {
    const first = uuidGenerator.generate();
    const second = uuidGenerator.generate();

    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(second).not.toBe(first);
  });

  it("supports cancellable sleep", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(systemClock.sleep(10, controller.signal)).rejects.toMatchObject({
      name: "AbortError",
    });
  });

  it("sleeps without requiring a cancellation signal", async () => {
    await expect(systemClock.sleep(0)).resolves.toBeUndefined();
  });

  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects invalid sleep duration: %s",
    async (milliseconds) => {
      await expect(systemClock.sleep(milliseconds)).rejects.toThrow(RangeError);
    },
  );
});
