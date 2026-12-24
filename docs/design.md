# Guardian console: product design

## Context

This document was written before the first line of code and is kept up to date with what was built. The console has to be the only way people configure Guardian: build flows visually, manage versions, publish, and administer services, credentials and users. It talks to `guardian-server` only.

This design is based on the implementation spec and on `guardian-server` branch `main` at commit `5ba7320`. Where they differ, the server wins, because that is what the console will call.

The hard part is the builder. A Guardian flow is not a list of actions like a payment workflow. It is a state machine, where each stage must recognise a request, find the right run, check it, and pass context on. The design makes those four things visible instead of exposing a form of 14 database fields.

### Where the server differs from the spec

| Server behaviour                                                  | Effect on the console                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Publication history is stored (`flow_publication`) and listed     | A flow has a "Publish history" tab                                                          |
| Password links use a URL fragment: `/set-password#user=…&token=…` | The page reads the fragment, then removes it from the address bar                           |
| Secrets are encrypted with a master key held by the server        | No secret-manager settings in the UI                                                        |
| Every graph update extends the editing session by 24 h            | The expiry countdown stays quiet until under 1 h is left                                    |
| Deleting a flow's only draft deletes the flow                     | A different confirmation text for that case                                                 |
| Finalizing ends the editing session                               | The user lands on the version page, with Publish as the next action                         |
| `/users` is for administrators only                               | Not used for names: responses say who did something by name, so that every role can read it |

## 1. Product principles

1. **The canvas explains the flow.** Someone who has never seen it can read the order, time limits, repeats and where context lives without opening a stage.
2. **The server decides what is valid.** The console never re-implements the validation rules, so the two cannot drift apart.
3. **Nothing is lost silently.** Autosave, conflicts, sign-out and expiry each have a designed recovery.
4. **Simple first, expression always available.** Common conditions are forms. The CEL expression is the only stored value, and the form is a view of it.
5. **Publishing is deliberate.** People see what changes for live traffic before they confirm.

## 2. Screens and navigation

Left sidebar: Flows, Services, Users (administrators only), account menu with the theme. The Guardian sign above it leads to the first page after signing in. The editor is full screen without the sidebar.

| Route                                | Screen                                                                 | Who                                     |
| ------------------------------------ | ---------------------------------------------------------------------- | --------------------------------------- |
| `/sign-in`                           | Email and password                                                     | Public                                  |
| `/set-password`                      | Set or reset a password from a link                                    | Public                                  |
| `/flows`                             | Flow list: search, filters and order are kept in the address. New flow | All                                     |
| `/flows/$flowId`                     | Tabs: Versions, Publish history, Settings                              | All; changes need Editor                |
| `/flows/$flowId/versions/$versionId` | Read-only canvas and stage details                                     | All                                     |
| `/flows/$flowId/compare?from=&to=`   | Differences between two versions                                       | All                                     |
| `/editor/$sessionId`                 | Flow builder                                                           | Editor, Admin                           |
| `/services`, `/services/$serviceId`  | Service list; details and credentials                                  | All; changes and credentials need Admin |
| `/users`                             | User list with a detail drawer                                         | Admin                                   |
| `/account`                           | Profile, theme, change password                                        | All                                     |

Main journey: **New flow → name it → builder → Save draft → Finalize → Compare and publish → version is live.** Going back to an older version uses the same publish screen, worded "Go back to version 2".

Actions a role cannot perform are hidden. A direct link to a forbidden page explains which role is needed. Every screen has designed loading, empty, error, forbidden and not-found states.

### Screen details that matter

- **Flow list:** name, live version, newest version (with a Draft badge and when it was last edited), status, all from one list request.
  - The server searches, filters and sorts, because a page of the list does not hold every flow. "Load more" adds the next page. A change of the search, a filter or the order starts at the first page again.
  - The most recently edited flows come first, because people mostly return to what they were working on. The headers of Name, Live and Newest change the order.
  - The search waits until the typing pauses. The current rows stay, dimmed, until the new ones arrive.
  - The empty state offers New flow, or "Add a service first" when no service exists. It only appears without any filter. With one, the list says "No flow matches" and offers to clear the filters.
  - Changes to a flow are only called changes to a deleted flow after the server has answered that this flow does not exist. That it is missing from the list proves nothing.
