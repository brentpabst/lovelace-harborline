import { configureRoute } from "./ui/assets.mjs";
configureRoute(new URL(import.meta.url).searchParams.get("dashboard"));
// One Lovelace module resource. Import physical modules from this versioned release directory.
function loadGlobalStyle(file, id) {
  const existing = document.getElementById(id);
  if (existing) return Promise.resolve();
  return new Promise(resolve => {
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = new URL(file, import.meta.url).href;
    const done = () => {
      clearTimeout(timer);
      link.removeEventListener("load", done);
      link.removeEventListener("error", done);
      resolve();
    };
    const timer = setTimeout(done, 650);
    link.addEventListener("load", done, { once: true });
    link.addEventListener("error", done, { once: true });
    document.head.append(link);
  });
}

await Promise.all([
  loadGlobalStyle("./styles/theme.css", "harborline-release-theme"),
  loadGlobalStyle("./styles/drawers.css", "harborline-release-drawers"),
]);
await Promise.all([
  import("./features/home.mjs"),
  import("./features/home-clock.mjs"),
  import("./features/security-cameras.mjs"),
  import("./features/security-page.mjs"),
  import("./features/activity.mjs"),
  import("./features/appliances.mjs"),
]);
await Promise.all([
  import("./features/weather-alerts.mjs"),
  import("./features/hockey.mjs"),
  import("./features/climate.mjs"),
  import("./features/security-entry.mjs"),
]);
await import("./variants.mjs");
