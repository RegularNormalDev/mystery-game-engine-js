// A clock for tests: the time moves only when a test says so.
export class FakeClock {
  #seconds;

  /** @param {number} seconds The time it starts at. */
  constructor(seconds = 0) {
    this.#seconds = seconds;
  }

  /** @returns {number} The time now, in seconds. */
  now = () => this.#seconds;

  /** @param {number} seconds */
  advance(seconds) {
    this.#seconds += seconds;
  }
}
