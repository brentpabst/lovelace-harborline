import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

test("TV wiki illustrations differ by example and show bound player state", () => {
  const manifest = JSON.parse(
    readFileSync(join("docs/wiki/illustration-manifest.json"), "utf8"),
  ) as {
    captures: {
      file: string;
      tag: string;
      example: string;
      palette: string;
      hash: string;
      height: number;
    }[];
  };
  const tv = manifest.captures.filter((row) => row.tag === "harborline-tv");
  assert.equal(tv.length, 4);
  const television = tv.find(
    (row) => row.example === "Television" && row.palette === "light",
  );
  const minimal = tv.find(
    (row) => row.example === "Minimal" && row.palette === "light",
  );
  assert(television && minimal);
  assert.notEqual(
    television.hash,
    minimal.hash,
    "Television and Minimal must not share the same capture hash",
  );
  assert(
    television.height > minimal.height,
    "Television example should be taller than minimal power-only layout",
  );
});