- **Flow page:** one primary action that depends on state: "Edit version 4" for a draft, "New version" when the newest is finalized, "Continue editing" when the user has an editing session with changes that are not in a draft. The server lists these sessions, so they can be continued from any browser. With several, the button opens the most recently changed one that can still be saved, and each of them has a notice where it can be opened or discarded. The notice of a stale session says that it can no longer be saved. When the flow was deleted, the notice is on the flow list.
- **Settings tab:** name, description, status. The server cannot say what happens to runs in progress when a flow is deactivated (spec section 12), so the text does not promise anything about them.
- **Compare:** a summary sentence, then changes per stage with old and new values, plus a canvas with added, removed and changed stages marked. Stages that only moved are folded into one line.
- **Publish dialog:** live version against the chosen one, the change of mode, and the services involved. Moving to Enforce gets a warning that requests can now be blocked. States that runs in progress stay on their version.
- **Credentials:** generate, rotate (shows the grace period before confirming), revoke. A Retiring credential past its end date is shown as Expired, because the server keeps the status as RETIRING.
- **Deactivating a service:** when active flows still use it, the dialog lists them with links, so people know what to change first.
- **One-time secret and password link:** shown once, with copy buttons and an "I have stored it" confirmation. Held only in component state, never in the query cache, storage or logs.
- **Users:** adding a user leads straight to "Create setup link". Changing your own email, role or status warns that it signs you out. The last-administrator error is explained in place.

## 3. Flow builder

### Layout

- **Top bar:** the Guardian sign, which leads home, the flow name, which leads to the page of the flow, version and state, mode (Off, Monitor, Enforce), save state, problem count, Save draft, Finalize.
- **Left panel (collapsible):** active services, with a filter once there are many. Dragging one onto the canvas creates a stage that already has its service, which the server requires before a draft can be saved. The account menu is below, as on every other screen.
- **Canvas:** top to bottom, so branches spread sideways and time labels fit on the connectors.
- **Right panel (collapsible):** settings of the selected stage, or of the flow when nothing is selected. While it is hidden, adding a stage leaves it hidden, and a problem that points at a setting brings it back.
- **Problems drawer (bottom):** each entry selects the stage and focuses the exact field. The problem marker on a stage opens it with the problems of that stage alone, and "Show all" leads back to the whole flow.

### Reading the canvas

- **Stage card:** name, `POST /payments` with the number of further conditions, service, which can be changed right there, Start or End label, problem marker. Start and End are derived from the connectors, never set by hand.
- **Connector label:** the time window, for example "after 10 s, within 30 min". It combines the next stage's delay with the previous stage's TTL, which is the limit that really applies.
- **Connector style:** dashed teal when context travels in the cookie, solid violet when it is in Redis. Line style and legend mean colour is never the only signal.
- **Loop on a stage:** repetition, labelled "1 to 3 times".

### Stage settings: four questions

| Section                   | Covers                                                   | Default form                                                                                      |
| ------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Match the request**     | `requestMatcher`                                         | Method, path and further conditions; `/bookings/{}` becomes an anchored `matches()` pattern       |
| **Find the run**          | `resolutionPolicy`, `lookupParams`                       | "From the cookie", "By lookup", or both. Lookup lists the index groups that previous stages offer |
| **Check it**              | delays, repeats, `requestValidator`, `responseValidator` | Durations with units, comparison rows, "Status is 2xx"                                            |
| **Carry context forward** | storage, TTL, whitelist, `indexParams`                   | Cookie or Redis, duration, keep everything / only these / nothing                                 |

