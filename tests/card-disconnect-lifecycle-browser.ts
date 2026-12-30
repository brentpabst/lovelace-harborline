import assert from "node:assert/strict";
import type { Browser } from "playwright";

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
  try {
    await page.goto(origin.href);
    const results = await page.evaluate(async () => {
      await customElements.whenDefined("harborline-climate");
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
          this.#state = { disconnected: false, target: null, notifications: 0 };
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
        callService: () => Promise.reject(new Error("no live commands")),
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

      async function exercise(
        tag: string,
        configure: (card: LifecycleCard) => void,
        options?: { responsive?: boolean },
      ) {
        const host = document.createElement("div");
        const mount = document.querySelector("main")!;
        mount.replaceChildren(host);
        baseDisconnectCalls = 0;
        await customElements.whenDefined(tag);
        const card = document.createElement(tag) as LifecycleCard;
        card.style.display = "block";
        card.style.inlineSize = options?.responsive ? "320px" : "100%";
        configure(card);
        (card as { hass?: unknown }).hass = hass;
        host.append(card);
        await new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined)),
        );
        const dialog = (card as { dialog?: HTMLDialogElement }).dialog;
        if (dialog && typeof dialog.showModal === "function") {
          try {
            dialog.showModal();
          } catch {
            /* dialog may already be open in some engines */
          }
        }
        const dialogOpenBefore = Boolean(dialog?.open);
        const activeObservers = activeObserversFor(card).length;
        await new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined)),
        );
        card.remove();
        const afterRemove = {
          baseDisconnectCalls,
          dialogOpen: Boolean(dialog?.open),
          dialogOpenBefore,
          observersActive: activeObserversFor(card).length > 0,
        };
        host.append(card);
        await new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined)),
        );
        const reattachedObservers = activeObserversFor(card).length;
        let maxObservers = reattachedObservers;
        for (let cycle = 0; cycle < 2; cycle++) {
          card.remove();
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(undefined)),
          );
          host.append(card);
          await new Promise((resolve) =>
            requestAnimationFrame(() => resolve(undefined)),
          );
          maxObservers = Math.max(
            maxObservers,
            activeObserversFor(card).length,
          );
        }
        card.remove();
        return {
          tag,
          afterRemove,
          reattachedObservers,
          maxObservers,
          activeObserversBefore: activeObservers,
        };
      }

      async function climateClearsPendingTimers() {
        await customElements.whenDefined("harborline-climate");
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
        await customElements.whenDefined("harborline-security-entry");
        const mount = document.querySelector("main")!;
        mount.replaceChildren();
        const card = document.createElement(
          "harborline-security-entry",
        ) as HTMLElement & {
          resizeEntry: () => void;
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
        const original = card.update.bind(card);
        card.update = () => {
          updates++;
          original();
        };
        mount.append(card);
        const media = (card as { mobileQuery?: MediaQueryList | null })
          .mobileQuery;
        media?.dispatchEvent(new Event("change"));
        const afterConnect = updates;
        card.remove();
        media?.dispatchEvent(new Event("change"));
        return { afterConnect, updatesAfterDetach: updates };
      }

      async function observersQuietAfterDetach(
        tag: string,
        configure: (card: LifecycleCard) => void,
      ) {
        const host = document.createElement("div");
        document.querySelector("main")!.replaceChildren(host);
        await customElements.whenDefined(tag);
        const card = document.createElement(tag) as LifecycleCard;
        card.style.display = "block";
        card.style.inlineSize = "320px";
        configure(card);
        (card as { hass?: unknown }).hass = hass;
        host.append(card);
        await new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined)),
        );
        const before = [...observerRegistry]
          .map((observer) => observers.get(observer))
          .filter((state): state is Observed =>
            Boolean(state && state.target === card && !state.disconnected),
          )
          .reduce((sum, state) => sum + state.notifications, 0);
        card.remove();
        host.style.inlineSize = "280px";
        await new Promise((resolve) =>
          requestAnimationFrame(() => resolve(undefined)),
        );
        const after = [...observerRegistry]
          .map((observer) => observers.get(observer))
          .filter((state): state is Observed =>
            Boolean(state && state.target === card),
          )
          .reduce((sum, state) => sum + state.notifications, 0);
        return { increased: after > before, before, after };
      }

      const climatePending = await climateClearsPendingTimers();
      const securityListener = await securityEntryReleasesMediaListener();
      const observerQuiet = await observersQuietAfterDetach(
        "harborline-weather",
        (card) => {
          card.setConfig({
            responsive: true,
            entity: forecast,
            entities: {
              wind_speed: speed,
              wind_direction: bearing,
            },
          });
        },
      );
      const cardResults = [
        await exercise("harborline-climate", (card) => {
          card.setConfig({
            zones: [{ entity: zone, label: "Fixture zone" }],
          });
        }),
        await exercise("harborline-security-entry", (card) => {
          card.setConfig({
            groups: {
              locks: ["lock.harborline_example_first"],
              doors: ["binary_sensor.harborline_example_contact"],
            },
          });
        }),
        await exercise(
          "harborline-weather-details",
          (card) => {
            card.setConfig({
              presentation: "wind",
              responsive: true,
              entities: {
                wind_speed: speed,
                wind_direction: bearing,
              },
            });
          },
          { responsive: true },
        ),
        await exercise(
          "harborline-weather-history",
          (card) => {
            card.setConfig({
              responsive: true,
              entities: {
                wind_speed: speed,
                wind_direction: bearing,
              },
            });
          },
          { responsive: true },
        ),
        await exercise(
          "harborline-weather",
          (card) => {
            card.setConfig({
              responsive: true,
              entity: forecast,
              entities: {
                wind_speed: speed,
                wind_direction: bearing,
              },
            });
          },
          { responsive: true },
        ),
      ];
      return { cardResults, climatePending, securityListener, observerQuiet };
    });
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
    assert.equal(
      results.securityListener.updatesAfterDetach,
      results.securityListener.afterConnect,
      "security entry detach must stop viewport resize listener callbacks",
    );
    assert.equal(
      results.observerQuiet.increased,
      false,
      "detached responsive cards must not keep receiving ResizeObserver notifications",
    );
    for (const result of results.cardResults) {
      assert.equal(
        result.afterRemove.baseDisconnectCalls,
        1,
        `${result.tag}: HarborlineCard disconnectedCallback must run once on detach`,
      );
      assert.equal(
        result.afterRemove.dialogOpen,
        false,
        `${result.tag}: shared dialog must close on detach`,
      );
      assert.equal(
        result.afterRemove.observersActive,
        false,
        `${result.tag}: responsive width observer must disconnect on detach`,
      );
      assert.ok(
        result.reattachedObservers <= 1,
        `${result.tag}: reattach must leave at most one active width observer`,
      );
      assert.ok(
        result.maxObservers <= 1,
        `${result.tag}: repeated detach/reattach cycles must not accumulate observers`,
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
