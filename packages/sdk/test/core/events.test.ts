import { expect, expectTypeOf, it } from "vitest";

import type { RunEvent, RunEventOf, RunEventType } from "../../src/core/index.js";

it("narrows event payloads by their discriminant", () => {
  const event: RunEventOf<"run_completed", { answer: string }> = {
    agentName: "support",
    payload: {
      output: { answer: "shipped" },
      stopReason: "completed",
      usage: {
        inputTokens: 2,
        outputTokens: 1,
        totalTokens: 3,
      },
    },
    runId: "run-1",
    sequence: 4,
    timestamp: "2026-08-01T00:00:00.000Z",
    type: "run_completed",
  };

  const asUnion: RunEvent<{ answer: string }> = event;
  if (asUnion.type === "run_completed") {
    expectTypeOf(asUnion.payload.output).toEqualTypeOf<{ answer: string }>();
    expect(asUnion.payload.output.answer).toBe("shipped");
  }

  expectTypeOf(event.type).toEqualTypeOf<"run_completed">();
  expectTypeOf<RunEventType>().toMatchTypeOf<string>();
});
