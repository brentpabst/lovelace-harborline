# Disposable Home Assistant E2E

The standard Playwright suite exercises the built module with simulated states.
This optional suite boots the real Home Assistant frontend and loads the
generated JavaScript plus the public sample dashboard. It does not install
from Marketplace; release ZIP packaging is checked separately.

Run with Node 22.18+, Docker Desktop or Docker Engine on the local machine,
and Playwright Chromium:

```sh
npm ci
npx playwright install chromium
npm run test:ha:disposable
```

The runner uses Home Assistant 2026.12.3, creates a one-use user and an
isolated loopback service, and seeds only fictional data. It blocks actuator
commands in the browser. Native dashboard navigation is checked across all
four views, with desktop and mobile screenshots in `.local/render-proof/`.
The container, test network, credentials and temporary configuration are
removed at the end. The optional GitHub Actions workflow uploads only PNGs.

For work on an already seeded local instance, use `npm run test:ha` with its
authenticated Playwright storage file in `.local/`; the runner does not
allow non-loopback origins.
