/**
 * asyncUtils.js - Shared asynchronous helper utilities.
 */

/**
 * Races a promise against a timeout and clears the timer on settlement.
 * @param {Promise<any>} promise
 * @param {number} timeoutMs
 * @param {string} errorMessage
 * @returns {Promise<any>}
 */
export function withTimeout(promise, timeoutMs, errorMessage) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(errorMessage));
    }, timeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}
