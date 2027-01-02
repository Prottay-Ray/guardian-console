# Working on the console

These rules keep the code easy to change. Checks enforce those marked with ✔. The others are for the
author and the reviewer. [docs/design.md](docs/design.md) explains why the product works the way it
does.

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

## Find your way around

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

## Where new code goes

| You are adding                                       | Put it in                                             |
| ---------------------------------------------------- | ----------------------------------------------------- |
| A page                                               | Its feature, with the route in `src/app/router.tsx`   |
| A new area of the product                            | A new folder in `src/features/` with an `index.ts`    |
| A request to the server                              | `src/api/endpoints/`                                  |
| Cached server data                                   | `queries.ts` of the feature that owns the data        |
| A rule about flows, such as an edit or a calculation | `src/features/flow-graph/model/`, as a pure function  |
| A form for an expression                             | `src/features/flow-graph/expressions/` for its syntax |
| A setting of a stage                                 | Its section in `editor/inspector/stage-sections/`     |
| A button, field or other part without domain terms   | `src/components/ui/`, and show it in `src/gallery/`   |
| A helper without domain terms                        | `src/lib/`                                            |

Keep code in the feature that uses it. Move it to a shared folder when a second feature needs it, not
before.

## Boundaries

- ✔ A feature uses another feature only through its `index.ts`. Export as little as possible there.
- ✔ Nothing imports in a circle. If two features need each other, the shared part belongs in one of
  them or in a feature of its own.
- ✔ The gallery uses only shared parts, and nothing else uses the gallery. The build leaves it out.
- ✔ `src/api`, `src/lib` and `src/components` know nothing about features.
- ✔ The flow model, the expressions and the autosave engine do not use React.
- ✔ Only `src/api/endpoints/` sends requests. Features call its functions.

## Size

- ✔ A file has at most 300 lines and a function at most 150, without comments and blank lines. A
  function has a complexity of at most 18.
- When code reaches a limit, split it by what it does, such as one file for each section of a form. Do
  not raise the limit or switch it off.

## Conventions

- **Server data** stays in TanStack Query. Do not copy it into component state. After a change,
  refresh it through the feature that owns it, such as `refreshFlows`.