- Each expression field has **Form** and **Expression** modes. The form opens only for expressions it can write back exactly; anything else opens as an expression, so switching never rewrites user code. The expression takes up the place of the form, so nothing below it moves.
- **Conditions of a request** tell apart requests that share a method and path, by a query parameter, header, cookie, body field or path variable. Path variables are known by their position, because the expression does not keep names.
  - Reading a value that a request does not have is an error in CEL, and Guardian does not let a request pass on an error. So the form first asks whether the value is there. `request.query["type"] == "card"` alone would fail for every request without `type`, instead of saying that it is not this stage.
  - The path is tested once. A variable that must have a value is in brackets in the pattern, such as `^/payment/(1234)/details$`, which is how the form finds it again. Only "is not" needs a second test, because RE2 cannot say it within one pattern. Earlier versions of the form wrote a second test for every variable. It still opens those, and writes the shorter form with the next change.
  - "Is not" is the exact opposite of "equals", and also covers a request without the value. Two stages can then share one path without a gap between them.
  - The server has no field for cookies, so a cookie is found in `request.headers["cookie"]`. This relies on the SDK passing header names in lower case and the `Cookie` header as text.
- The expression editor completes only the variables allowed for that field (for example, no `response` in a request check) and enforces the 4,096-character limit.
- **Lookup pairing** is the feature that should stand out. Lookups fail when group names or value counts differ between stages. The form offers the earlier stage's groups directly and shows "Matches the index set by Initiate payment".

### Building interactions

- Add: "Add stage" on the canvas, a double-click on an empty place, a service dragged onto it, "+" below a stage (creates and connects), or "+" on a connector (inserts between). The canvas asks for the service only when there is more than one.
- Connect: drag from a handle to another stage, or choose "Goes to" in the stage settings. Dragging to an empty place adds a stage there.
- Rename: click the name on the selected stage. The first click only selects, so that Delete and the other shortcuts work on the stage.
- Repeat: one switch creates the self-connector **and** raises `repeatMax` together. The server rejects either one alone. It is unavailable on Start and End, with the reason shown.
- Delete: the bin on the stage, or the Delete key. It removes the stage and its connectors, reconnects nothing, and offers Undo.
- A stage that becomes an End keeps its storage values until the user accepts "Clear storage settings". They are never dropped silently.
- Undo and redo, multi-select, copy and paste (new stage keys), Tidy up, minimap, zoom to fit, `Cmd/Ctrl+K` command menu.
- **Outline view:** the same flow as an editable list, so it can be built entirely by keyboard or screen reader.
- Below 1024 px wide the editor is read-only. All other screens work down to 375 px.

### Saving, conflicts and recovery

The UI keeps two ideas apart: the **working copy** (autosaved, temporary) and the **draft** (saved by the user, permanent).

| Situation                            | Behaviour                                                                                                                                                                              |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing                              | Changes go to `PUT /graph` after a short pause, one request at a time, always with the latest `editRevision`. The response updates the revision but never overwrites newer local edits |
| Save or Finalize                     | Waits for the pending update first, then sends that revision                                                                                                                           |
| Lost response, then `STALE_EDIT`     | Fetch the session. If it holds exactly what was sent, adopt its revision and carry on                                                                                                  |
| `STALE_EDIT` from another tab        | Choose "Load the other copy" or "Keep this copy"                                                                                                                                       |
| `stale: true` (the flow was changed) | Editing stops. Choose "Edit the newest version" or "Download my copy" as JSON. No automatic merge. If the flow was deleted, only the download is left                                  |
| Signed out while editing             | Sign-in dialog over the canvas, then the pending update is retried. A different user is sent to the flow list                                                                          |
| Session expired or gone              | Explains this and offers to open the newest version; local edits can be downloaded                                                                                                     |
| Leaving with changes not in a draft  | "Save draft and leave", "Leave" (says how long the working copy is kept), "Discard changes and leave" (deletes the working copy) or "Stay". Signing out asks the same first            |
| Offline or 503                       | A persistent "Not saved, retrying" state with backoff                                                                                                                                  |

### Validation

After each successful autosave the console calls `/validate` and drops results that belong to an older revision. Issues map to fields through `stageKey` and `field`. Issues without a stage appear in the flow settings.

