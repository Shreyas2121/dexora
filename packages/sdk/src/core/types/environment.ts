import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

export interface Clock {
  now(): Date;
  sleep(milliseconds: number, signal?: AbortSignal): Promise<void>;
}

export interface IdGenerator {
  generate(): string;
}

function assertValidSleepDuration(milliseconds: number): void {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new RangeError("Sleep duration must be a finite, non-negative number.");
  }
}

export const systemClock: Clock = Object.freeze({
  now(): Date {
    return new Date();
  },

  async sleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
    assertValidSleepDuration(milliseconds);

    if (signal === undefined) {
      await delay(milliseconds);
      return;
    }

    await delay(milliseconds, undefined, { signal });
  },
});

export const uuidGenerator: IdGenerator = Object.freeze({
  generate(): string {
    return randomUUID();
  },
});