- **Types of the server** come from `src/api/schema.gen.ts`. ✔ Never edit that file. [This](#when-the-api-of-the-server-changes)
  is how to generate it.
- **Values that the server chooses**, such as an action or a status, can be newer than the console. Get
  their text with `textFor` from `src/lib/known.ts`, which makes words of a value that is missing. For
  anything but a text use `known`, and decide what happens without the value, so that it never takes a page
  down. Compare with the value you mean: "not a draft" does not mean "finalized".
- **Validity of a flow** is decided by the server. Do not repeat its validation rules here.
- **Secrets and one-time links** stay in component state. They never go into the query cache, browser
  storage, a URL or a log.
- **Controls** come from `src/components/ui/`. With `pnpm dev` running,
  <http://localhost:3000/gallery.html> shows all of them. ✔ Do not use a plain `<select>`, `<input>`,
  `<textarea>`, `<datalist>` or `<table>`. Which one to use:
  - `Select` to pick one of a list. It adds a search box when the list is long.
  - `RadioGroup` when each choice needs an explanation, `Segmented` for two to four short ones.
  - `SuggestInput` for free text with suggestions, `SearchInput` to filter a list, `Menu` for actions.
  - `ChipsInput` for a list of short texts, such as the names of fields.
  - `NumberInput` for a number, `DurationInput` for a length of time.
  - `SwitchField` for a setting, `Checkbox` for a condition within a form. ✔ A click on their words works too.
    `Switch` alone is only for a table.
  - `textLink` and `TextButton` for text that opens something.
- ✔ **Colours** come from the tokens in `src/styles.css`, so that both themes work. Tailwind's own
  colours, such as `text-red-600`, are not allowed.
- **Dates and times** are shown with `DateTime` from `src/components/ui/`, and with `formatDateTime` only where a text
  cannot hold it, such as a label for screen readers.
- **Comments** say why, in one or two plain sentences. The code says what.

## Tests

- Put a test next to the code it tests. `src/test/app.tsx` opens a page with its real routes and a
  fake server. A test fails when a screen asks that server for something that the test did not prepare.
- Test pure functions directly, and screens through what a person sees and does.
- A fixed bug gets a test that fails without the fix.
- A new journey, such as publishing, gets an end-to-end test in `e2e/`.

## Check it

| Command                | What it checks                                                    |
| ---------------------- | ----------------------------------------------------------------- |
| `pnpm typecheck`       | Types, including that ours match the server's OpenAPI document    |
| `pnpm lint`            | Code, size, React and accessibility rules                         |
| `pnpm boundaries`      | Which part of the code may use which                              |
| `pnpm format:check`    | Formatting                                                        |
| `pnpm test`            | Unit and component tests                                          |
| `pnpm test:coverage`   | The same, with the share of the code that they reach              |
| `pnpm test:e2e`        | Whole journeys in a browser against a real server, including WCAG |
| `pnpm test:e2e:others` | The same journeys in Firefox and WebKit                           |

[docs/testing.md](docs/testing.md) says what the end-to-end tests need.

No number of the coverage has to be reached, because that leads to tests for the number. `coverage/index.html` shows each
line, and each run of CI has the table in its summary. The end-to-end tests are not part of it, so look there too before you
call something a gap.

## The image

```bash
docker build --tag guardian-console .
./docker/smoke-test.sh guardian-console
```

The smoke test checks what [Run the console](https://github.com/Prottay-Ray/guardian/blob/main/docs/operate/containers.md#run-the-console)
promises: no root, a read-only file system, the health check, the trusted proxies, and that the image finds the server again.
CI starts it on amd64 and arm64, and looks for known vulnerabilities that have a fix.
Only the image shows a page when the server is down during single sign-on, because the browser asks for `/api/v1/auth/sso`
itself. With `pnpm dev` you see the error of the server as JSON instead.

## When the API of the server changes

When the API of the server changes, start a server with `GUARDIAN_API_DOCS_ENABLED=true`, sign in, save
its document from `/v3/api-docs` as `openapi/guardian-server.json` and run `pnpm api:generate`. The type check then points at everything
that no longer fits.

## What runs on GitHub

| When                                  | What                                                        | Publishes |
| ------------------------------------- | ----------------------------------------------------------- | --------- |
| Pull request, and push to `main`      | All checks above, the image, the scripts and the workflows  | Nothing   |
| Every Monday                          | Known vulnerabilities, also in the image, and code scanning | Nothing   |
| Tag such as `v1.2.3` or `v1.2.3-rc.1` | All checks, then the release                                | Yes       |

Code scanning skips itself only in a private copy of the repository. A new job in [ci.yml](.github/workflows/ci.yml) also goes into
the `needs` of `all checks`, because the rules for `main` ask only for that one.

## Release

**Pushing a tag `v*` publishes**, so only the owner does it, as
[docs/releasing.md](https://github.com/Prottay-Ray/guardian/blob/main/docs/releasing.md) of guardian says.
[release.yml](.github/workflows/release.yml) then runs all checks without any cache, pushes the image and creates the
release on GitHub. A candidate such as `v1.2.3-rc.1` gets only its full version, and `v1.2.3` also `1.2`.

The workflow also signs a statement that the image comes from it. Anybody can check that:

```bash
gh attestation verify oci://ghcr.io/prottay-ray/guardian-console:1.2.3 --repo Prottay-Ray/guardian-console
```

When you change [release-image.sh](.github/scripts/release-image.sh), run its test. It needs Docker, and uses a registry on
your computer:

```bash
.github/scripts/test-release-image.sh
```

guardian-server has the same two files. `.github/release_notes.py` comes from guardian, so change it there.

## Before you commit

```bash
pnpm format && pnpm typecheck && pnpm lint && pnpm boundaries && pnpm test
```

**A change that a user can notice is finished when [the documentation](https://github.com/Prottay-Ray/guardian/tree/main/docs) in
`docs/` of guardian says it too.** This repository only explains how to work on its code. Only after the release of 1.0.0 does
such a change also go to `CHANGELOG.md`. Your report to the coordinator of the
repositories names what changes for users. `.github/check_reference.py` of guardian compares settings, defaults, error codes
and metrics with the code every night. Run it before you push such a change, with the repositories next to each other:

```bash
GUARDIAN_SERVER_SOURCE=../guardian-server GUARDIAN_CONSOLE_SOURCE=. GUARDIAN_JAVA_SDK_SOURCE=../guardian-java-sdk \
  python3 ../guardian/.github/check_reference.py
```

Run `pnpm test:e2e` too when you change a journey. [docs/testing.md](docs/testing.md) says what it needs. CI runs it as well.

When you change a decision that `docs/design.md` describes, change the document in the same commit.
