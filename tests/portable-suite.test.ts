import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import {
  portableWebKitCases,
  resolvePortableEngineSuite,
  runPortableWebKitCases,
} from "./portable-suite.ts";

test("unqualified local and release invocation preserves Chromium and legacy optional WebKit", () => {
  assert.deepEqual(resolvePortableEngineSuite(), {
    chromium: true,
    webkit: false,
  });
  assert.deepEqual(resolvePortableEngineSuite(undefined, "1"), {
    chromium: true,
    webkit: true,
  });
  assert.deepEqual(resolvePortableEngineSuite(undefined, "0"), {
    chromium: true,
    webkit: false,
  });
});

test("explicit CI engine suites partition coverage and never silently select an unrecognized value", () => {
  assert.deepEqual(resolvePortableEngineSuite("chromium"), {
    chromium: true,
    webkit: false,
  });
  assert.deepEqual(resolvePortableEngineSuite("webkit"), {
    chromium: false,
    webkit: true,
  });
  assert.deepEqual(resolvePortableEngineSuite("all"), {
    chromium: true,
    webkit: true,
  });
  assert.throws(() => resolvePortableEngineSuite(""));
  assert.throws(() => resolvePortableEngineSuite("web-kit"));
  assert.throws(() => resolvePortableEngineSuite("chromium", "1"));
  assert.throws(() => resolvePortableEngineSuite("webkit", undefined, "wiki"));
  // Invalid selections must fail at the real CLI entry before starting browsers or servers.
  const result = spawnSync(
    process.execPath,
    ["tests/portable-cards.ts", "--engine-suite", "bogus"],
    { encoding: "utf8", timeout: 10_000 },
  );
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Invalid portable engine suite: bogus/);
});

test("all four exact WebKit checks run once and a missing or failing check cannot succeed", async () => {
  assert.deepEqual(
    [...portableWebKitCases],
    ["scoreboard", "climate", "rain", "vacuum"],
  );
  const ran: string[] = [];
  const checks = {
    scoreboard: async () => {
      ran.push("scoreboard");
    },
    climate: async () => {
      ran.push("climate");
    },
    rain: async () => {
      ran.push("rain");
    },
    vacuum: async () => {
      ran.push("vacuum");
    },
  };
  await runPortableWebKitCases(checks);
  assert.deepEqual(ran, ["scoreboard", "climate", "rain", "vacuum"]);
  await assert.rejects(
    runPortableWebKitCases({
      ...checks,
      climate: async () => {
        throw Error("fixture failure");
      },
    }),
    /fixture failure/,
  );
  const missing = { ...checks } as Partial<typeof checks>;
  delete missing.rain;
  await assert.rejects(runPortableWebKitCases(missing as typeof checks));
});
