/**
 * Throws an Error when a condition is false.
 * @param {unknown} condition Condition to check.
 * @param {string} message Error message.
 * @returns {void}
 */
export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

/**
 * Asserts that a value is a finite number.
 * @param {number} value Value to check.
 * @param {string} [name='value'] Value name for error messages.
 * @returns {void}
 */
export function assertFinite(value, name = 'value') {
  assert(Number.isFinite(value), `${name} must be finite (expected a finite number; received ${value})`);
}

/**
 * Asserts that a finite number is within an inclusive range.
 * @param {number} value Value to check.
 * @param {number} lower Inclusive lower bound.
 * @param {number} upper Inclusive upper bound.
 * @param {string} [name='value'] Value name for error messages.
 * @returns {void}
 */
export function assertRange(value, lower, upper, name = 'value') {
  assert(
    Number.isFinite(value) && Number.isFinite(lower) && Number.isFinite(upper)
      && lower <= upper && value >= lower && value <= upper,
    `${name} must be in [${lower}, ${upper}] (received ${value})`,
  );
}