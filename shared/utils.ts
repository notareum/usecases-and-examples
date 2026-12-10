/**
 * Shared helper utilities for the Notareum examples.
 *
 * These helpers keep example code focused on the use case rather than
 * boilerplate formatting. Everything that touches a chain is in `chain.ts`.
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { NotaDraft, NotaFile, NotaStanding } from "@notareum/sdk";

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
 * Print an indented line of prose.
 */
export function say(message: string): void {
  console.log(`    ${message}`);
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
 * Truncate a string to at most `max` characters with an ellipsis.
 */
export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + "…";
}

/**
 * Shorten a hash or signature for display: the start and the end.
 */
export function short(hex: string, head = 10, tail = 8): string {
  if (hex.length <= head + tail + 1) return hex;
  return `${hex.slice(0, head)}…${hex.slice(-tail)}`;
}

/**
 * Format NOTA amounts (18 decimals) for display.
 */
export function formatNota(amount: bigint): string {
  const whole = amount / 10n ** 18n;
  const frac = amount % 10n ** 18n;
  if (frac === 0n) return `${whole.toLocaleString("en-US")} NOTA`;
  return `${whole.toLocaleString("en-US")}.${frac.toString().padStart(18, "0").replace(/0+$/, "")} NOTA`;
}

/**
 * Format a Unix time in seconds as an ISO timestamp.
 */
export function formatTime(seconds: number | bigint): string {
  return new Date(Number(seconds) * 1000).toISOString();
}

/**
 * A short random suffix. Aliases are first come, first served, so a script
 * that mints one needs a name no earlier run has taken.
 */
export function runTag(): string {
  return Math.random().toString(16).slice(2, 8).padEnd(6, "0");
}

/**
 * Print the parts of a draft a person would check before signing it.
 */
export function showDraft(draft: NotaDraft): void {
  const c = draft.content;
  kv("type", c.type);
  kv("chain", `${c.chain.name} (chainId ${c.chain.chainId}, ${c.chain.network})`);
  kv("identifier", c.resource.identifier);
  if (c.resource.name) kv("name", c.resource.name);
  if (c.resource.alias) kv("alias", c.resource.alias);
  kv("issuer", `${c.issuer.account}${c.issuer.name ? ` (says it is "${c.issuer.name}")` : ""}`);
  kv("issuedAt", formatTime(c.issuedAt));
  if (c.expiresAt !== 0) kv("expiresAt", formatTime(c.expiresAt));
  kv("metadata", draft.metadata === null ? "none" : `${draft.metadata.length} bytes of canonical JSON`);
}

/**
 * Print what a reader may say about a file: the display state and the reasons.
 */
export function showStanding(standing: NotaStanding): void {
  kv("state", standing.state);
  kv("shown to the user as", standing.label);
  kv(
    "control of the resource",
    standing.controlProof === "self" ? "self (the gate established it at mint)" : "claimed (by the issuer)"
  );
  if (standing.canonical !== null) kv("canonical file for the resource", standing.canonical);
  for (const note of standing.notes) say(`note: ${note}`);
}

/**
 * Print who a file says it is from and what it is about.
 */
export function showFile(file: NotaFile): void {
  kv("notaId", file.notaId);
  kv("resource", `${file.content.type} ${file.content.resource.identifier} on ${file.content.chain.name}`);
  kv("issuer account", file.content.issuer.account);
  kv("signature", file.signatureVerified ? "recovers to the issuer account" : "not checkable offline (ERC-1271)");
}

/**
 * The two sample files from the protocol specification, bundled in `samples/`.
 *
 * Their receipts are placeholders: no mint transaction produced them. That
 * makes them good for showing what an offline read can and cannot establish.
 */
export function sampleFile(name: "address-registered.nota" | "address-verified.nota"): Uint8Array {
  const path = fileURLToPath(new URL(`../samples/${name}`, import.meta.url));
  return new Uint8Array(readFileSync(path));
}

/**
 * Save a minted file under `out/` (gitignored) and return where it went. Only
 * a minted file gets the `.nota` extension; a draft is never written as one.
 */
export function saveNota(fileName: string, file: Uint8Array): string {
  const dir = fileURLToPath(new URL("../out/", import.meta.url));
  mkdirSync(dir, { recursive: true });
  writeFileSync(dir + fileName, file);
  return `out/${fileName}`;
}

/**
 * Force the process to exit once the script is done. ethers can keep sockets
 * and timers alive after the last call, which would otherwise hold Node open.
 */
export function exitWhenDone(): void {
  // Give any pending stdout flush a tick, then force exit.
  setImmediate(() => process.exit(process.exitCode ?? 0));
}

/**
 * Seconds in the durations the veNOTA example uses.
 */
export const DURATIONS = {
  ONE_DAY: 60n * 60n * 24n,
  /** The shortest veNOTA lock: 91 days. */
  MIN_LOCK: 60n * 60n * 24n * 91n,
  ONE_YEAR: 60n * 60n * 24n * 365n,
  /** The longest veNOTA lock: 1,461 days. */
  MAX_LOCK: 60n * 60n * 24n * 1461n,
};
