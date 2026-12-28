# End-to-end tests and browsers

## End-to-end tests

The end-to-end tests need a server made for testing, because they leave their flows, services and
users behind. They sign in with `GUARDIAN_BOOTSTRAP_ADMIN_EMAIL` and
`GUARDIAN_BOOTSTRAP_ADMIN_PASSWORD` from the environment. Run `pnpm exec playwright install chromium`
once, or set `E2E_CHANNEL=chrome` to use the installed Chrome. `E2E_BASE_URL` points them at a console
that already runs somewhere else.

`pnpm test:e2e:others` runs all of them in Firefox and in WebKit, after
`pnpm exec playwright install firefox webkit`. Add the name of a file to either command to run only that
one. To save time, CI runs only the tests with the tag `@every-browser` in these two: the main journeys and
what browsers do differently, such as copying, dates, downloads and the second tab of single sign-on. Run
all of them on your computer before a release, and when you change something of that kind.

The WebKit of Playwright on Linux paints without graphics hardware. There, dragging a stage shows only a
few frames in a second, even in a flow with five stages. With the painting taken away it reaches 60, also with 200
stages, and so does the WebKit of macOS with everything visible. So [large-flow.spec.ts](../e2e/large-flow.spec.ts)
leaves the painting out in WebKit, and measures only the work of the console.

Playwright gives its Safari the screen of a Mac, with four times the pixels. Without graphics hardware that made each
click take up to seven seconds, so our tests use a plain screen there.

WebKit can hang on a Mac while it opens any page, even an empty one. We do not know why. The image
`mcr.microsoft.com/playwright` has the same engine for Linux, as CI uses it. Give it the version of
Playwright in `package.json`. Install the packages inside it and run the tests and `pnpm dev` there together, with
`--workers=2`. With only the browser in the container, pages load so slowly that tests run out of time, and
downloads cannot be read. With four workers, pages with a canvas do not get enough frames. The container needs the
network of the test server, and has to pass on the port of the server on its own `localhost`, for IPv4 and IPv6.

Start the server without email for them, because they pass on the password links themselves. The
journey with emails needs a server that sends them to [Mailpit](https://mailpit.axllent.org), and runs
alone:

```bash
E2E_MAILPIT_URL=http://localhost:8025 pnpm test:e2e password-email
```

CI runs all of this, and [the other checks](../CONTRIBUTING.md#check-it). The end-to-end tests have a workflow of their own, which builds the server from the
commit in [e2e/server/commit](../e2e/server/commit). To test against a newer server, change that commit.
To do the same on your computer, build the image from a checkout of guardian-server and start it:

```bash
docker build --tag guardian-server:e2e ../guardian-server
```

```bash
./e2e/server/start.sh
```

```bash
(set -a && source e2e/server/.env && pnpm test:e2e)
```

When the usual ports are in use, choose others with `E2E_PROJECT`, `E2E_SERVER_PORT`, `E2E_MAILPIT_PORT` and
`E2E_BASE_URL`, and start `pnpm dev --port` with `GUARDIAN_SERVER_URL` before the tests. Vite starts only one
server for a folder, also with `vite preview`, so run the tests with email and with single sign-on after the others.

A version only starts once every connected instance has it. `SdkInstance` in
[sdk.ts](../e2e/support/sdk.ts) stands in for one, and its `update` does what a real one does within seconds. After its
start, the server listens for 90 seconds before any version starts. A test that waits for a start calls
`untilVersionsStart` first, so only the first tests of a run take that long.

When a test needs a second try on GitHub, its run keeps the trace of the first one in the report, so look there before you
raise a limit. To see it on your computer, run the test in the image of Playwright as above, with `--cpuset-cpus=0,1 --cpus=1`,
which is a little slower than GitHub, and with `--repeat-each=10 --retries=0`.

Do not start containers during a run, because tests then run out of time. All three browsers take about 9 minutes with
`pnpm exec playwright test --workers=5 --grep-invert "200 stages"`. Run `large-flow` alone afterwards, because it measures
time.

CI tests the built console with `pnpm preview:e2e`, which is what users get. React needs many times longer for each key
during development, and on the small computers of GitHub the tests then ran out of time. To do the same on your computer,
run `pnpm preview:e2e --port 3000` instead of `pnpm dev`.

[large-flow.spec.ts](../e2e/large-flow.spec.ts) compares a flow of 200 stages in a project with 200 services with one of 5
stages and one service, on the same computer. It proves that a frame never takes much longer than there, and in Chrome
also how much more the page computes, which other programs do not disturb. It does not prove how fast a slow laptop is.
Measured by hand in December 2026 with the built console and Chrome slowed down 6 times, a key was on screen after 64 ms,
and dragging missed no frame.

`docker compose --file e2e/server/compose.yaml --env-file e2e/server/.env down --volumes` removes it.

`./e2e/server/start.sh sso` starts the server with single sign-on instead, and a Keycloak beside it on
port 8180. Its tests run alone too:

```bash
(set -a && source e2e/server/.env && pnpm test:e2e single-sign-on)
```

Add `--file e2e/server/sso.yaml` after the first file to remove that one.

guardian-server is public, so the workflow reads it with its own token and needs no secret. If GitHub ever hides the
server from it, the workflow says that it skipped the tests, and `all end-to-end tests` is skipped too and not green. A
release goes on without them, but its summary begins with a warning that they did not run. So run them on your computer
before you release. The secret `GUARDIAN_SERVER_TOKEN` is only for private copies of both repositories. Never add it to a
public one for a private server, because everybody could then get the built server from the cache of the workflow.

## Browsers

The console works in current versions of Chrome, Edge, Firefox and Safari. All end-to-end tests pass in
Chrome, in Firefox and in the WebKit of Playwright. That WebKit has the engine of Safari, but it is not
Safari itself: its window, its settings and its rules about closing tabs and pop-ups differ. Nobody has
gone through the whole console in Safari on a Mac or an iPhone yet.
