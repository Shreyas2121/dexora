import type { Clock, IdGenerator } from "../core/types/environment.js";

function assertDuration(milliseconds: number): void {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) {
    throw new RangeError("Duration must be a finite, non-negative number.");
  }
}

export class FakeClock implements Clock {
  readonly #sleepDurations: number[] = [];
  #timestamp: number;

  constructor(start: Date | number | string = 0) {
    this.#timestamp = new Date(start).getTime();

    if (!Number.isFinite(this.#timestamp)) {
      throw new RangeError("Fake clock start must be a valid date or timestamp.");
    }
  }

  get sleepDurations(): readonly number[] {
    return Object.freeze([...this.#sleepDurations]);
  }

  advanceBy(milliseconds: number): void {
    assertDuration(milliseconds);
    this.#timestamp += milliseconds;
  }

  now(): Date {
    return new Date(this.#timestamp);
  }

  async sleep(milliseconds: number, signal?: AbortSignal): Promise<void> {
    assertDuration(milliseconds);

    if (signal?.aborted === true) {
      throw signal.reason ?? new DOMException("The operation was aborted.", "AbortError");
    }

    this.#sleepDurations.push(milliseconds);
    this.#timestamp += milliseconds;
  }
}

export class SequenceIdGenerator implements IdGenerator {
  #next: number;

  constructor(
    readonly prefix = "id",
    start = 1,
  ) {
    if (prefix.trim().length === 0) {
      throw new RangeError("ID prefix must be a non-empty string.");
    }

    if (!Number.isSafeInteger(start) || start < 0) {
      throw new RangeError("ID sequence start must be a non-negative safe integer.");
    }

    this.#next = start;
  }

  generate(): string {
    if (!Number.isSafeInteger(this.#next)) {
      throw new RangeError("ID sequence exceeded the safe integer range.");
    }

    const id = `${this.prefix}-${this.#next}`;
    this.#next += 1;
    return id;
  }
}
