/**
 * Returns a monotonic timestamp in milliseconds.
 * @returns {number} Milliseconds from the performance time origin.
 */
export function now() {
  return performance.now();
}

/** A fixed-capacity moving average with storage allocated at construction. */
export class RingAverage {
  #samples;
  #nextIndex = 0;
  #sampleCount = 0;
  #sum = 0;

  /**
   * Creates a moving average with a fixed sample capacity.
   * @param {number} capacity Positive integer number of samples to retain.
   */
  constructor(capacity) {
    if (!Number.isInteger(capacity) || capacity <= 0) {
      throw new RangeError('capacity must be a positive integer');
    }
    this.#samples = new Float64Array(capacity);
  }

  /**
   * Adds a sample without allocating and updates the moving average.
   * @param {number} sample Finite sample value.
   * @returns {void}
   */
  add(sample) {
    if (!Number.isFinite(sample)) throw new RangeError('sample must be finite');

    if (this.#sampleCount < this.#samples.length) {
      this.#samples[this.#nextIndex] = sample;
      this.#sum += sample;
      this.#sampleCount += 1;
    } else {
      this.#sum += sample - this.#samples[this.#nextIndex];
      this.#samples[this.#nextIndex] = sample;
    }

    this.#nextIndex = (this.#nextIndex + 1) % this.#samples.length;
  }

  /** @returns {number} Average of available samples, or zero when empty. */
  get average() {
    return this.#sampleCount === 0 ? 0 : this.#sum / this.#sampleCount;
  }

  /** @returns {number} Number of samples currently represented. */
  get count() {
    return this.#sampleCount;
  }
}