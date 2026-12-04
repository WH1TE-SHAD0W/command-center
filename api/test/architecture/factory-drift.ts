// FAC-014: finds text in the factory files that describes another product, or points at a file or
// section that does not exist here. A plain module, not a test file, so the test can also run it on
// samples of every kind of drift.

export interface Finding {
  file: string;
  text: string;
  why: string;
}

/** Text that only made sense in the project the factory was copied from. */
const STALE: Array<[RegExp, string]> = [
  [/d[žz]ingel/i, "names the džingel project"],
  [
    /node:sqlite|\bnodeDb\b|node-db\.ts|d1-db\.ts|\bDb\b/,
    "describes the node:sqlite runtime or its Db adapters; the API runs on workerd and D1 with Drizzle",
  ],
  [/\bno ORM\b/i, "says there is no ORM; the API uses Drizzle (ADR 0010)"],
  [/\b(?:N?FR|SEC)-\d{1,3}\b/, "cites a requirement ID of another product; specs use IDs such as KIT-005"],
  [/\bminors\b|child-safety/, "describes protections for minors; this app has one adult owner"],
  [/Test Crew|synthetic quote|cross-group/i, "uses the quotes and groups of another product"],
  [/`proposal\.md`/, "cites proposal.md; the intent is context.md"],
  [/CLAUDE\.md`?\s*§\s*\d/, "cites a numbered CLAUDE.md section; it has none"],
];

/** A cited path is only checked under these folders, where a missing file is always a mistake. */
const CITED = /`((?:context|docs)\/[^`\s]+)`/g;

function exists(path: string, tree: string[]): boolean {
  const clean = path.replace(/\/+$/, "");
  return tree.some((p) => p === clean || p.startsWith(`${clean}/`));
}

export function findDrift(files: Record<string, string>, tree: string[]): Finding[] {
  const found: Finding[] = [];
  for (const [file, text] of Object.entries(files)) {
    for (const [pattern, why] of STALE) {
      const match = pattern.exec(text);
      if (match) found.push({ file, text: match[0], why });
    }
    for (const [, path] of text.matchAll(CITED)) {
      // A placeholder or a glob names a family of files, not one file.
      if (/[<>*{}]/.test(path)) continue;
      if (!exists(path, tree)) found.push({ file, text: path, why: "cites a path that does not exist" });
    }
  }
  return found;
}

export function describeFindings(findings: Finding[]): string[] {
  return findings.map((f) => `${f.file}: "${f.text}" ${f.why}`);
}
