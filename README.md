# guardian-console

The web console for [Guardian](https://github.com/Prottay-Ray/guardian-server). People use it to
build flows visually, publish versions to environments, and administer projects, services, credentials
and users.

It is a static single-page app that talks only to `guardian-server`. Why it looks and works the way
it does is written down in [docs/design.md](docs/design.md), and how it meets WCAG 2.2 AA in
[docs/accessibility.md](docs/accessibility.md).

## Run it

You need Node 22.12 or newer, pnpm, and a running `guardian-server`.

```bash
cp .env.example .env.local   # the address of your guardian-server
pnpm install
pnpm dev                     # http://localhost:3000
```

<http://localhost:3000/gallery.html> shows the shared parts, such as buttons and fields. It needs no
server.

The development server passes `/api`, `/mcp` and `/.well-known/oauth-…` on to `guardian-server`, because the server has no CORS setup
and signs people in with a cookie. For a local server without HTTPS, start it with:

| Variable                                                                 | Value                           |
| ------------------------------------------------------------------------ | ------------------------------- |
| `GUARDIAN_COOKIE_SECURE`                                                 | `false`                         |
| `GUARDIAN_CONSOLE_URL`                                                   | `http://localhost:3000`         |
| `GUARDIAN_BOOTSTRAP_ADMIN_EMAIL` and `GUARDIAN_BOOTSTRAP_ADMIN_PASSWORD` | the first administrator         |
| `GUARDIAN_MCP_ENABLED`                                                   | `true`, to try the agent tokens |

## Check it

| Command                | What it checks                                                    |
| ---------------------- | ----------------------------------------------------------------- |
| `pnpm typecheck`       | Types, including that ours match the server's OpenAPI document    |
| `pnpm lint`            | Code, size, React and accessibility rules                         |
| `pnpm boundaries`      | Which part of the code may use which                              |
| `pnpm format:check`    | Formatting                                                        |
| `pnpm test`            | Unit and component tests                                          |
| `pnpm test:e2e`        | Whole journeys in a browser against a real server, including WCAG |
| `pnpm test:e2e:others` | The same journeys in Firefox and WebKit                           |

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
stages, and so does the WebKit of macOS with everything visible. So [large-flow.spec.ts](e2e/large-flow.spec.ts)
leaves the painting out in WebKit, and measures only the work of the console.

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

CI runs all of this. The end-to-end tests have a workflow of their own, which builds the server from the
commit in [e2e/server/commit](e2e/server/commit). To test against a newer server, change that commit.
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
development server for a folder. All three browsers take about 9 minutes with
`pnpm exec playwright test --workers=5 --grep-invert "200 stages"`. Run `large-flow` alone afterwards, because it measures
time.

`docker compose --file e2e/server/compose.yaml --env-file e2e/server/.env down --volumes` removes it.

`./e2e/server/start.sh sso` starts the server with single sign-on instead, and a Keycloak beside it on
port 8180. Its tests run alone too:

```bash
(set -a && source e2e/server/.env && pnpm test:e2e single-sign-on)
```

Add `--file e2e/server/sso.yaml` after the first file to remove that one.

While guardian-server is private, the workflow needs a token that can read its contents, as the secret
`GUARDIAN_SERVER_TOKEN`. Without one it says that it skipped the tests. Do not add the secret when this
repository is public and the server is not, because everybody could then get the built server from the
cache of the workflow.

## Browsers

The console works in current versions of Chrome, Edge, Firefox and Safari. All end-to-end tests pass in
Chrome, in Firefox and in the WebKit of Playwright. That WebKit has the engine of Safari, but it is not
Safari itself: its window, its settings and its rules about closing tabs and pop-ups differ. Nobody has
gone through the whole console in Safari on a Mac or an iPhone yet.

## Deploy it

```bash
docker build --tag guardian-console .
```

The image serves the app on port 8080 without root, and passes `/api` on to the server,
and `/mcp` and `/.well-known/oauth-…` for coding agents. It only writes
below `/tmp`, so it can run with a read-only file system:

```bash
docker run --read-only --tmpfs /tmp --cap-drop ALL --publish 8080:8080 guardian-console
```

`/healthz` answers while the console itself runs, and is the health check of the image.
`docker/smoke-test.sh guardian-console` checks all of this.

When the server or its database is down, someone who signs in with single sign-on gets a page that says so.
The image does that, not the console: the browser asks for `/api/v1/auth/sso` itself. With `pnpm dev` you
see the error of the server as JSON instead. If you serve the console in another way, send the answers 502,
503 and 504 of `/api/v1/auth/sso` and `/api/v1/auth/sso/callback` to
`/sign-in?error=DEPENDENCY_UNAVAILABLE`, as [default.conf.template](docker/default.conf.template) does.

| Variable                   | Default                       | Meaning                                                        |
| -------------------------- | ----------------------------- | -------------------------------------------------------------- |
| `GUARDIAN_SERVER_URL`      | `http://guardian-server:8080` | Where the image finds the server                               |
| `GUARDIAN_PUBLIC_SCHEME`   | `https`                       | How browsers reach the console                                 |
| `GUARDIAN_TRUSTED_PROXIES` | empty                         | The load balancers and proxies in front of the console, if any |

**Behind a load balancer or another proxy, set `GUARDIAN_TRUSTED_PROXIES`.** Otherwise everyone seems to
have the address of the load balancer. All sign-ins then share one rate limit, and allowed networks and
the audit log are wrong.

- It takes addresses and ranges, separated by commas, such as `10.0.3.7, 10.0.4.0/24, 2001:db8:1::/64`.
  The rules are those of the same variable of guardian-server. A wrong value stops the start and the log
  says why.
- Name every proxy between the browsers and the console. The image reads `X-Forwarded-For` from the end
  and takes the first address that is not one of them.
- Everyone who can connect from a trusted address can claim any other address. So name the proxies
  themselves, not a network that they share with others.
- Without such a proxy, leave it empty. The header is then ignored.

Set these on `guardian-server`:

- `GUARDIAN_CONSOLE_URL` to the public address of the console. Setup and reset links start with it.
- `GUARDIAN_TRUSTED_PROXIES` to the address of the console container, as the server sees it. This is not
  the value that the console itself gets, because the server is behind the console. Otherwise
  every request seems to come from the console itself, so all sign-ins share one rate limit, and
  neither `GUARDIAN_CONSOLE_NETWORKS` nor the allowed networks of a service see the real address. The
  README of guardian-server describes both.

The image speaks plain HTTP, so put something in front of it that handles HTTPS and sends
`Strict-Transport-Security`.

## Find your way around

[CONTRIBUTING.md](CONTRIBUTING.md) says where new code goes and which rules it follows.

```text
src/
  app/                 router, layout, error pages
  api/                 client, endpoints, errors, types generated from the server
  components/ui/       buttons, dialogs, fields and other parts without domain knowledge
  gallery/             the page that shows those parts, only for development
  features/
    flow-graph/        the flow itself: rules-free model, expression forms, canvas
    editor/            the flow builder
      sync/            autosave, conflicts and recovery
      store/           state, undo and the actions of the builder
      inspector/ outline/ problems/ dialogs/
    flows/             the list, and what other features need to know about a flow
    flow-page/         the page of one flow
    publishing/        the publish dialog and the actions of a version
    versions/          version page and comparison
    try-out/           what Guardian would do with requests
    home/              the list of projects and the first steps
    projects/ project-page/ people/ environments/
    services/          the list, credentials, and assigning a service to a project
    service-page/      the page of one service, with who uses it
    master-keys/ users/ audit/ auth/ account/ agent-tokens/
e2e/                   end-to-end tests
```

Server, console and SDK are released together under one version number. [CHANGELOG.md](CHANGELOG.md)
says what changed, and [SECURITY.md](SECURITY.md) how to report a vulnerability. The owner releases the image
with [release.yml](.github/workflows/release.yml), as
[docs/releasing.md](https://github.com/Prottay-Ray/guardian/blob/main/docs/releasing.md) of guardian says.

When the API of the server changes, start a server with `GUARDIAN_API_DOCS_ENABLED=true`, sign in, save
its document from `/v3/api-docs` as `openapi/guardian-server.json` and run `pnpm api:generate`. The type check then points at everything
that no longer fits.
