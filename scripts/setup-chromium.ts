import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { chromium } from "playwright";

const cli = resolve("node_modules/playwright/cli.js");

function install(args: string[]) {
  execFileSync(process.execPath, [cli, ...args], {
    stdio: "inherit",
    timeout: 180_000,
  });
}

async function checkLaunch() {
  const browser = await chromium.launch({ timeout: 15_000 });
  await browser.close();
}

install(["install", "chromium"]);
try {
  await checkLaunch();
} catch (error) {
  if (process.platform !== "linux") throw error;
  console.warn(
    "Chromium could not launch; installing Linux system dependencies.",
  );
  install(["install-deps", "chromium"]);
  await checkLaunch();
}
