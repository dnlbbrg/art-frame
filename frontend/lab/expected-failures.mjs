/**
 * A lab state that is about a missing file (a picture that cannot be opened, a wall photo that is gone) fails that
 * request on purpose: it names the address in `expectFailed` (a list of substrings). Every other failed request and
 * console error still counts.
 */
export function withoutExpected(failedRequests, consoleErrors, expected = []) {
  const gone = failedRequests.filter((f) => expected.some((e) => f.includes(e)));
  // the browser logs each failed resource once in the console, without its address
  let left = gone.length;
  return {
    failedRequests: failedRequests.filter((f) => !gone.includes(f)),
    consoleErrors: consoleErrors.filter((e) => !(left > 0 && /^Failed to load resource/.test(e) && left--)),
  };
}