The server returns only the basic problems while any exist, so the drawer then says "More checks run after these are fixed". One-click fixes are keyed on issue code and field, never on message text.

### Payload rules that are easy to get wrong

- A missing `repeatMax` means **unlimited** on the server. Whenever a `validator` object is sent, `repeatMax` is sent explicitly; when everything is default, `validator` is `null`.
- Whitelist `null` keeps everything and `[]` keeps nothing. "Only these" with no entry is a field error, not `[]`.
- An `identifier` without a matcher blocks saving a draft. The suggested run policy is therefore shown as a suggestion and not stored until the matcher or another field is filled in.
- `PATCH` ignores `null`, so clearing a description sends an empty string.

## 4. Visual system

- **Look:** calm and dense, neutral surfaces, 1 px borders, 13 px interface text on a 4 px grid. IBM Plex Sans, with IBM Plex Mono for paths and expressions, both self-hosted.
- **Depth:** two shadows. `shadow-raised` marks what can be pressed or dragged and separates cards from the page. `shadow-floating` is for what lies above the page, such as a list, a dialog or the selected stage.
- **Borders:** three strengths. `line` only separates, `line-medium` surrounds buttons and cards, and `line-strong` surrounds fields, which nothing else would show. A group inside a form gets a `hover` background instead of another border.
- **Headings** are semibold through the base style, so they need no class for it. Labels are medium.
- **Motion:** it shows what a click changed, within 200 ms. What opens appears, the mark of a chosen tab slides there, and a number rolls up or down. Changing the theme fades the page. Nothing moves by itself, and nothing at all when the system asks for less motion.
- **Colour:** one accent for selection and focus. Green, amber and red only for status. Teal and violet only for context storage. All as tokens, in light and dark themes. Lint rejects any other colour, and the gallery page shows them all.
- **Wording:** plain labels on screen ("By lookup"), with the technical name (`IDENTIFIER_ONLY`) in the field help so it can be matched with SDK logs.
- **Accessibility:** WCAG 2.2 AA, visible focus, full keyboard use, announced save and validation results, reduced motion respected.

## 5. Technology

| Need             | Choice                                                    | Why                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App              | React 19, Vite 8, TypeScript **5.9** strict, pnpm         | A static app fits self-hosting. TypeScript 7 is outside the supported range of `typescript-eslint` and `openapi-typescript`                                                                    |
| Components       | Radix UI with Tailwind CSS 4                              | Accessible behaviour from Radix, and we own the looks, which a custom canvas needs                                                                                                             |
| Canvas           | React Flow (`@xyflow/react`), dagre for Tidy up           | Mature, accessible, MIT licensed                                                                                                                                                               |
| Expressions      | CodeMirror 6                                              | Much lighter than Monaco                                                                                                                                                                       |
| Routing and data | TanStack Router and Query                                 | Typed URLs; caching and retries                                                                                                                                                                |
| Editor state     | Zustand                                                   | One graph store with grouped undo                                                                                                                                                              |
| Forms            | React Hook Form and Zod                                   |                                                                                                                                                                                                |
| API types        | `openapi-typescript`                                      | Generated from the server's OpenAPI document and committed. A small client of our own sends the requests, because CSRF, password confirmation and both error shapes need handling in one place |
| Tests            | Vitest, Testing Library, fast-check, MSW, Playwright, axe |                                                                                                                                                                                                |
| Quality          | ESLint **9**, Prettier, dependency-cruiser                | `eslint-plugin-jsx-a11y` does not support ESLint 10 yet                                                                                                                                        |

### Structure

```text
src/
  app/            router, providers, layout, error pages
  api/            generated types, client, problem+json errors, CSRF
  components/ui/  accessible primitives without domain knowledge
  gallery/        shows those primitives, only during development
  features/
    flow-graph/   model/ and expressions/ (pure functions), canvas/ (React Flow)
    editor/       sync/ store/ inspector/ outline/ problems/ dialogs/
    flows/ versions/ services/ users/ auth/ account/
```

