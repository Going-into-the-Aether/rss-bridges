import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const INDEX = "src/data/tidings-author-overrides.json";

describe("Tidings author sync", () => {
  let root: string;

  // Run in a copy, because the command rewrites the committed index.
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "rss-bridges-sync-"));
    for (const path of ["scripts", "src", "package.json", ".prettierrc.json"]) {
      cpSync(path, join(root, path), { recursive: true });
    }
    symlinkSync(resolve("node_modules"), join(root, "node_modules"), "dir");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function sync(magazineStatus: number) {
    const stub = join(root, "stub.mjs");
    writeFileSync(
      stub,
      `globalThis.fetch = async (url) => String(url).includes("/magazine?")
        ? new Response("[]", { status: ${magazineStatus} })
        : new Response("[]");`,
    );
    return spawnSync("npm", ["run", "sync:tidings-authors"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, NODE_OPTIONS: `--import=${stub}` },
    });
  }

  it("leaves the committed index unchanged when no byline is new", () => {
    const result = sync(200);
    expect(result.status, result.stderr).toBe(0);
    expect(readFileSync(join(root, INDEX), "utf8")).toBe(readFileSync(INDEX, "utf8"));
  }, 30_000);

  it("stops when a source fails", () => {
    const result = sync(500);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("Tidings source magazine failed: HTTP 500");
    expect(result.stdout).not.toContain("Wrote");
  }, 30_000);
});
