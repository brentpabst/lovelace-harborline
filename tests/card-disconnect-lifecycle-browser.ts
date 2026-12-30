import assert from "node:assert/strict";
import type { Browser } from "playwright";

type LifecycleProbe = {
  cardResults: Array<{
    tag: string;
    expectsResponsiveObserver: boolean;
    afterRemove: {
      baseDisconnectCalls: number;
      drawerCancelCalls: number;
      dialogOpen: boolean;
      dialogOpenBefore: boolean;
      observersActive: boolean;
    };
    activeObserversBefore: number;
    reattachedObservers: number;
    maxObservers: number;
    controlWorked: boolean;
  }>;
  climatePending: { pendingFired: boolean; pendingSize: number };
  securityListener: {
    updatesFromListenerWhileConnected: number;
    updatesAfterDetach: number;
  };
  miniTimerCancelled: { hadTimer: boolean; firedAfterDetach: boolean };
  historyIntervalCancelled: { hadTimer: boolean; timerCleared: boolean };
  observerQuiet: { increased: boolean; hadActiveObserver: boolean };
};

/** Detach/reattach lifecycle contract for cards that override disconnectedCallback. */
export async function checkCardDisconnectLifecycle(
  browser: Browser,
  origin: URL,
) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 900 },
    colorScheme: "light",
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin.origin
      ? route.continue()
      : route.abort(),
  );
  const moduleBase = new URL("/hacsfiles/lovelace-harborline/", origin).href;
  try {
    await page.goto(origin.href);
    const results = await page.evaluate(
      async ({ moduleBase }) => {
        async function resolveBundledModuleUrl(relativePath: string) {
          const script = document.querySelector(
            'script[type="module"][src*="harborline.js"]',
          );
          if (!(script instanceof HTMLScriptElement) || !script.src) {
            throw new Error("Harborline entry script is not loaded");
          }
          const entryUrl = script.src;
          const entrySource = await fetch(entryUrl).then((response) =>
            response.text(),
          );
          const versioned =
            /^export \* from "(?<spec>\.\/runtime-[a-f0-9]{24}\/harborline\.mjs)";\s*$/m.exec(
              entrySource,
            )?.groups?.spec;
          if (versioned) {
            const runtime = versioned.replace(/harborline\.mjs$/, "");
            return new URL(runtime + relativePath, new URL("./", entryUrl))
              .href;
          }
          const fromNetwork = (
            performance.getEntriesByType(
              "resource",
            ) as PerformanceResourceTiming[]
          )
            .map((entry) => entry.name)
            .find((url) => {
              try {
                const pathname = new URL(url).pathname;
                return (
                  pathname.includes("/runtime-") &&
                  pathname.endsWith("/" + relativePath)
                );
              } catch {
                return false;
              }
            });
          if (fromNetwork) return fromNetwork;
          return new URL(relativePath, moduleBase).href;
        }

        await customElements.whenDefined("harborline-climate");
        const drawersUrl = await resolveBundledModuleUrl("ui/drawers.mjs");
        const drawers = await import(/* @vite-ignore */ drawersUrl);
        let drawerCancelCalls = 0;
        const originalCancel = drawers.DrawerController.prototype.cancel;
        drawers.DrawerController.prototype.cancel = function () {
          drawerCancelCalls++;
          return originalCancel.call(this);
        };
        const harborlineProto = Object.getPrototypeOf(
          customElements.get("harborline-climate")!.prototype,
        );
        let baseDisconnectCalls = 0;
        const originalBaseDisconnect = harborlineProto.disconnectedCallback;
        harborlineProto.disconnectedCallback = function (this: HTMLElement) {
          baseDisconnectCalls++;
          return originalBaseDisconnect.call(this);
        };

        type Observed = {
          disconnected: boolean;
          target: Element | null;
          notifications: number;
        };
        const observers = new WeakMap<ResizeObserver, Observed>();
        const observerRegistry = new Set<ResizeObserver>();
        const OriginalResizeObserver = ResizeObserver;
        class TrackingResizeObserver extends OriginalResizeObserver {
          #state: Observed;
          constructor(callback: ResizeObserverCallback) {
            super((entries, observer) => {
              const state = observers.get(observer);
              if (state) state.notifications++;
              callback(entries, observer);
            });
            this.#state = {
              disconnected: false,
              target: null,
              notifications: 0,
            };
            observers.set(this, this.#state);
            observerRegistry.add(this);
          }
          observe(target: Element, options?: ResizeObserverOptions) {
            const state = observers.get(this);
            if (state) state.target = target;
            return super.observe(target, options);
          }
          disconnect() {
            const state = observers.get(this);
            if (state) state.disconnected = true;
            return super.disconnect();
          }
        }
        window.ResizeObserver = TrackingResizeObserver;

        const zone = "climate.harborline_example_one";
        const speed = "sensor.harborline_example_wind_speed";
        const bearing = "sensor.harborline_example_wind_bearing";
        const forecast = "weather.harborline_example_forecast";
        const hass = {
          states: {
            [zone]: {
              state: "heat",
              attributes: {
                current_temperature: 68,
                temperature: 70,
                min_temp: 60,
                max_temp: 80,
                supported_features: 1,
                hvac_modes: ["off", "heat"],
              },
            },
            [speed]: {
              state: "8",
              attributes: { unit_of_measurement: "mph" },
            },
            [bearing]: { state: "270" },
            [forecast]: {
              state: "sunny",
              attributes: { temperature: 72, temperature_unit: "°F" },
            },
            "lock.harborline_example_first": {
              state: "locked",
              attributes: { friendly_name: "Fixture lock" },
            },
            "binary_sensor.harborline_example_contact": {
              state: "off",
              attributes: { device_class: "door" },
            },
          },
          themes: { darkMode: false },
          config: { unit_system: { temperature: "°F" }, time_zone: "UTC" },
          locale: { language: "en" },
          callService: () => new Promise<never>(() => {}),
          callWS: async () => ({}),
          callApi: async () => ({}),
        };

        function activeObserversFor(card: Element) {
          return [...observerRegistry]
            .map((observer) => observers.get(observer))
            .filter((state): state is Observed =>
              Boolean(state && state.target === card && !state.disconnected),
            );
        }

        type LifecycleCard = HTMLElement &
          Record<string, unknown> & { setConfig(config: object): void };

        async function waitForObservers(card: Element, expected: number) {
          for (let attempt = 0; attempt < 12; attempt++) {
            if (activeObserversFor(card).length === expected) return;
            await new Promise((resolve) =>
              requestAnimationFrame(() => resolve(undefined)),
            );
          }
        }

        async function assertControlWorks(card: LifecycleCard, tag: string) {
          const root = card.shadowRoot;
          if (!root) return false;
          for (let attempt = 0; attempt < 12; attempt++) {
            if (
              root.querySelector(
                ".desk-climate-zone, .entry-points-card, .wx-history-controls, .wx-compass, .wx-current",
              )
            )
              break;
            await new Promise((resolve) =>
              requestAnimationFrame(() => resolve(undefined)),
            );
          }
          if (tag === "harborline-climate") {
            const pending = (
              card as unknown as { pending: Map<string, unknown> }
            ).pending;
            const select = root.querySelector<HTMLSelectElement>(
              "select[data-zone-mode]:not([disabled])",
            );
            if (select) {
              select.value = select.value === "heat" ? "off" : "heat";
              select.dispatchEvent(new Event("change", { bubbles: true }));
              await new Promise((resolve) => setTimeout(resolve, 0));
              return card.isConnected && pending.size > 0;
            }
            const step = root.querySelector<HTMLButtonElement>(
              "button.desk-climate-step:not([disabled])",
            );
            if (step) {
              step.click();
              await new Promise((resolve) => setTimeout(resolve, 0));
              return card.isConnected && pending.size > 0;
            }
            return false;
          }
          if (tag === "harborline-security-entry") {
            const entry = card as LifecycleCard & {
              filter: string;
              activate: (key: string) => void;
            };
            const before = entry.filter;
            entry.activate("entries:doors");
            await new Promise((resolve) => setTimeout(resolve, 0));
            return card.isConnected && entry.filter !== before;
          }
          if (tag === "harborline-weather-details") {
            const chart = root.querySelector(".wx-compass, .wx-mini, svg");
            return card.isConnected && Boolean(chart);
          }
          if (tag === "harborline-weather-history") {
            const control = root.querySelector<HTMLButtonElement>(
              ".wx-history-controls button",
            );
            if (control && !control.disabled) control.click();
            return (
              card.isConnected &&
              Boolean(root.querySelector(".wx-history-controls"))
            );
          }
          if (tag === "harborline-weather") {
            const link = root.querySelector(
              "a, button[data-action], .wx-current",
            );
            return card.isConnected && Boolean(link);
          }
          return false;
        }

        async function exercise(
          tag: string,
          configure: (card: LifecycleCard) => void,
          expectsResponsiveObserver: boolean,
        ) {
          const host = document.createElement("div");
          host.style.inlineSize = "320px";
          const mount = document.querySelector("main")!;
          mount.replaceChildren(host);
          baseDisconnectCalls = 0;
          drawerCancelCalls = 0;
          await customElements.whenDefined(tag);
          const card = document.createElement(tag) as LifecycleCard;
          card.style.display = "block";
          card.style.inlineSize = "320px";
          configure(card);
          (card as { hass?: unknown }).hass = hass;
          host.append(card);
          await waitForObservers(card, expectsResponsiveObserver ? 1 : 0);
          const dialog = (card as { dialog?: HTMLDialogElement }).dialog;
          if (!dialog?.showModal) throw Error(tag + " missing dialog");
          dialog.showModal();
          if (!dialog.open) throw Error(tag + " dialog did not open");
          const dialogOpenBefore = dialog.open;
          const activeObserversBefore = activeObserversFor(card).length;
          card.remove();
          const afterRemove = {
            baseDisconnectCalls,
            drawerCancelCalls,
            dialogOpen: dialog.open,
            dialogOpenBefore,
            observersActive: activeObserversFor(card).length > 0,
          };
          host.append(card);
          await waitForObservers(card, expectsResponsiveObserver ? 1 : 0);
          const reattachedObservers = activeObserversFor(card).length;
          const controlWorked = await assertControlWorks(card, tag);
          let maxObservers = reattachedObservers;
          for (let cycle = 0; cycle < 2; cycle++) {
            card.remove();
            await waitForObservers(card, 0);
            host.append(card);
            await waitForObservers(card, expectsResponsiveObserver ? 1 : 0);
            maxObservers = Math.max(
              maxObservers,
              activeObserversFor(card).length,
            );
          }
          card.remove();
          return {
            tag,
            expectsResponsiveObserver,
            afterRemove,
            activeObserversBefore,
            reattachedObservers,
            maxObservers,
            controlWorked,
          };
        }

        async function climateClearsPendingTimers() {
          const mount = document.querySelector("main")!;
          mount.replaceChildren();
          const card = document.createElement(
            "harborline-climate",
          ) as HTMLElement & {
            pending: Map<
              string,
              {
                timer?: ReturnType<typeof setTimeout>;
                kind: string;
                value: unknown;
              }
            >;
            setConfig: (config: object) => void;
            hass: unknown;
          };
          card.setConfig({
            zones: [{ entity: zone, label: "Fixture zone" }],
          });
          card.hass = hass;
          mount.append(card);
          let pendingFired = false;
          card.pending.set("climate.harborline_example_one", {
            kind: "temperature",
            value: 72,
            timer: setTimeout(() => {
              pendingFired = true;
            }, 80),
          });
          card.remove();
          await new Promise((resolve) => setTimeout(resolve, 120));
          return { pendingFired, pendingSize: card.pending.size };
        }

        async function securityEntryReleasesMediaListener() {
          const changeListeners = new Set<() => void>();
          const fakeMedia = {
            matches: false,
            media: "(max-width: 700px)",
            addEventListener: (_type: string, listener: () => void) => {
              changeListeners.add(listener);
            },
            removeEventListener: (_type: string, listener: () => void) => {
              changeListeners.delete(listener);
            },
          };
          const originalMatchMedia = window.matchMedia;
          window.matchMedia = () => fakeMedia as MediaQueryList;
          const mount = document.querySelector("main")!;
          mount.replaceChildren();
          const card = document.createElement(
            "harborline-security-entry",
          ) as HTMLElement & {
            setConfig: (config: object) => void;
            hass: unknown;
            update: () => void;
          };
          card.setConfig({
            groups: {
              locks: ["lock.harborline_example_first"],
              doors: ["binary_sensor.harborline_example_contact"],
            },
          });
          card.hass = hass;
          let updates = 0;
          const originalUpdate = card.update.bind(card);
          card.update = () => {
            updates++;
            originalUpdate();
          };
          mount.append(card);
          const beforeListener = updates;
          changeListeners.forEach((listener) => listener());
          const updatesFromListenerWhileConnected = updates - beforeListener;
          card.remove();
          const atDetach = updates;
          changeListeners.forEach((listener) => listener());
          window.matchMedia = originalMatchMedia;
          return {
            updatesFromListenerWhileConnected,
            updatesAfterDetach: updates - atDetach,
          };
        }

        async function miniTimerCancelledAfterDetach() {
          const mount = document.querySelector("main")!;
          mount.replaceChildren();
          const card = document.createElement(
            "harborline-weather-details",
          ) as HTMLElement & {
            setConfig: (config: object) => void;
            hass: unknown;
            miniTimer: ReturnType<typeof setTimeout> | null;
          };
          card.setConfig({
            presentation: "wind",
            responsive: true,
            entities: { wind_speed: speed, wind_direction: bearing },
          });
          card.hass = hass;
          mount.append(card);
          let firedAfterDetach = false;
          card.miniTimer = setTimeout(() => {
            firedAfterDetach = true;
          }, 100);
          const hadTimer = card.miniTimer !== null;
          card.remove();
          await new Promise((resolve) => setTimeout(resolve, 140));
          return {
            hadTimer,
            firedAfterDetach,
          };
        }

        async function historyIntervalCancelledAfterDetach() {
          const mount = document.querySelector("main")!;
          mount.replaceChildren();
          const card = document.createElement(
            "harborline-weather-history",
          ) as HTMLElement & {
            setConfig: (config: object) => void;
            hass: unknown;
            refreshTimer: ReturnType<typeof setInterval> | null;
          };
          card.setConfig({
            responsive: true,
            entities: { wind_speed: speed, wind_direction: bearing },
          });
          card.hass = hass;
          mount.append(card);
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(undefined)),
          );
          const hadTimer = card.refreshTimer !== null;
          card.remove();
          return { hadTimer, timerCleared: card.refreshTimer === null };
        }

        async function observersQuietAfterDetach(
          configure: (card: LifecycleCard) => void,
        ) {
          const host = document.createElement("div");
          host.style.inlineSize = "360px";
          document.querySelector("main")!.replaceChildren(host);
          const card = document.createElement(
            "harborline-weather",
          ) as LifecycleCard;
          card.style.display = "block";
          card.style.inlineSize = "320px";
          configure(card);
          (card as { hass?: unknown }).hass = hass;
          host.append(card);
          await waitForObservers(card, 1);
          const hadActiveObserver = activeObserversFor(card).length === 1;
          const before = activeObserversFor(card)[0]?.notifications ?? 0;
          host.style.inlineSize = "280px";
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(undefined)),
          );
          const mid = activeObserversFor(card)[0]?.notifications ?? 0;
          card.remove();
          host.style.inlineSize = "240px";
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(undefined)),
          );
          const after = activeObserversFor(card)[0]?.notifications ?? mid;
          return {
            hadActiveObserver,
            increased: after > mid && mid > before,
          };
        }

        const climatePending = await climateClearsPendingTimers();
        const securityListener = await securityEntryReleasesMediaListener();
        const miniTimerCancelled = await miniTimerCancelledAfterDetach();
        const historyIntervalCancelled =
          await historyIntervalCancelledAfterDetach();
        const observerQuiet = await observersQuietAfterDetach((card) => {
          card.setConfig({
            responsive: true,
            entity: forecast,
            entities: { wind_speed: speed, wind_direction: bearing },
          });
        });
        const cardResults = [
          await exercise(
            "harborline-climate",
            (card) => {
              card.setConfig({
                zones: [{ entity: zone, label: "Fixture zone" }],
              });
            },
            false,
          ),
          await exercise(
            "harborline-security-entry",
            (card) => {
              card.setConfig({
                groups: {
                  locks: ["lock.harborline_example_first"],
                  doors: ["binary_sensor.harborline_example_contact"],
                },
              });
            },
            false,
          ),
          await exercise(
            "harborline-weather-details",
            (card) => {
              card.setConfig({
                presentation: "wind",
                responsive: true,
                entities: { wind_speed: speed, wind_direction: bearing },
              });
            },
            true,
          ),
          await exercise(
            "harborline-weather-history",
            (card) => {
              card.setConfig({
                responsive: true,
                entities: { wind_speed: speed, wind_direction: bearing },
              });
            },
            true,
          ),
          await exercise(
            "harborline-weather",
            (card) => {
              card.setConfig({
                responsive: true,
                entity: forecast,
                entities: { wind_speed: speed, wind_direction: bearing },
              });
            },
            true,
          ),
        ];
        return {
          cardResults,
          climatePending,
          securityListener,
          miniTimerCancelled,
          historyIntervalCancelled,
          observerQuiet,
        } satisfies LifecycleProbe;
      },
      { moduleBase },
    );

    assert.equal(
      results.climatePending.pendingFired,
      false,
      "climate disconnect must clear pending thermostat timers",
    );
    assert.equal(
      results.climatePending.pendingSize,
      0,
      "climate disconnect must empty pending map",
    );
    assert.ok(
      results.securityListener.updatesFromListenerWhileConnected > 0,
      "security entry must receive at least one viewport listener event while connected",
    );
    assert.equal(
      results.securityListener.updatesAfterDetach,
      0,
      "security entry detach must stop viewport resize listener callbacks",
    );
    assert.ok(
      results.miniTimerCancelled.hadTimer,
      "weather details fixture must schedule a mini timer before detach",
    );
    assert.equal(
      results.miniTimerCancelled.firedAfterDetach,
      false,
      "weather details disconnect must cancel the mini timer",
    );
    assert.ok(
      results.historyIntervalCancelled.hadTimer,
      "weather history must arm its refresh interval while connected",
    );
    assert.equal(
      results.historyIntervalCancelled.timerCleared,
      true,
      "weather history disconnect must clear the refresh interval",
    );
    assert.ok(
      results.observerQuiet.hadActiveObserver,
      "responsive weather control must attach a width observer before detach",
    );
    assert.equal(
      results.observerQuiet.increased,
      false,
      "detached responsive cards must not keep receiving ResizeObserver notifications",
    );

    for (const result of results.cardResults) {
      const expectedObservers = result.expectsResponsiveObserver ? 1 : 0;
      assert.equal(
        result.afterRemove.baseDisconnectCalls,
        1,
        `${result.tag}: HarborlineCard disconnectedCallback must run once on detach`,
      );
      assert.equal(
        result.afterRemove.drawerCancelCalls,
        1,
        `${result.tag}: drawer controller cancel must run on detach`,
      );
      assert.equal(
        result.afterRemove.dialogOpenBefore,
        true,
        `${result.tag}: dialog must be open before detach`,
      );
      assert.equal(
        result.afterRemove.dialogOpen,
        false,
        `${result.tag}: shared dialog must close on detach`,
      );
      assert.equal(
        result.activeObserversBefore,
        expectedObservers,
        `${result.tag}: expected ${expectedObservers} active width observer(s) before detach`,
      );
      assert.equal(
        result.afterRemove.observersActive,
        false,
        `${result.tag}: responsive width observer must disconnect on detach`,
      );
      assert.equal(
        result.reattachedObservers,
        expectedObservers,
        `${result.tag}: reattach must restore exactly ${expectedObservers} width observer(s)`,
      );
      assert.equal(
        result.maxObservers,
        expectedObservers,
        `${result.tag}: repeated detach/reattach cycles must not accumulate observers`,
      );
      assert.equal(
        result.controlWorked,
        true,
        `${result.tag}: primary control must remain usable after reattach`,
      );
    }

    assert.deepEqual(
      errors,
      [],
      "Disconnect lifecycle fixture had no page errors",
    );
    console.log(
      "PASS card disconnect lifecycle (climate, security entry, weather details/history, weather control)",
    );
  } finally {
    await page.close();
  }
}
