// A clock for tests: the time moves only when a test says so.
export class FakeClock {
  #seconds: number;

  /** @param seconds The time it starts at. */
  constructor(seconds = 0) {
    this.#seconds = seconds;
  }

  /** The time now, in seconds. */
  now = (): number => this.#seconds;

  advance(seconds: number): void {
    this.#seconds += seconds;
  }
}