The flow model is its own feature because the version page and the comparison draw the same canvas as the builder. Features do not import each other's internals, and the model, the expressions and the autosave engine import no React. dependency-cruiser enforces both. [CONTRIBUTING.md](../CONTRIBUTING.md) lists all rules for the code.

### API and security rules

- **Same origin.** The server has no CORS setup and uses a `SameSite=Lax` session cookie. Vite proxies `/api` in development. In production an nginx image serves the app and proxies `/api`.
- **CSRF.** Call `/auth/csrf` at start and again after sign-in; send `X-XSRF-TOKEN` on writes. On a 403 `ACCESS_DENIED` for a write, refresh the token and retry once.
- **Sign-in** is form-encoded, unlike every other endpoint.
- **401 has two meanings.** `UNAUTHENTICATED` opens sign-in. `INVALID_CREDENTIALS` is a wrong password and stays on the field.
- **`errors` has two shapes.** `FLOW_INVALID` carries validation issues, `INVALID_REQUEST` carries field messages. The client separates them by `code`.
- **`REAUTHENTICATION_REQUIRED`** opens a password dialog and then repeats the original action.
- Unexpected errors show the `X-Request-ID` for support.
- Strict content security policy, no external requests, `no-referrer`, and no tokens or secrets in logs, storage or URLs.

## 6. Server changes that were requested

The first version of the console worked around five gaps in the server. All five are closed since commit `5ba7320`, and the workarounds are gone.

| #   | Change                                                                      | How the console uses it                                                                     |
| --- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | Display names are returned with actor IDs, for all roles                    | Everyone sees names, with "You" for the signed-in user and "System" when nobody did it      |
| 2   | Flows include the live version number and the newest version                | The flow list needs no request per row                                                      |
| 3   | `GET /editor-sessions` lists the caller's open sessions                     | "Continue editing" works from any browser. Only sessions with `hasUnsavedChanges` are shown |
| 4   | Response fields are marked as required and nullable in the OpenAPI document | `api/types.ts` only gives the generated types their names                                   |
| 5   | The `SERVICE_IN_USE` error names the flows                                  | The dialog links to them                                                                    |

Since then the server also searches, filters and sorts the list of flows, and says when the newest version of each was last saved.

`hasUnsavedChanges` counts edits and does not compare content, so it stays true after an edit is undone. Inside the editor the console therefore still compares the flow with its draft.

## 7. Build order

Each step ends in something usable, with its tests.

1. **Foundation and sign-in:** project setup, CI checks, design tokens, layout, API client, sign-in, set password, account. Also save this design as `docs/design.md` for reviewers.
2. **Flows, read-only:** list, flow page, version canvas, publish history.
3. **Builder core:** canvas, stage settings, undo, autosave, conflicts, Save draft, outline view.
4. **Conditions and validation:** form and expression modes, lookup pairing, problems drawer, Finalize.
5. **Compare and publish:** comparison, publish and go-back, delete draft.
6. **Administration:** services, credentials, users.
7. **Hardening:** accessibility pass, 200-stage performance, nginx image, full end-to-end run.

**Not in the first version:** run monitoring and expression testing (the server has no API for either), flow templates, merging conflicting edits, real-time collaboration.

## 8. Verification

- **Unit:** graph edits, time windows, payload rules. Property tests that form → CEL → form gives the same result and that foreign expressions are never rewritten.
- **Component (MSW):** every row of the saving and recovery table, both `errors` shapes, both 401 meanings, role visibility.
- **End to end:** Playwright against the real `guardian-server` with its `compose.yaml`. Build the spec's five-stage booking flow from an empty canvas, save, finalize, publish, change it, compare, publish again, and go back. Also a two-tab conflict, credential rotation, and the invite-to-first-sign-in journey.
- **Accessibility:** axe on every screen, and the booking flow built with the keyboard only.
- **Performance:** dragging stays smooth and typing does not lag with 200 stages.
- **Visual:** I check each screen in the browser in light and dark themes before calling a step done.
