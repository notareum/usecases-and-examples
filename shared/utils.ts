/**
 * Shared helper utilities for the Notareum examples.
 *
 * These helpers keep example code focused on the use case rather than
 * boilerplate formatting and error handling.
 */

/**
 * Print a big section header so users can follow the script output.
 */
export function section(title: string): void {
  const bar = "=".repeat(Math.max(24, title.length + 4));
  console.log("");
  console.log(bar);
  console.log(`  ${title}`);
  console.log(bar);
}

/**
 * Print a numbered step.
 */
export function step(n: number, message: string): void {
  console.log(`\n[${n}] ${message}`);
}

/**
 * Print a key/value pair with indentation.
 */
export function kv(key: string, value: unknown): void {
  console.log(`    ${key}: ${stringify(value)}`);
}

/**
 * Stringify a value for console output, handling bigint and objects safely.
 */
export function stringify(value: unknown): string {
  if (typeof value === "bigint") return value.toString();
  if (typeof value === "string") return value;
  if (value === null || value === undefined) return String(value);
  if (typeof value === "object") {
    return JSON.stringify(
      value,
      (_k, v) => (typeof v === "bigint" ? v.toString() : v),
      2
    );
  }
  return String(value);
}

/**
 * Wrap an on-chain call. If it throws or times out, print a helpful message
 * instead of crashing the whole script. Returns the result or undefined on
 * failure. A short timeout keeps the demo responsive when pointed at a dead
 * RPC endpoint (the default placeholder case).
 */
export async function tryOnChain<T>(
  label: string,
  fn: () => Promise<T>,
  timeoutMs = 4000
): Promise<T | undefined> {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error(`timeout after ${timeoutMs}ms`)), timeoutMs)
  );
  try {
    const result = await Promise.race([fn(), timeout]);
    console.log(`    on-chain [${label}] ok`);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`    on-chain [${label}] skipped (${truncate(msg, 120)})`);
    console.log(
      "    note: deploy the Notareum contracts and set RPC_URL to run this call for real."
    );
    return undefined;
  }
}

/**
 * Truncate a string to at most `max` characters with an ellipsis.
 */
export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

/**
 * Format NOTA amounts (18 decimals) for display.
 */
export function formatNota(amount: bigint): string {
  const whole = amount / 10n ** 18n;
  const frac = amount % 10n ** 18n;
  if (frac === 0n) return `${whole.toString()} NOTA`;
  return `${whole.toString()}.${frac.toString().padStart(18, "0").replace(/0+$/, "")} NOTA`;
}

/**
 * Force the process to exit after a successful run. Useful for examples that
 * issue on-chain calls: ethers keeps its provider's internal timers alive
 * even after `tryOnChain` times out, which would otherwise hang Node after
 * `main()` resolves.
 */
export function exitWhenDone(): void {
  // Give any pending stdout flush a tick, then force exit.
  setImmediate(() => process.exit(process.exitCode ?? 0));
}

/**
 * Seconds in common durations, useful for veNOTA lock windows.
 */
export const DURATIONS = {
  ONE_WEEK: 60n * 60n * 24n * 7n,
  ONE_MONTH: 60n * 60n * 24n * 30n,
  SIX_MONTHS: 60n * 60n * 24n * 182n,
  ONE_YEAR: 60n * 60n * 24n * 365n,
  TWO_YEARS: 60n * 60n * 24n * 365n * 2n,
  FOUR_YEARS: 60n * 60n * 24n * 365n * 4n,
};
