import { describe, expect, it } from "vitest";

import { FakeClock, SequenceIdGenerator } from "../../src/testing/index.js";

describe("FakeClock", () => {
  it("advances deterministically and records sleeps", async () => {
    const clock = new FakeClock("2026-08-01T00:00:00.000Z");

    clock.advanceBy(250);
    await clock.sleep(750);

    expect(clock.now().toISOString()).toBe("2026-08-01T00:00:01.000Z");
    expect(clock.sleepDurations).toEqual([750]);
    expect(Object.isFrozen(clock.sleepDurations)).toBe(true);
  });

  it("rejects an already-cancelled sleep without advancing", async () => {
    const clock = new FakeClock();
    const controller = new AbortController();
    controller.abort(new Error("cancelled"));

    await expect(clock.sleep(100, controller.signal)).rejects.toThrow("cancelled");
    expect(clock.now().getTime()).toBe(0);
    expect(clock.sleepDurations).toEqual([]);
  });

  it("creates an AbortError when a test signal has no reason", async () => {
    const clock = new FakeClock();
    const signal = { aborted: true, reason: undefined } as AbortSignal;

    await expect(clock.sleep(100, signal)).rejects.toMatchObject({ name: "AbortError" });
  });

  it.each([
    () => new FakeClock("invalid"),
    () => new FakeClock().advanceBy(-1),
    () => new FakeClock().sleep(Number.POSITIVE_INFINITY),
  ])("rejects invalid clock input %#", async (operation) => {
    await expect(async () => operation()).rejects.toThrow(RangeError);
  });
});

describe("SequenceIdGenerator", () => {
  it("generates deterministic prefixed IDs", () => {
    const generator = new SequenceIdGenerator("run", 7);

    expect(generator.generate()).toBe("run-7");
    expect(generator.generate()).toBe("run-8");
  });

  it.each([
    () => new SequenceIdGenerator(" "),
    () => new SequenceIdGenerator("run", -1),
    () => new SequenceIdGenerator("run", 1.5),
  ])("rejects invalid sequence configuration %#", (operation) => {
    expect(operation).toThrow(RangeError);
  });

  it("rejects generation after exhausting safe integers", () => {
    const generator = new SequenceIdGenerator("run", Number.MAX_SAFE_INTEGER);

    expect(generator.generate()).toBe(`run-${Number.MAX_SAFE_INTEGER}`);
    expect(() => generator.generate()).toThrow(RangeError);
  });
});
