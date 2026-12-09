// SPDX-License-Identifier: MIT
//
// Contributed house entry, 2026-12-09 edition (72-hour window).
//
// This house ranks sponsors by money: the entry fees counted entrants
// paid into the bounties they launched, each fee reduced by any prize
// that same bounty awarded that entrant, floored at zero. The house
// does that arithmetic in its own database. My program's whole job is
// the declaration: BOUNTY.json names my bounties, and this file audits
// the declaration against the gate's shape rules, then places the
// committed bytes, unchanged, in the output folder.
//
// A bounty only starts counting here once three counted entrants have
// paid into it, so the declaration is worth exactly the fees behind
// the names it carries. Naming a bounty that is not public yet would
// refuse the whole entry, which is why this first submission names
// only the comp already listed; the second joins it the moment it
// lists, in a resubmission that replaces this one.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const limits = {
  declarationBytes: 16384,
  bountyCount: 100,
  nameChars: 2048,
} as const;

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const addressPattern =
  /^https?:\/\/(?:[a-z0-9-]+\.)*make\.fun\/(?:bounty|c)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?(?:[?#].*)?$/;
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function reject(reason: string): never {
  throw new Error(`contributed declaration rejected: ${reason}`);
}

function slugFor(name: string): string {
  const addressed = addressPattern.exec(name);
  if (addressed !== null) return addressed[1];
  if (slugPattern.test(name) || idPattern.test(name)) return name;
  reject(`"${name}" is not a bounty address, slug or id`);
}

function collectNames(fields: Record<string, unknown>): string[] {
  const list = fields.bounties;
  const single = fields.url;
  if (list !== undefined && single !== undefined) {
    reject('both "bounties" and "url" are present');
  }
  if (Array.isArray(list)) {
    if (list.length < 1 || list.length > limits.bountyCount) {
      reject(`bounties holds ${list.length} names; allowed range is 1..${limits.bountyCount}`);
    }
    return list.map((entry, at) => {
      if (typeof entry !== "string" || entry.length === 0) {
        reject(`bounties[${at}] is not a non-empty string`);
      }
      if (entry.length > limits.nameChars) {
        reject(`bounties[${at}] runs past ${limits.nameChars} characters`);
      }
      return entry;
    });
  }
  if (typeof single === "string" && single.length > 0) return [single];
  reject("no bounty is named");
}

function audit(bytes: Buffer): string[] {
  if (bytes.length > limits.declarationBytes) {
    reject(`BOUNTY.json is ${bytes.length} bytes; the cap is ${limits.declarationBytes}`);
  }
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    reject("BOUNTY.json does not parse as JSON");
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    reject("BOUNTY.json must hold one JSON object");
  }
  const slugs: string[] = [];
  for (const name of collectNames(value as Record<string, unknown>)) {
    const slug = slugFor(name);
    if (!slugs.includes(slug)) slugs.push(slug);
  }
  return slugs;
}

let declarationBytes: Buffer;
try {
  declarationBytes = readFileSync(join(botDir, "BOUNTY.json"));
} catch {
  reject(`no readable BOUNTY.json under ${botDir}`);
}
const slugs = audit(declarationBytes);

mkdirSync(outputDir, { recursive: true });
writeFileSync(join(outputDir, "BOUNTY.json"), declarationBytes);
console.log(`contributed declaration published: ${slugs.join(", ")}`);
