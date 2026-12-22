// One Lovelace module resource. Import physical modules from this versioned release directory.
function loadGlobalStyle(file: string, id: string): Promise<void> {
  const existing = document.getElementById(id);
  if (existing) return Promise.resolve();
  return new Promise<void>((resolve) => {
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
  import("./ui/page-heading.mjs"),
  import("./ui/embedded-card.mjs"),
]);
(await import("./features/weather-register.mjs")).registerWeatherFamily();
await Promise.all([
  import("./features/hockey.mjs"),
  import("./features/climate.mjs"),
  import("./features/security-entry.mjs"),
]);
await import("./variants.mjs");
