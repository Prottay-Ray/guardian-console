# Changelog

This file lists what changes for the people who use the console. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the version numbers follow
[Semantic Versioning](https://semver.org). Server, console and SDK share one version number.

## [Unreleased]

The first release will be 1.0.0.

### Added

- A visual builder for flows, with autosave, undo, recovery after conflicts, and an outline that works
  with the keyboard alone
- Each stage says whether it counts exactly once, which depends on where its run is kept. Client-side
  and server-side say what each makes certain, and server-side at the first stage says that anyone could fill
  the store with runs
- The path of a request takes `:id`, `*`, `<id>` and `{id}` for a part that changes, and says what it understood. A
  path that no real request fits is a problem, with a button that corrects it
- A condition, group or path that is not finished is a problem until somebody finishes or removes it. It is never
  left out, and never replaced by what was there before
- A stage on the canvas says what it checks and whether it finds its run by lookup. An empty time limit or
  response check says what holds without it
- What a coding agent can reach is one list with the flows below their projects, beside what was chosen. _Allow_ stays in
  sight while somebody chooses
- The audit log of a coding agent says that reading and checking flows is not recorded, and when the agent was last used
- Several services can be assigned to a project at once
- The JSON of a flow can also be pasted to import it, as a new flow or as the next version
- The overview of a flow, the page of a version and the comparison use the whole window, and a long flow opens at a size that can be read
- The page of a service has the tabs Connection, Flows and Settings. Each environment shows its credential and its
  allowed networks with the next action, and the tab Flows says when a flow has a problem or can block requests
- Importing a flow says at once what is wrong with it and that the project is missing. Administrators can assign a missing
  service to the project right there
- Every date and time names its time zone, such as `1 Jan 2027, 11:47 PM IST`, and looks the same for everybody. The
  tooltip has the exact zone and UTC
- Plain words everywhere. No code of the server appears on a screen, and Redis has its name only where somebody
  sets it up
- The guide for connecting a service says what server-side storage needs
- Trying a flow out: what Guardian would do with a request or a pasted `curl` command, and why, while
  building and on every version
- The settings lead away from combinations that are not safe, such as client-side storage after a lookup, and say which
  values are good for finding a run
- The image finds the server again when it gets another address, without a restart
- A busy server never looks like a mistake in the flow. The console asks once more by itself, and keeps
  everything that was entered
- Trying out a webhook: which values Guardian looked up, which ones the runs have, and why none was found
- The export of a finalized version as a file, for the tests of an application or another project
- The import of such a file, as a new flow or as the next version of one. It opens in the editor before anything
  is saved, and asks which service is meant when a name does not exist in the project
- New and copied stages get a name of their own, because two stages can no longer have the same one
- Versions that can be compared, published to environments and audiences. The history goes back to what ran
  before with one button
- A flow never looks healthy while it protects nothing. Its page, the list, the page of a service and the review
  before publishing say what does not work, at which stage, in how many instances, and what to do. They also
  say where no request came yet, how soon the first one shows, and when nothing is known. The page follows this
  by itself, and the list has it at once for every flow
- While a version waits, the console says that users notice nothing, and not that they are blocked
- A stage whose service or request has changed is without a request again, until one has come to it as it is now
- When Enforce is chosen where nothing runs yet, the console says that whoever is in the middle of the process is
  blocked at the next step, and advises Monitor first
- Before publishing, the console names every flow that already checks one of the requests there, what that means for
  users, and whom to ask
- Before finalizing and publishing, the console says when nothing has changed
- The editor says which stages do not work where the flow runs now, until their request or service changes
- The first condition for a response also asks for a status from 200 to 299, so that an error does not count by
  accident
- The page of a service names every flow that uses it, where it runs and in which mode, and whom to ask about those
  that you cannot open. Flows that can block requests come first. It also says how the team of a service lets
  requests through without asking anybody
- A flow in Enforce that a service only monitors, by its own configuration, never looks protected
- When a service cannot use a version, the console says whether it goes on with an older one or answers with 503, and
  what to do first
- When the SDK of a service is too old to read the setting of a flow, the console says that changes do not reach it, also
  when the flow is switched off
- Staging environments can be protected like Production
- Only administrators decide which services a project has. Before a service leaves, the console names the runs
  that still need it
- Before a flow enforces, one sentence says whose runs have to start again
- The last stage of a flow can count exactly once by itself
- The check of a request offers every changing part of its path by its place, and says when nothing checks
  that such a part belongs to the run
- Two flows with the same request can share it. The switch explains what that costs, and the better way first
- Lists and menus follow the keyboard however fast somebody types: Enter takes what the last key went to, and the
  next Tab goes on from there
- An earliest time that has no effect, because the run is kept client-side before it, says so and what to do
- Trying out says when a text is compared with a number, which is never equal
- A version shows the ID that the logs of a service have for it
- Before Production, the summary says which services are connected there, where else the version runs, and
  whether it was in Monitor there
- A flow opens with what it does, where it runs in which mode, and what comes next
- A version waits until every connected instance has it, and then starts by itself. The console says for how many
  instances it waits, what new runs use until then, and when it has started
- When a version still waits after 5 minutes, or an instance cannot use it, the console says which service it is, why,
  and what to do. Managers can then start it anyway or cancel it, and read first what that means for users
- Each service says where it is connected, also in the list, and with which instances. The dialog that connects a service
  notices by itself when it worked
- A change of the allowed networks names the running instances that it would lock out
- Projects, with access levels for people on projects and single flows, and a list of everyone who has
  access and why
- Services with credentials, allowed networks and the configuration to paste for each environment, staging environments, and users
- An audit log for administrators, which says in sentences who did what, with filters for people, activities, flows,
  services, projects, environments and days
- Tokens for coding agents, such as Claude Code, Codex and Cursor, with the commands to connect them. The
  history and the audit log name the agent beside the person
- A coding agent reaches only the projects and single flows that the person chooses, or all of their flows. It never gets
  everything by accident, also not when a choice is cleared or deleted
- Coding agents that sign in with the browser. A page says what a program asks for and where the access goes,
  and the person decides what it can do
- Administrators choose whether a coding agent can read the audit log. The list of tokens and the audit log say which
  ones can
- Password links by email when the server can send them
- Administrators can change the email address of an account, and see before saving what that ends
- Single sign-on. A sensitive change is confirmed in a second tab, so nothing that was entered is lost.
  An emergency account keeps its password for the day the identity provider is down
- A page that explains an outage to people who sign in with single sign-on, and lets them try again
- A view of the master keys for administrators, which moves all secrets to a new key and says when the old one can go
- Values of a newer server are shown in words, and never take a page down
- Works in Chrome, Edge, Firefox and Safari. Safari was only tested with its engine, not with the app itself
- A guide from an empty installation to the first flow that a running service checks, and short explanations of the words
  that only Guardian uses
- Everything also works on a phone, where a flow is built in the outline
- With the keyboard, a new page goes on from its content, and the editor from the stages
- A review of all criteria of WCAG 2.2 A and AA, in [docs/accessibility.md](docs/accessibility.md)
- A question before the session ends, for people who read or need more time
- Light and dark themes
- A page that says so when Guardian does not accept the network of the browser
- A container image that runs without root and with a read-only file system, with a health check. It
  finds the real address of people behind a load balancer, and passes coding agents on to the server
