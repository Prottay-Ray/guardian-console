# Guardian console: product design

## Context

This document says how the console works and why. The console has to be the only way people configure Guardian: build flows visually, manage versions, publish, and administer services, credentials and users. It talks to `guardian-server` only.

This design is based on the implementation spec and on `guardian-server` branch `main` at commit `ae31ee9`. Where they differ, the server wins, because that is what the console will call.

The hard part is the builder. A Guardian flow is not a list of actions like a payment workflow. It is a state machine, where each stage must recognise a request, find the right run, check it, and pass context on. The design makes those four things visible instead of exposing a form of 14 database fields.

### Where the server differs from the spec

| Server behaviour                                                  | Effect on the console                                                                       |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Publication history is stored and listed                          | A flow has a "History" tab                                                                  |
| Password links use a URL fragment: `/set-password#user=…&token=…` | The page reads the fragment, then removes it from the address bar                           |
| Secrets are encrypted with a master key held by the server        | No secret-manager settings in the UI                                                        |
| Every graph update extends the editing session by 24 h            | The expiry countdown stays quiet until under 1 h is left                                    |
| Deleting a flow's only draft deletes the flow                     | A different confirmation text for that case                                                 |
| Finalizing ends the editing session                               | The user lands on the version page, with Publish as the next action                         |
| `/users` is for administrators only                               | Not used for names: responses say who did something by name, so that every role can read it |

## 1. Product principles

1. **The canvas explains the flow.** Someone who has never seen it can read the order, time limits, repeats and where the run is kept without opening a stage.
2. **The server decides what is valid.** The console never re-implements the validation rules, so the two cannot drift apart.
3. **Nothing is lost silently.** Autosave, conflicts, sign-out and expiry each have a designed recovery.
4. **Simple first, expression always available.** Common conditions are forms. The CEL expression is the only stored value, and the form is a view of it.
5. **Publishing is deliberate.** People see what changes before they publish, and Production asks once more.
6. **It is obvious what runs where.** Version, mode and state are always shown per environment, never as one state of the flow.

## 2. Screens and navigation

Left sidebar: Projects, Flows, Services, and for administrators Environments, Users and the Audit log. Below it is the account menu with the theme and the agent tokens, which are not in the sidebar because many people never use a coding agent. Projects are the home page, because they show at a glance what someone works on. Signing in and the Guardian sign above the sidebar lead there. Someone who only has single flows would find an empty list there, so for them the list of flows is home. On a phone the pages are behind a Menu button at the top. The editor is full screen without the sidebar.

| Route                                | Screen                                                                                  | Who                                                      |
| ------------------------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `/sign-in`                           | Single sign-on when the server offers it, otherwise email and password                  | Public                                                   |
| `/sign-in/done`                      | The end of the second tab in which people sign in or confirm at the identity provider   | Public                                                   |
| `/forgot-password`                   | Ask for an email with a link, when the server sends emails                              | Public                                                   |
| `/set-password`                      | Set or reset a password from a link, with a code if it was emailed                      | Public                                                   |
| `/projects`                          | The projects someone is in, and the first steps. New project                            | Everyone; creating needs Manager of any project          |
| `/projects/$projectId`               | Tabs: Flows, Services, People, Settings                                                 | Viewer; People and Settings need Manager                 |
| `/flows`                             | Flow list: search, filters and order are kept in the address. New flow                  | Everyone, with the flows they may see                    |
| `/flows/$flowId`                     | Tabs: Overview, Versions, History, People, Environments, Settings                       | Viewer; People needs Manager                             |
| `/flows/$flowId/versions/$versionId` | Read-only canvas and stage details, and trying it out                                   | Viewer                                                   |
| `/flows/$flowId/compare?from=&to=`   | Differences between two versions                                                        | Viewer                                                   |
| `/editor/$sessionId`                 | Flow builder                                                                            | Editor                                                   |
| `/services`, `/services/$serviceId`  | Service list; details, and credentials per environment                                  | Everyone; changes and credentials are for administrators |
| `/environments`                      | Environments with a detail drawer                                                       | Administrators                                           |
| `/master-keys`                       | Which keys encrypt the secrets of credentials, and moving all secrets to the active one | Administrators                                           |
| `/users`                             | User list with a detail drawer                                                          | Administrators                                           |
| `/audit`                             | Audit log with filters                                                                  | Administrators                                           |
| `/connect-agent`                     | A program asks to work as the coding agent of a person: allow it or not                 | Everyone                                                 |
| `/agent-tokens`                      | Tokens for coding agents: create, connect, revoke                                       | Everyone; those of others are for administrators         |
| `/account`                           | Profile, theme, change or reset password                                                | Everyone                                                 |

Words that only Guardian uses, such as stage, run and context, are explained in a few words where somebody meets them for the first time: at the first stage, in "Find the run" and in the settings of the flow.

Main journey: **New flow → choose the project and name it → builder → Save draft → Finalize → publish to Development → Staging → Production.** Going back uses the same publish dialog: every state in the history that does not run now has "Go back to this", with its version, mode and audiences filled in.

### Who can do what

An account is an administrator or a member. What a member can do depends on their access level on a project or on a single flow: Viewer, Editor or Manager. The server puts the caller's own level on every flow and project, and the console decides by that alone. Administrators are managers everywhere.

- Actions that someone cannot perform are hidden. Where people would look for one, a short text says who can: "Only managers can publish here."
- The server answers "not found" both for what does not exist and for what someone may not see. The page then names both reasons.
- Someone can have access to a flow but not to its project. They see the name of the project, without a link, and find the flow under "Shared with me".
- Someone without any access is told whom to ask, and which address to give them.

Every screen has designed loading, empty, error, forbidden and not-found states.

### From an empty installation to the first flow

Until a running service has a flow, the home page of an administrator shows four steps: add a service, connect it, build a flow, publish it to Development. Each is ticked off by what the server knows, so the guide goes away by itself. Publishing is not the end: as long as no instance has the flow, the step "Connect" is open again and names the service, because nothing is checked before that. The browser remembers when the guide was done or hidden, so it does not come back when a service stops one day. Only administrators see it, because the first two steps are theirs.

- Adding a service asks for its project right away, because a service without a project cannot be used. With one project, it is chosen already. The rotation grace period is not asked: it starts with the server's default and is on the page of the service.
- Whoever needs a service can get one on the spot: an empty project, its Services tab and the empty canvas offer an administrator to assign one or to add a new one. Others read there whom to ask.

### Screen details that matter

- **Flow list:** name, project, what runs in each environment, and the newest version (with a Draft badge and when it was last edited), all from one list request.
  - The server searches, filters and sorts, because a page of the list does not hold every flow. "Load more" adds the next page. A change of the search, a filter or the order starts at the first page again.
  - The most recently edited flows come first, because people mostly return to what they were working on. The headers of Name, Runs in and Newest change the order.
  - The search waits until the typing pauses. The current rows stay, dimmed, until the new ones arrive.
  - On a phone the filters are behind a button that counts those in use. The search stays visible.
  - One filter picks a project or "Shared with me". Another asks whether a flow runs, anywhere or in one environment.
  - The empty state offers New flow and Import, "Add a service first" when no service exists, or says whom to ask for access. It only appears without any filter. With one, the list says "No flow matches" and offers to clear the filters.
  - "Your unsaved flows" are those that were never saved as a draft, and changes to a deleted flow. They have no page, so they are only here. The newest three are shown, and "Show all 12" shows the rest. All of them would push the flows off the screen, and cost the keyboard two stops each. Where there is room, the buttons are beside the text, so that three of them take half the height. On a phone they are below it.
  - The search by name finds them too, also those that are not shown. It is above them, so that it stays in place while they change. The other filters leave them alone, because the server does not say more about them than the name.
  - Changes to a flow are only called changes to a deleted flow after the server has answered that this flow does not exist. That it is missing from the list proves nothing.
- **Flow page:** one primary action that depends on state: "Edit version 4" for a draft, "New version" when the newest is finalized, "Continue editing" when the user has an editing session with changes that are not in a draft. The server lists these sessions, so they can be continued from any browser. With several, the button opens the most recently changed one that can still be saved, and each of them has a notice where it can be opened or discarded. The notice of a stale session says that it can no longer be saved. When the flow was deleted, the notice is on the flow list.
- **Import of a flow:** beside every "New flow", on Flows, Projects and the page of a project, for a new flow, and in the menu of a flow for its next version. It takes what "Export as a file" gives, as a file or as pasted JSON, so a flow can move to another project or another installation, or come from a repository.
  - A file and pasted text are two ways at the top of the same dialog, with the same checks. Each keeps its content, its mistakes and the chosen services when somebody looks at the other.
  - The flow opens in the editor and nothing is saved, so people see what is in the file before anyone else does. Even a flow with problems can be imported, because the editor is where they are fixed.
  - The server reads the file. The console sends its text as it is, and shows every mistake with its place. It also does so while the project is still missing, so that people see everything at once. Choosing the project then keeps these mistakes.
  - Services have other names elsewhere. The dialog then asks for a service of the project for each name, all at once. The server does not tell whether a service with that name exists outside the project, so the dialog does not claim it either. Administrators see all services anyway. So when Guardian has one with that name, they can assign it to the project there, and it is chosen.
  - Unsaved changes of the same flow stay in a session of their own. The dialog says beforehand that only one of the two can be saved.
- **Overview of a flow:** the first tab, because somebody who gets a link to a flow wants to know what it does, where it runs in which mode, and whether something is about to change. The list of versions came first before, and answered none of these.
  - It draws one version: the one that runs in Production, otherwise in a staging environment, otherwise in Development. That is what most people meet. The newest one is drawn only when none runs, because with many versions it is often a draft that nobody uses yet. The line above the picture says which version it is and why.
  - "Where it runs" has every environment with its version and mode, and says in words what the mode does. It is only for reading, so that nobody switches a flow off while looking at it. "Change settings" leads to the tab where that is done, and is called "All settings" for those who can only read.
  - Below each setting, it says whether a version still waits there, how many of the connected instances have the one that runs, and whether it works there. See "A version waits, starts, and is then in use" and "Does it protect anything?".
  - "What comes next" has the versions after the one that is drawn, drafts too, with a link that compares it with the newest. Nothing newer is an answer as well, so it says so. When the finalized version that is drawn runs nowhere, the next step is to choose where, so there is a button for that.
  - The picture and the facts use the whole window, whatever is above them, and what does not fit scrolls inside. The version page and the comparison do the same. Title and tabs are as wide, so that nothing moves when the tab changes, and the other tabs keep the width at which a table is easy to read.
  - A long flow opens at its first stage, because the whole of it would be too small to read. The small map shows where that is, and a button shows everything. The comparison always shows everything, so that no change is out of sight.
  - Below 1024 px, the facts come first and the stages follow as a list. A canvas is hard to read there, and catches the finger that scrolls the page.
- **Environments tab:** one card per environment, in the order the server gives, with a row for each setting: whom it applies to, version, mode, on or off, and who changed it last. The columns line up between the cards. Change and Remove are buttons of their own and not in a menu, because they are what someone looks for in an incident. Switching a setting in Production asks first, and says that people in the middle of the flow lose their context. When the flow is enforcing, it names the gentler way: the mode Monitor. Whatever asks to switch a flow off leads straight to this tab. The cards appear together with the first answer about problems, or after two seconds without one: a problem that arrives later pushes the buttons down, and a click then lands on another one.
- **Settings tab:** name and description, moving to another project, archiving. A flow has to be off everywhere before it can be archived, so the page says where it still runs instead of offering a button that fails.
- **A version waits, starts, and is then in use.** The server starts a version once every connected instance has it and can use it, because a run must never meet an instance that does not know its version. Until then, new runs use what applied before. This is the normal case and usually takes 20 to 30 seconds, because an instance asks for new versions that often, so it has to look calm, and nobody should need a manual for it.
  - The words are the same everywhere: a version waits, has started, and is in use. The mode belongs to the version and waits with it, also when only the mode changes. So nothing says that a flow blocks requests before that is true.
  - `VersionStart` says it in the publish dialog, the overview and the Environments tab: for how many of how many instances the version waits, what new runs use meanwhile, and that it starts by itself. It follows the version without a reload. Whoever opens the page later only reads the date, because it is no news then.
  - "Started" and "in use" are two steps, because an instance learns about the start with its next question to the server, up to 30 seconds later. Somebody once read "started", tried a request at once, saw nothing blocked and looked for a mistake that was not there. So the box says that the instances now switch, how many have, how long that takes, and that a request is only worth trying afterwards. It turns green only when every connected instance has confirmed it, which it does with one more question, so the console can be later than the truth and never earlier. An answer from before the change does not count.
  - The dialog after publishing says the same, so that nobody closes it too early. A change of only the mode applies without waiting, but the instances still have to switch to it, so it has the same box with "is changed". The time of the start stays the same then, so the page behind the dialog knows it too and uses the same words.
  - When instances still have not switched after 90 seconds, the box turns amber and says where to look. When no instance is connected, one cannot use the version, or nobody knows, it says that and is not green either.
  - It turns amber when waiting alone may not help: when the server calls it late, after 5 minutes, or at once when an instance says that it cannot use the version. Then it names the service, the number of instances, the reason and what to do, and offers "Start anyway" and "Cancel", each with a sentence about what happens to users. Both ask once more. Before that there are no buttons, because they would make the normal case look like a decision.
  - Only who may publish there has the buttons. Everybody else reads who can.
  - Cancelling goes back to the version from before, but not always at once. After a long time no instance may have that version any more, so it waits like any other. The question before cancelling says so when that version does not run now, and the message afterwards says that it waits. When one of its services is switched off or no longer in the project, nothing is cancelled. The dialog then stays open, with the stages, the reason and what to do.
  - When a setting for some audiences is extended to the whole environment, these audiences go on with their version until the new one starts, and everybody else has none. Each place that shows the version of now says whom it is for, so that nobody believes that it runs for all. Until the start, the environment cannot be protected, and the reason there says what to wait for.
  - After the server or its Redis was away, the server listens for up to 90 seconds before it starts anything. The console says so and shows no numbers, because they would be wrong. When the console gets no answer at all, as while Redis is away, it says that too, and has neither numbers nor buttons.
  - An instance that goes away while a version waits does not hold it up. The console names how many went away, because one that still runs keeps its users on what ran before. Without any connected instance, a version starts at once, and the dialog says that there was nobody to wait for.
  - Where the flow is off, nobody waits for a start, so there is only a quiet line that the version has not started yet. In an archived flow nothing starts, and the line says that the version goes on waiting once somebody restores the flow. Nothing there says how many instances have it, because an archived flow brings nothing new to them.
  - Lists, versions and the page of a service have room for one word: "waits", and "still waits" in amber when it is late. Where a version already runs, both are there: `v1 Monitor → v2 Enforce waits`. Waiting is never counted as a problem.
  - The page asks again every 5 seconds while a version waits, and every 15 once it is late, because that can take hours. Like all of this, it stops while the page is not visible, and after 10 minutes without use.
- **Does it protect anything?** A flow must never look healthy while it protects nothing, because nobody would look for the reason. The running services report what they can do, and every place that shows a running version says the same: the overview, the Environments tab, the list of flows, the page of a service, and the dialog before and after publishing.
  - What the mode does, such as "Guardian blocks requests that break the flow", is only claimed when the version has started, every service is connected, every instance has the version and reported, none has a problem, and every stage has had a request. The last one is needed because only applications with the usual controllers of Spring MVC can report that a stage fits nothing in them. In all others the mistake stays silent, so the console never concludes that every stage has a handler.
  - A problem is red and says what does not work, at which stage, in how many instances, and what to do. It is written for somebody who was woken up by it. The text knows the mode, because missing storage blocks requests only with Enforce.
  - A version that a service cannot use has three cases, because they need different haste. When all instances go on with an older version, it is amber: users notice nothing, but the change has no effect yet. When an instance has no older one, Enforce answers with 503. That is the loudest of all and begins with "Users are blocked now", as it does when storage is missing. While the version still waits, nobody is blocked, so it says that users notice nothing. The first advice is the mode Monitor, and the update of the SDK comes second. When nobody knows, it is red and names both. The list of flows tells the same three apart in one line, amber only when all go on with an older version.
  - A service whose SDK is too old to read a setting goes on with the last one that it could read. It is amber, but the text says that no change in the console reaches it, not even Monitor or switching the flow off, and names the property that helps in an emergency. This is the only problem that shows for a flow that is off, because whoever switched it off believes that it is over. When there is no earlier setting, nothing is checked there, which is red. The list and the picture say "not up to date" for an older version and an older setting.
  - A service can decide in its own configuration that it only monitors a flow. A flow in Enforce is then not protected there, so its page, the stages of that service, the list, the page of the service and the dialog before publishing say so. It is amber and never called a problem, because somebody decided it. While a service only monitors a flow, nothing says that its requests are blocked.
  - No connected instance, and an instance that does not report, are amber. The second one says that nothing is known, and not that something is wrong.
  - A stage without a request yet is grey. It may be a mistake in the path, or simply a quiet night, so it is told and not reported as a problem. A request of before counts no more once the service or the request of a stage has changed, because it says nothing about the new one. Runs in the older version do not count either, so a changed stage can stay without a request for a while after publishing. An instance reports a first request with its next refresh, or within 5 minutes when it has reported the stage before. The page of the flow and the review before publishing say so, because whoever has just tried it would look for a mistake that is not there. While the version still waits, they say that the first request can only come once it has started, and the picture marks no stage as without a request. The page of the flow asks the server again by itself: every 5 seconds until all instances have the version, every 10 while something does not work or had no request, and every 30 afterwards. It stops while the page is not visible, and after 10 minutes without use. A list only has room for "No request yet".
  - The picture marks only stages that do not work, are not connected or had no request. One that works has no mark, so that a mark means something. The settings of a stage are the place for the whole text.
  - The editor marks a stage that does not work where the flow runs, and its settings say where and what to do. Without it, "No problems" would hide what the page of the flow has just said. It is amber and never stops finalizing, because the draft may be right and the service wrong. It goes away when the request or the service of the stage changes, because then nobody knows yet.
  - The list of flows and the page of a project have one short line for each environment. It comes with the list, so nothing moves afterwards, and it adds up all settings there. A problem is red, and a flow that works has no line. When the server could not find out, a quiet line says that nothing is known, because it is the same for every flow and nobody can correct it there.
  - The page of a service still asks for each flow when its row is seen, because the summary of the list is about all services of a flow and not about this one.
  - Before publishing, the dialog tells what is known from the instances that would get the version, and from the places where it runs already. It never prevents publishing: the way out of an incident can be a version that is not perfect.
- **Changing the mode** says in one sentence whose runs have to start again. From Monitor to Enforce, these are the users whose run has already broken the flow. After "No checks", nothing was checked, so it is everybody in the middle of the flow, and the dialog advises Monitor first. The same is true where nothing ran before, or the flow was off: whoever is in the middle of the process has no run and is blocked at the next step. So the dialog says that too, and prevents nothing.
- **The ID of a version:** a version has an ID of its own, because numbers can come back after a database was restored. The log of a service has it only when the service cannot use the version or does not have it. A line about a request names the flow and its ID instead, such as `Flow "Order" (ID 1)`, so the page of a version says both beside the ID. The list of versions shows it too, so the search of the browser finds it.
- **Going back to an earlier version** is not held up by rules that are newer than it. The server refuses only what could not work, such as a service that is gone, and the dialog shows its reason.
- **Compare:** a summary sentence, then changes per stage with old and new values, plus a canvas with added, removed and changed stages marked. Stages that only moved are folded into one line.
- **Publish dialog:** version, environment, whole environment or some audiences, mode and comment, and what this changes compared with the current setting.
  - It says when the version does the same as the one that runs there, and the question before finalizing says when nothing has changed since the version before. Both let people go on. Somebody once missed that a change had not been made, and nothing told them.
  - When it was opened to change a setting and the version stays the same, it says "Apply" and "changed" and not "Publish". Whoever switches a flow to Monitor at night should not wonder what else goes live.
  - When another flow already checks one of the requests there, the dialog says which request, which flow of which project, in which mode, what happens to the users of both, and whom to ask. Each flow checks alone, so users would need a run of both. Somebody once enforced a flow with a request of another team, and every order was blocked a minute later. It is red when both would enforce, and never an obstacle, because it can be meant. It stands right below the mode, like everything that is known about the version there, because at the end of the form nobody on a phone would see it before publishing. The server names no flow to somebody who may not see the service, so the text then sends them to an administrator.
  - It suggests the first environment that does not run the version yet. After publishing it offers the next one.
  - It says beforehand that the version waits until all connected instances have it and then starts by itself. When another version still waits there, it says that this one will never start, and compares with what runs now.
  - A finalized version has "Export as a file" in its menu, for viewers too, because it changes nothing. A small dialog says what it is good for and where the tests of an application expect it, and has room for the reason when an old version has two stages with the same name. The bytes are saved as the server sends them, so that a pull request only shows real changes.
  - After publishing, the dialog stays open and shows how the version waits, starts and comes into use. The overview and the Environments tab show the same, so nobody has to wait there. While no instance is connected, "Connect" with the name of the service is the main button for an administrator, because a flow that runs everywhere and checks nothing helps nobody.
  - Production looks different, takes no audiences, and shows a summary to confirm. The summary also says what people would otherwise look up on three pages: whether the services of this version are connected there, where else it runs or ran, and, before it enforces, whether it was in Monitor there. These are facts and not one more confirmation. An amber mark is the only emphasis. Starting to enforce gets a warning that requests can now be blocked.
  - Publishing to a target that already has a setting changes that setting. People do not have to know whether one exists.
  - When someone else was faster, the dialog stays open with everything that was entered, and says who changed what. An audience that belongs to another setting is named, with a button to change that setting instead.
- **People:** a manager finds accounts by name or email and gives them a level, which applies at once. Below the people who were added there, a second list shows who else has access and why: through the project, or as an administrator. The two are apart because only the first can be changed there. Someone in both is in both lists, and the second one shows the access that counts.
- **Projects:** the list says how many flows, services and people each one has, and when something last happened in it. A project assigns the services that its flows may use. When flows still use one that should be removed, the dialog links to them.
- **Environments:** only staging environments can be added, renamed, switched off and deleted. Development and Production always exist. A staging environment can be protected like Production: then only managers and administrators change what runs there, agents never do, and there are no settings for audiences. The console asks whether an environment is protected and never for its type.
- **The page of a service** has the tabs Connection, Flows and Settings, because people come to connect a service, to find out who can block it, or, rarely, to change it. The tab _Flows_ says without opening it when a flow does not work at this service, or else how many can block its requests. The number of problems comes from at most 20 places where the list of flows reports one, so that an old SDK that breaks every flow does not cause hundreds of requests.
- **Connection:** one card for each environment, because each has its own credentials and networks. Each card has the same two parts, _Credential_ and _Allowed networks_, with the state and a button that names the next action. Without a credential, creating one is the main action. Members see the same cards, and that administrators do this.
- **Credentials:** create, set up the SDK, rotate (shows the grace period before confirming). Revoke is in a menu, because it can stop a service and is rarely what somebody wants who looks for _Rotate_. Ended credentials show on request. A Retiring credential past its end date is shown as Expired, because the server keeps the status as RETIRING.
- **Is it connected?** Each environment on the page of a service says so in its first line, for everybody, with the time when the service was last seen. The list of services says where each one is connected, because that is the first question about a service. A badge is only for a service that is switched off. The server remembers a connection for 30 days, so "Never connected" only appears where everything that could connect is younger than that. Administrators can open the list of instances, with their addresses. Members see no addresses, because those describe the network of the company.
- **Allowed networks:** next to the credential of each environment, because they limit who can use it. An empty list allows every network, and says so. The text speaks of IP addresses and ranges, because people look for "IP" and "allowlist". Networks are listed on the page, not only counted.
  - A wrong list shuts out a running service, so a second step says who can and can no longer connect. It compares the connected instances with the new list and names the addresses that it would lock out. That needs a confirmation. When everybody can still connect, it says so and needs none. When nothing is connected, only a person can know, so someone has to confirm that they checked the addresses.
  - The console compares addresses itself, because the question comes before anything is saved. The server still decides.
  - The dialog says that Guardian sees the address of a load balancer or NAT. While instances are connected, it also shows the addresses that they come from, because hardly anybody knows them.
  - Wrong entries get the message of the server beside them. If someone else changed the list, nothing is overwritten.
- **Who uses a service:** its page answers "who can block my service, and whom do I ask?", because whoever runs a service asks exactly this at night.
  - It lists every flow that uses the service, with its project and where it runs in which mode, also those that the reader cannot open. That is no secret, because the log of the service names them already. Those have no link and no version, but up to three managers of the project to ask, or an administrator when there is none.
  - Flows in Enforce come first, and those in a protected environment before all others. Many teams can use one service, so with more than ten flows, those that are not in Enforce are folded, and a filter finds a flow by name, project or the ID that the log says.
  - A flow in Enforce that this service only monitors does not count among those that can block, also when the reader cannot open it. It stands behind them and is never folded, because somebody has to remember to end it. The server says it as soon as one instance does, so for a flow that the reader can open, the row also says how many instances do.
  - It is one table and not a list for each project, because the mode matters more than the project.
  - One sentence says what the team can do without asking anybody: a property of the SDK sets single flows to Monitor for this service only. The ID that it needs stands below the name of each flow. The name of the environment variable is there too, because nobody would guess it. Whoever runs a service can always let its requests through, but never changes the flow for others, so the sentence says that other services still enforce it.
- **Assigning services** to a project is for administrators, because their instances then get the flows of that project. Everybody else sees which services there are and whom to ask. Several can be assigned at once. The server takes one at a time, so when some fail, the dialog says which and why, and only those stay chosen to try again.
- **Taking a service away** while a running version still needs it asks once more, and names the flows and environments. "Remove anyway" and "Deactivate anyway" exist, because a service can be gone for good.
- **Deactivating a service:** when active flows still use it, the dialog lists them with links, so people know what to change first.
- **Connecting a service:** a new credential opens a dialog with everything to paste into the service: the dependency, the settings as properties, YAML or environment variables, the secret, and the key for the cookies. "Configuration" shows the same again later, without the secret.
  - The secret is only ever shown as an environment variable. Spring reads the variable by itself, so the lines for a file do not mention it, and all of them can be committed. It is there twice: alone, for the place where a team keeps its secrets, and as a line with `export` that works when it is pasted into a terminal. Each says what it is for, because the secret alone in a terminal is only an unknown command.
  - Services share the key that encrypts client-side runs, and guardian-server must not know it. The console therefore shows the command that creates one, and does not create one itself.
  - The address of guardian-server is filled in when the server knows it. Otherwise the console asks for it, and the browser remembers it.
  - A line between the text and the buttons waits for the service and turns to "Connected" by itself. It does not scroll away, because nobody saw it at the end of the long text. It only counts instances that use this credential. After a rotation, it therefore also says when the old secret is not needed any more.
  - It says that all services of a flow must be reachable under one host name, because a browser sends the cookies only there. People would otherwise learn that after deploying.
  - It says what server-side storage needs, which is a Redis that the services share. This is the one place in the console where somebody sets it up, so it has its name here.
  - The version of the SDK is the one of the console, because both are released together.
- **One-time secret and password link:** shown once, with copy buttons and an "I have stored it" confirmation beside "Done", because nobody finds a box below a long text that a disabled button waits for. Held only in component state, never in the query cache, storage or logs.
- **Users:** adding a user leads straight to their setup link, and says that a member sees nothing until someone adds them to a project or flow. Changing your own email address, role or status warns that it signs you out. The last-administrator error is explained in place.

- **Email address of an account:** only administrators change it, in the drawer. The account page shows it and says who can, because the address is where password links go.
  - Before saving, the drawer says what ends: the sessions, the agent tokens and the open password links. The password stays.
  - Somebody who was only invited has nothing but a link, and that ends too. So a dialog offers the new one directly after the change.
  - A linked account has no field, because its address follows the identity provider. The drawer says so in its place.
  - When a stranger already accepted an invitation that went to a wrong address, a new address does not help, because the stranger knows the password. Deactivate that account, and invite the person again.

### Master keys

guardian-server encrypts the secrets of all credentials with a master key, which operators set in its configuration. Replacing that key takes them years apart, if they ever do it.

- **It is out of the way.** Only administrators see it, as a quiet link below the list of services, because services own the secrets. A place in the sidebar would make everybody else wonder what it is.
- **The usual case is one key and "There is nothing to do."** The first sentence of the page says what it is for.
- **Every status says what it means and what follows**, such as whether an old key can be removed yet, and that a copy of it is needed for as long as there are backups from before.
- **"Move all secrets to the active key" is only there while an old key is still used.** It needs a recent confirmation, as every sensitive change does.
- Only the ID of a key is ever shown. The console never gets the key itself.

### The audit log

It is written for an auditor who has never seen Guardian, and for an administrator who asks what happened last night.

- Every entry is a sentence, such as "Asha Admin gave Vera Viewer Editor access to the flow Checkout". Below it is what the sentence leaves open, such as the old and the new role. No code of the server appears, with one exception: an entry that this console does not know yet, because the server is newer, says so and shows the exact action and every changed field as the server names them. An auditor must never lose the log because of one entry.
- The sentence begins with the name of the person, never with "You", because entries end up in reports and tickets. What a coding agent did names the agent and the person, such as "The coding agent Claude on my laptop of Asha Admin", because one person can have several. What Guardian did by itself begins with "Guardian", and what the identity provider changed about a user with "Single sign-on".
- Names lead to the flow, project, service or user. Something deleted appears with its last name and has no link. The server says for each entry whether the thing still exists.
- The name of a coding agent leads to its token, and the token leads to everything that the agent did.
- An entry about a version or about what runs somewhere names the number of the version.
- The filters are who, what, about which flow, service or project, where and when. "What" has six groups in the words of the console instead of the 44 actions of the server.
- "Who" finds what someone did and also what was done to their account and access, because that is what "everything about this person" means. The server answers these two separately, so the console asks twice and merges the pages in the order of their time.
- The pages of a user, a service and a project, and the history of a flow, lead to their entries. The filter is in the address, so an auditor can be sent a link.
- Times have seconds. The days of the filter name the time zone that counts, with the same short name as the times.

### Coding agents

Someone can let a coding agent, such as Claude Code, work in Guardian for them. It gets a token of its own, and the server decides what a token can do. The page has to answer three questions: what can the agent do, how is it connected, and how is it stopped.

- **The page says what an agent can never do,** also before anybody creates a token. It does not promise more than the server keeps: an agent that may write can also publish, except to Production and other protected environments.
- **The safest choice comes first.** A new token can only read, reaches only what somebody chose, and works for 30 days. The choice is between whole projects, with the flows they get later, and single flows, because many people only have those. "All my flows, also later ones" comes second and says what it includes. It also covers single flows in projects that the person is not in, so its name speaks of flows.
- **Reaching everything is always a decision.** To the server, a request that names no project and no flow means everything. So the console never sends one by accident: without a choice, "Create token" and "Allow" are not available and say why. Nothing turns into "all" by itself, neither for somebody without any access nor when what was chosen is deleted meanwhile. Only when there is a single thing to choose, it is chosen already.
- **One list has the flows below their projects.** Choosing a project means all its flows, also later ones, and says so. Its flows then show as included and cannot be changed, so that nobody believes that one is left out. Flows that were chosen one by one before are not needed any more and go. Somebody who opens a project can choose single flows, and a project to which the reader has no access itself has only those.
- **What is chosen stays in sight** beside the list, also while a search hides it, and can be removed there. One search finds projects and flows. The list shows at most 50 projects, because nobody reads further, and the keyboard can skip it.
- **Reading the audit log is a choice of its own, for administrators only.** It is off, and independent of whether the agent can write, because both are about different risks. The form is where it stands in both ways to get a token, also when a program asked for reading only. Others do not see it, because the server would refuse it.
  - The text says first what matters most to the person who agrees: the entries have the names of people and the addresses they worked from, and the agent and whoever runs its model receive these. About email addresses, it only says that Guardian adds no email addresses, and not that there is never one: when the identity provider sends no name, Guardian uses the email address as the name of the person.
  - The list of tokens and the entry about a new token say which ones have it. A token never gets it later.
- **The list of tokens names what each one reaches,** and never what its reader cannot open. There it says "A flow that you cannot open". When everything that was chosen has been deleted, it says that the token reaches nothing.
- **The secret is shown once,** beside the steps for Claude Code, Codex, Cursor and any other agent. It is only in component state, and the mutation that brings it is not cached.
- **No command contains the token,** because the shell keeps a history. The commands ask for it without showing it. Claude Code then keeps it in its own configuration in the home folder. Codex and Cursor read it from an environment variable, which a file fills that only its owner can read. Nothing that belongs into a repository has the token in it.
- **The commands come from the documentation of each agent.** `connect-texts.ts` names the pages and the day. Check them again when an agent changes how it is configured.
- **"Connected" appears by itself** once the agent has used the token. A first sentence to try comes with it, which fits what the token may do.
- **Tokens that never work again are behind a button.** The others say why they do not work at the moment. A token rests when its person has not signed in for 7 days, and the next sign-in wakes it up.
- **Revoking asks first and applies at once.** Administrators also see and revoke the tokens of everybody.
- Only administrators have the link _Changes_ from a token to what the agent did, because only they can read the audit log. The log has only changes, so an agent that only reads has no entry. The page then says so, and when the agent was last used, because an empty list looked broken.
- **An agent can also sign in with the browser.** This is the first choice on the page, because nobody has to copy a secret. The token remains for agents without a browser, and for those that return to an application, such as Cursor. The program opens Guardian, and `/connect-agent` asks the person.
  - The page is there to be refused. A website or a program that somebody was talked into could have opened it, so it says where the access goes, with which account, and to go on only after having started this oneself.
  - The name of a program is only what it calls itself, and it stands in quotation marks. Everybody can call a program Claude Code, so nothing on the page sounds as if Guardian knew it. The list of tokens and the audit log say the same.
  - The form is that of a new token and begins with the least: reading only, and nothing chosen when there are several projects or flows. A program that asks for reading only gets no choice of more.
  - "Allow" and "Do not allow" stay at the bottom of the window, because the choice above them can be long, and the reason stands there when nothing can be allowed yet. Only a very low window, or one that is zoomed in, needs the space for the form.
  - Nothing is allowed by itself, not even for a program that was allowed before, and the focus is never on "Allow". No other page can show this one in a frame.
  - The answer has a code for the program. The console sends the browser there and keeps it nowhere. It follows only `http` and `https`, because another address could run code or open an application.
  - Why a program cannot ask is for everybody to read, also without an account. The text belongs to the console, and an unknown reason counts as a mistake of the program, so a link cannot put words on the page.
- **Guardian can end a token itself,** when somebody used a part of it twice. The list and the audit log say why, because the person did not do it.
- When the server has agents switched off, the page says so, and tells administrators which variable switches them on.
- **What an agent did is never "You".** The lists of versions, settings and publications, what comes next and a conflict while publishing name the agent and its person, in the words of the audit log. Otherwise people would wonder when they did that.

### Single sign-on

An operator can connect Guardian to an identity provider, such as Okta or Keycloak. `GET /auth/options` then names it, and the console uses that name everywhere.

- **The provider is the main way in.** The form for a password is behind a quiet link, because only a few accounts still have one. The page waits up to half a second for the server to say which way it is, so that it does not change under somebody who types. Without an answer, the form works as before.
- **Every error says what to do next.** The provider or the server sends people back to `/sign-in?error=…`. Someone who is still signed in then sees that, and the way back.
- **An outage gets a page as well.** The browser itself opens `/api/v1/auth/sso`, so the 503 of a server without its database or Redis would be shown as raw JSON. The nginx image sends the browser to `/sign-in?error=DEPENDENCY_UNAVAILABLE` instead, also when the server does not answer at all. The page says that nothing is wrong with the account, and "Try again" leads to where someone wanted to go. After the way back from the provider, nobody knows whether this is the second tab, so the first one is told too.
- **The address where people go after signing in** comes from the link, so the console accepts only its own paths there.
- **Confirming opens a second tab.** A sensitive change needs a recent sign-in, and the provider can only show its own page. If the console itself went there, everything entered would be gone, or would have to be stored in the browser, where a secret must never be. So the page with the work stays, and the second tab tells it through a `BroadcastChannel` when it is done, and closes. Then the person chooses "Continue". Nothing changes by itself.
- **A session that ends while someone works** is renewed the same way, so a flow in the editor stays as it is.
- **An emergency account** is an administrator who signs in with a password when the provider is down. The page of users warns while there is none. The choice is only there with single sign-on, because it means nothing without it.
- **Who is an administrator** can be up to a group of the provider. The console then shows the role without a choice, except for emergency accounts, which the provider does not know.
- Someone who is added gets no link and no email. The dialog gives the administrator the address of the console to pass on.

### Password links with and without email

Email is optional on the server. `GET /auth/options` says whether it is on. Without it, or without an answer, the console works as if email did not exist, and signing in never waits for that answer.

|                 | Email is off                                        | Email is on                                                                      |
| --------------- | --------------------------------------------------- | -------------------------------------------------------------------------------- |
| Forgot password | The sign-in page says to ask an administrator       | "Forgot password?" on the sign-in page, and "Reset password" on the account page |
| Add a user      | "Create setup link" shows a link once, to pass on   | The server has emailed a link and a code already                                 |
| User drawer     | "Create setup link" or "Create password reset link" | "Email setup link" or "Email reset link"                                         |
| Set a password  | The link is enough                                  | Also asks for the one-time code of the email                                     |
| Unusable link   | Says to ask an administrator                        | "Request a new link"                                                             |

- When an email cannot be sent, the administrator gets a link to pass on after all, and reads that the log of the server has the reason. Such a link needs no code, so the page asks for one only when the server says so.
- After asking for a link, the page says the same for every address. It must not reveal who has an account.
- The address typed at sign-in is taken along in memory, not in the URL.
- A wrong code keeps the passwords that were typed. After five of them the link is cancelled.

## 3. Flow builder

### Layout

- **Top bar:** the Guardian sign, which leads home, the flow name, which leads to the page of the flow, version and state, save state, problem count, Try it out, Save draft, Finalize. On a phone it takes three rows, so that most of the screen is left for the stages.
- **Left panel (collapsible):** the active services of the project, with a filter once there are many. Dragging one onto the canvas creates a stage that already has its service, which the server requires before a draft can be saved. The account menu is below, as on every other screen.
- **Canvas:** top to bottom, so branches spread sideways and time labels fit on the connectors.
- **Right panel (collapsible):** settings of the selected stage, or of the flow when nothing is selected. While it is hidden, adding a stage leaves it hidden, and a problem that points at a setting brings it back.
- **Problems drawer (bottom):** each entry selects the stage and focuses the exact field. The problem marker on a stage opens it with the problems of that stage alone, and "Show all" leads back to the whole flow.

### Reading the canvas

- **Stage card:** name, `POST /payments` with the number of further conditions, service, which can be changed right there, Start or End label, one line with what is special about the stage ("By lookup", "Checks amount = price" or "2 checks", and nothing for a plain step), problem marker, and a seal when the stage counts exactly once (the shield belongs to Enforce). Start and End are derived from the connectors, never set by hand.
- **Connector label:** the time window, for example "after 10 s, within 30 min". It combines the next stage's delay with the previous stage's TTL, which is the limit that really applies.
- **The view stays where it is.** Settings that open beside the canvas do not move it. When the window itself becomes wider or narrower, such as when a phone turns, the middle stays in the middle, so that the flow never ends up outside.
- **Connector style:** dashed teal when the run is kept client-side, solid violet when it is kept server-side. Line style and legend mean colour is never the only signal. The legend is below the canvas and not on it, where it would hide stages in a small window.
- **Loop on a stage:** repetition, labelled "1 to 3 times".

### Stage settings: four questions

| Section               | Covers                                                   | Default form                                                                                                      |
| --------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Match the request** | `requestMatcher`                                         | Method, path and further conditions; `/bookings/{}` becomes an anchored `matches()` pattern                       |
| **Find the run**      | `resolutionPolicy`, `lookupParams`                       | "Sent by the client", "Found by lookup", or both. Lookup lists the index groups that previous stages offer        |
| **Check it**          | delays, repeats, `requestValidator`, `responseValidator` | Durations with units, comparison rows, what counts without a check                                                |
| **Keep the run**      | storage, TTL, context keys, `indexParams`                | Client-side or server-side with what each makes certain, duration, keep all context / only these fields / nothing |

- Each expression field has **Form** and **Expression** modes. The form opens only for expressions it can write back exactly; anything else opens as an expression, so switching never rewrites user code. The expression takes up the place of the form, so nothing below it moves.
- **An empty setting says what holds without it.** Without a latest time, a stage has as long as the stage before keeps the run, so the setting names that time and that stage. Without a response check, every status below 400 counts. With one, the check alone decides, so an error status can count too, and the box for the status says so as long as it is empty. The first condition ticks this box, because otherwise it would silently let errors count.
- **What is half entered is a problem, and never disappears.** "No problems" has to be true, because a flow with a missing check protects less than its author believes. So a row that is not finished is stored like any other, with its unfinished part as `<"text">`. No CEL expression can contain that, so the server refuses the flow until somebody finishes or removes the row, also for a coding agent. Nothing has to be remembered beside the flow: undo, drafts, a reload and other browsers have the row as it was typed.
  - The form never keeps the last finished version in use instead. It did once, and people finalized checks that they had cleared.
  - An unfinished part is marked even when CEL could read it. `2026-01-01` without quotes would be a subtraction, and the check would never be true.
  - "Only these" without a field is stored as a list with an empty name, which the server refuses as well. An empty list would mean "nothing". The server does not store such a list in a draft either.
  - While somebody works in a row, it says quietly what it needs. After leaving it, that is red.
  - A number field does not take what is not a number. The browser calls "30-" empty, which would remove a limit without a word.
- **A changing part of the path** is offered to a check by its place, such as "Check /trips/{}", and is written as `request.segments[1]`. Somebody can put any ID there, so a stage after the first one says quietly when nothing compares it with the run. A part of a path is a text and never equals a number, so the form writes `string(context.tripId)` and shows only `context.tripId`.
- **Conditions of a request** tell apart requests that share a method and path, by a query parameter, header, cookie or body field.
  - Reading a value that a request does not have is an error in CEL, and Guardian does not let a request pass on an error. So the form first asks whether the value is there. `request.query["type"] == "card"` alone would fail for every request without `type`, instead of saying that it is not this stage.
  - The path has no conditions of its own. A fixed value is simply written into the path, and `{}` stands for a part that changes. People write what they know from their framework, so a whole segment such as `:id`, `*`, `<id>` or `{id}` means the same, and the text below the field says what it understood, with an example. What stands for several segments or none, such as `**`, is refused. Before, `:id` was taken as it stands: no real request fitted, and the flow looked protected.
  - A stored path that has such a part as it stands is never changed by opening it. The field says that real requests pass, the server refuses to finalize it, and a button lets any value fit. A rule for that part needs an expression, such as `request.path.matches("^/payments/(card|bank)$")`. The server warns about a part that only fits digits, because an application can also read a number from `+7`, and such a request would not be checked.
  - "Is not" is the exact opposite of "equals", and also covers a request without the value. Two stages can then share one path without a gap between them.
  - The server has no field for cookies, so a cookie is found in `request.headers["cookie"]`. This relies on the SDK passing header names in lower case and the `Cookie` header as text.
- The expression editor completes only the variables allowed for that field (for example, no `response` in a request check) and enforces the 4,096-character limit.
- **Lookup pairing** is the feature that should stand out. Lookups fail when group names or value counts differ between stages. The form offers the earlier stage's groups directly and shows "Finds the runs that Initiate payment made findable".

### Where the run is kept, and what counts once

The storage of a stage decides where the whole run is until the next stage, not only its context. It also decides what is certain, and that is what people need to know.

- Client-side, the client of the user keeps the run, encrypted, and the services store nothing. Nobody can skip a stage or change the run, but an older state can be sent again until it expires. So a stage can be repeated. Server-side, a store of the protected services keeps the run, never guardian-server, and every step counts once. A stage counts exactly once when the run is kept server-side **before or after** it.
- The two choices say this where they are chosen. Below them, one sentence says what it means for this stage. If the stage can be repeated, it names the stages where server-side storage would change that. A last stage keeps nothing, so it has only a switch, "Count exactly once". With it, the services remember that the stage happened.
- It is an explanation and not a warning, because client-side is right for many steps. The server warns only when somebody raised the limit of repetitions on a stage that is kept client-side, because nothing there can hold that limit. Nothing is said while a storage is not chosen yet, and the first stage only says that each request starts a new run.
- Every request to the first stage starts a run, and often nobody has signed in there. Server-side, anyone could fill the store with runs. So that choice says this at the first stage, before the server warns about it. It stays possible, because some flows start behind a sign-in.
- Client-side, a run is kept for at most 24 hours, so that an old or stolen state ends for certain. The settings offer no longer units there and say why. Choosing client-side for a stage with a longer time shortens it, with an offer to undo. Server-side, the limit is 30 days, because every run ends then.
- A stage that finds its run by lookup never keeps it client-side, because whoever sends the request would get the run. The settings do not offer that there and say why. Choosing the lookup for such a stage moves its run to server-side, with an offer to undo. A flow from before shows the problem with a button that fixes it.
- A run is found by a value from its context. The settings say which value is good for this: new for every run and hard to guess, because two runs with the same value are both not found.
- Two flows can have the same request. Without anything else, each of them checks it, and one without a run blocks it. The settings of the flow first name the better way, a condition that tells the requests apart. Then they offer to share the request, and say the price: it is only as safe as the weaker one of the two flows.
- When several stages lead to one, it counts exactly once only if each way does.
- The canvas marks only the stages that count exactly once, and the legend explains the sign. The outline and the version page say it in words.
- A comparison names the stages that began or stopped to count exactly once, because the change that caused it can be at the stage before. Its canvas has no such marks, since it draws two versions on top of each other.

### Building interactions

- Add: "Add stage" on the canvas, a double-click on an empty place, a service dragged onto it, "+" below a stage (creates and connects), or "+" on a connector (inserts between). The canvas asks for the service only when there is more than one.
- Connect: drag from a handle to another stage, or choose "Goes to" in the stage settings. Dragging to an empty place adds a stage there.
- Rename: click the name on the selected stage. The first click only selects, so that Delete and the other shortcuts work on the stage.
- Repeat: one switch creates the self-connector **and** raises `repeatMax` together. The server rejects either one alone. It is unavailable on Start and End, with the reason shown.
- Delete: the bin on the stage, or the Delete key. It removes the stage and its connectors, reconnects nothing, and offers Undo.
- A stage that gets its first successor keeps the run client-side for 30 minutes, until someone chooses otherwise. Without this, every new connector would begin with two problems. The default goes away again with the last successor.
- A stage that becomes an End keeps storage values that someone chose until the user accepts "Clear storage settings". They are never dropped silently.
- Undo and redo, multi-select, copy and paste (new stage keys), Tidy up, minimap, zoom to fit, `Cmd/Ctrl+K` command menu.
- **Outline view:** the same flow as an editable list, so it can be built entirely by keyboard or screen reader.
- Below 1024 px wide the editor starts in the outline, with the settings below it. A canvas with settings beside it does not fit there. It was read-only at first, but someone who enlarges the page to 200 % has such a window too, and must be able to build a flow. All screens work down to 320 px.
- Enter on a stage in the outline leads to its settings, and Escape leads back. Without that, each stage would cost a walk through the whole page.
- The selected stages have buttons that move them, for people who cannot drag.
- Where the columns of a table do not fit, each row becomes a block with one line for each cell. Nothing is cut off, so no button can be missed.

### Saving, conflicts and recovery

The UI keeps two ideas apart: the **working copy** (autosaved, temporary) and the **draft** (saved by the user, permanent).

| Situation                            | Behaviour                                                                                                                                                                                                                                                        |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editing                              | Changes go to `PUT /graph` after a short pause, one request at a time, always with the latest `editRevision`. The response updates the revision but never overwrites newer local edits                                                                           |
| Save or Finalize                     | Waits for the pending update first, then sends that revision                                                                                                                                                                                                     |
| Lost response, then `STALE_EDIT`     | Fetch the session. If it holds exactly what was sent, adopt its revision and carry on                                                                                                                                                                            |
| `STALE_EDIT` from another tab        | Choose "Load the other copy" or "Keep this copy"                                                                                                                                                                                                                 |
| `stale: true` (the flow was changed) | Editing stops. Choose "Edit the newest version" or "Download my copy" as JSON. No automatic merge. If the flow was deleted, only the download is left                                                                                                            |
| Access lowered to Viewer             | Editing stops. Choose "Download my copy", "Try again" once a manager has given access back, or leave                                                                                                                                                             |
| Access removed                       | Says that the access was removed or the flow deleted, because the server cannot say which, and offers the download                                                                                                                                               |
| Nothing used for 28 minutes          | A dialog offers to stay signed in, because the server ends the session after 30. Someone who typed or clicked since the last request stays signed in without being asked. The server does not say how long its limit is, so the console has it as a fixed number |
| Signed out while editing             | Sign-in dialog over the canvas, then the pending update is retried. A different user is sent to the home page                                                                                                                                                    |
| Network refused while editing        | A page over the canvas says so. After "Try again" works, the pending update is retried                                                                                                                                                                           |
| Session expired or gone              | Explains this and offers to open the newest version; local edits can be downloaded                                                                                                                                                                               |
| Leaving with changes not in a draft  | "Save draft and leave", "Leave" (says how long the working copy is kept), "Discard changes and leave" (deletes the working copy) or "Stay". Signing out asks the same first                                                                                      |
| Offline or 503                       | A persistent "Not saved, retrying" state with backoff                                                                                                                                                                                                            |

### Validation

After each successful autosave the console calls `/validate` and drops results that belong to an older revision. Issues map to fields through `stageKey` and `field`. Issues without a stage appear in the flow settings.

A stage that was just added has done nothing wrong yet. What it still needs is counted as "5 still missing" in a neutral colour, also at its fields. It becomes a problem when someone goes to another stage that is there already, or tries to finalize. Adding the next stage does not count as leaving, because many people first put all stages in a row and fill them in afterwards. A wrong value is a problem at once.

The server judges every flow as if it were complete. In one that is not connected yet, it finds no first stage, so it says of the stage that everybody would call the first that it is not. The console leaves out what only follows from that: that this stage must not start a run, that it needs a place for the run, which a connector fills in, and that no last stage exists. One line stays and says what to do, such as "Add the next stage". So a flow never looks finished too early.

The server returns only the basic problems while any exist, so the drawer then says "More checks run after these are fixed". Problems that the server describes with the names of its fields are shown in the words of the settings, such as "Set how long to keep the run". A new or copied stage gets a name that no other one has, and two stages with the same name get a fix that does the same. One-click fixes are keyed on issue code and field, never on message text. A service that the project may not use can be assigned right there by a manager of the project; everyone else reads whom to ask.

The server only checks a few flows at the same moment, and refuses more with `SERVER_BUSY`. So a page runs one check or trial at a time, and the next one waits until it has ended. What nobody needs any more gives way. When the server is busy, the console asks once more after the time in `Retry-After` without a word. Only then a neutral notice says so and offers to try again. It never looks like a problem of the flow, because nobody made a mistake. Finalizing and publishing change something, so they are never repeated without the person. Their dialogs stay open with everything that was entered.

### Trying a flow out

"Try it out" opens a panel at the place of the problems, in the editor and on the page of a version. Someone writes requests, or pastes `curl` commands, and sees for each one what Guardian would do and why. The server decides, the console only finds the words. No application is called and nothing is stored.

- **Nobody starts with an empty page.** "Try the whole flow" adds a request for each stage on the shortest way to an end. With a stage selected, "Try only" that stage starts with a run that has just reached it, in a context that can be changed. The requests come from the forms of the settings, as far as an expression is one.
- **"No stage matches" is amber, never green.** A wrong matcher does not block anything, it silently protects nothing. The panel shows which part of the closest matchers did not fit.
- **A lookup shows what was looked for and what the runs have,** because the two mostly just differ. For each run it says why it was not found, and names what people miss most: the number 5 is not the text "5", or the groups have other names. When a run was found but may not go on, the panel says the real reason, and that the sender only learns that no run was found.
- **A webhook needs no preparation.** A stage that only finds its run by lookup is tried as a request from another system from the start. Its request has the values that the lookup reads, and the stage before stores the same ones. A stage that accepts both begins with a run that the client sends, with a button to try the lookup. A webhook at a stage that needs the client gets the advice to look up the run.
- **A check shows its conditions,** and those that failed show their values, with a button to the setting. On the page of a version the button selects the stage, because nothing can be changed there.
- **A text and a number are never equal,** so the panel says when a condition compares the two, shows the text in quotes, and advises `string(…)`.
- **When a flow shares its requests,** a request without a run gets a note that another flow could still allow it. The panel tries only this one.
- **The canvas and the outline mark the stages:** done, blocked or not counted. When several requests reach the same stage, the last one decides. The canvas shows the whole flow in the space that the panel leaves, so that no mark is out of sight. In a window below 1280 px, the panel has the full width, so that its tabs stay in one line.
- **A mistake in the panel stays in the panel.** Someone may be building a flow above it.
- **What only the application knows, people write:** what it answers, which is a 200 at first, and what it stores in the context.
- **Results come by themselves** after a pause, also when the flow changes, and always for the flow that the server has.
- **`curl` is read in the browser and never run.** The host is dropped, and the values of `Authorization`, `Cookie` and headers with `token`, `key` or `secret` in their names are taken out before anything is sent. The panel says so. It cannot know what is secret in an address or a body, so it asks for invented values.
- The panel says that its results are those of Enforce, and that simultaneous requests and other flows are not part of them.

An older server without these endpoints gets a message in the panel instead of a result. The types come from the OpenAPI document and the end-to-end tests ask the real server, because a stand-in once kept every test green while the feature was broken.

### Payload rules that are easy to get wrong

- A `repeatMax` of `null` means **unlimited** for a stage with a connector to itself, and once for any other, where the server stores 1. The console always sends what it means; when everything is default, `validator` is `null`.
- `contextKeys` as `null` keeps everything and `[]` keeps nothing. "Only these" with no entry is a field error, not `[]`.
- An `identifier` without a matcher blocks saving a draft. The suggested run policy is therefore shown as a suggestion and not stored until the matcher or another field is filled in.
- `PATCH` ignores `null`, so clearing a description sends an empty string.

## 4. Visual system

- **Look:** calm and dense, neutral surfaces, 1 px borders, 13 px interface text on a 4 px grid. IBM Plex Sans, with IBM Plex Mono for paths and expressions, both self-hosted.
- **Depth:** two shadows. `shadow-raised` marks what can be pressed or dragged and separates cards from the page. `shadow-floating` is for what lies above the page, such as a list, a dialog or the selected stage.
- **Borders:** three strengths. `line` only separates, `line-medium` surrounds buttons and cards, and `line-strong` surrounds fields, which nothing else would show. A group inside a form gets a `hover` background instead of another border.
- **Headings** are semibold through the base style, so they need no class for it. Labels are medium.
- **Motion:** it shows what a click changed, within 200 ms. What opens appears, the mark of a chosen tab slides there, and a number rolls up or down. Changing the theme fades the page. Nothing moves by itself, and nothing at all when the system asks for less motion.
- **Colour:** one accent for selection and focus. Green, amber and red only for status. Teal and violet only for where the run is kept. All as tokens, in light and dark themes. Lint rejects any other colour, and the gallery page shows them all.
- **Wording:** plain labels that say what a choice means for the person who makes it, see below.
- **Date and time:** one format for everybody, such as `1 Jan 2027, 11:47 PM IST`, in the time zone of the browser. It is English like everything else, also in a browser with another language, so that two people who compare a time read the same.
  - The zone has its familiar short name where browsers know one in any English locale, and otherwise an offset such as `GMT+5:45`. The console has no table of zones of its own. The name is that of the date shown, so a time in July says `BST` in January too.
  - Where it does not fit into a line, it breaks between the day and the time, and nowhere else, because `IST` alone in a line says nothing.
  - `IST` means a zone in India, Ireland or Israel. So the tooltip and screen readers add the exact zone and the time in UTC. `DateTime` in `src/components/ui/` does all of this.
- **Focus on a new page:** it goes to the content, because the link that led there is gone. Tab then leads to the first control of the page and not through the navigation again. The editor starts at the stages, so in an empty flow the first Tab reaches "Add the first stage".
- **Focus in a dialog:** a form starts in its first field, because someone who opened it wants to fill it in. A question starts at "Cancel", the answer that changes nothing. Everything else, such as a guide, a secret that is shown once or what opens at the side, starts at the dialog itself: a screen reader then reads its title and text, Tab leads to its first control, and no button looks as if it were the one to press. The X comes last, because Escape does the same.
- **Accessibility:** WCAG 2.2 AA. [accessibility.md](accessibility.md) says for each criterion how it is met and how it was checked.

### The words for storage, and the values of the API

People choose a guarantee and not a product, so the console says **client-side** and **server-side**. Which technology does it can change, and only matters to whoever sets it up.

| Value                  | In the console                                |
| ---------------------- | --------------------------------------------- |
| `CLIENT`               | Client-side                                   |
| `SERVER`               | Server-side                                   |
| `INITIALIZE`           | Starts a new run                              |
| `COOKIE_ONLY`          | Sent by the client                            |
| `IDENTIFIER_ONLY`      | Found by lookup                               |
| `COOKIE_OR_IDENTIFIER` | Sent by the client, otherwise found by lookup |

- **What they mean** is explained once, where people choose. "Server-side" could be mistaken for guardian-server, so the text says "a store of your services". A stage card has less space and says "By lookup".
- **The technology has its name where somebody sets it up or looks for a fault:** Redis and the cookie in the guide for connecting a service, and real cookies of a request in conditions, in trying out and in `curl`.
- **The values of the API never appear,** also not in a tooltip, in a name for screen readers or beside the label. They are for programs, the exported file and coding agents. The names of environment variables stay, because people type them.
- **The mode `CONTEXT_ONLY` is called "No checks",** and not "Context only". The lists show the mode without an explanation, and there it has to be plain at once that this flow protects nothing. Where people choose it, the text below says that Guardian still passes context between stages.
- **The messages of the server use the same words** and are shown as they are. `problemText` has its own only where the form needs other ones, such as for a row that is not finished.
- Every test watches the screens that it opens, and fails when a value of the API appears there. `src/test/raw-values.ts` takes the values from the schema.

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
    flows/        the list, and what other features need to know about a flow
    flow-page/    the page of one flow
    publishing/   the publish dialog and the actions of a version
    versions/     version page and comparison
    try-out/      what Guardian would do with requests, for the editor and a version
    home/         the list of projects and the first steps
    projects/ project-page/ people/ environments/
    services/ master-keys/ users/ audit/ auth/ account/ agent-tokens/
```

The flow model is its own feature because the version page and the comparison draw the same canvas as the builder. Publishing is one because it starts from the page of a flow and from that of a version. The pages of a flow and of a project are separate from the lists, because each combines several features that need the lists themselves. Features do not import each other's internals, and the model, the expressions and the autosave engine import no React. dependency-cruiser enforces both. [CONTRIBUTING.md](../CONTRIBUTING.md) lists all rules for the code.

### API and security rules

- **Same origin.** The server has no CORS setup and uses a `SameSite=Lax` session cookie. Vite proxies `/api`, `/mcp` and the two addresses below `/.well-known/` that agents ask for in development. In production an nginx image serves the app and proxies the same. It names the address of the browser in `X-Forwarded-For`, and believes that header only from the proxies in `GUARDIAN_TRUSTED_PROXIES`, by the same rules as the server.
- **CSRF.** Call `/auth/csrf` at start and again after sign-in; send `X-XSRF-TOKEN` on writes. On a 403 `ACCESS_DENIED` for a write, refresh the token and retry once, unless it names a `requiredLevel`: then the access is missing, not the token.
- **Sign-in** is form-encoded, unlike every other endpoint.
- **401 has two meanings.** `UNAUTHENTICATED` opens sign-in. `INVALID_CREDENTIALS` is a wrong password and stays on the field.
- **429 has two meanings.** `SERVER_BUSY` is about the load of the server, see "Validation". `RATE_LIMITED` is about one person who tried too often.
- **503 is an outage** and says nothing about the session. The page shows it with a way to try again, and never leads to the sign-in page.
- **`errors` has two shapes.** `FLOW_INVALID` carries validation issues, `INVALID_REQUEST` carries field messages. The client separates them by `code`.
- **The one-time code** is a secret like the token of the link. Both stay in component state, and are not even arguments of a mutation, because its cache would keep them.
- **`REAUTHENTICATION_REQUIRED`** opens a password dialog and then repeats the original action. People who use single sign-on confirm at the identity provider, see "Single sign-on".
- **`NETWORK_NOT_ALLOWED`** can answer every request, also before anyone signed in. The page that says so lies over the console and does not replace it, because a VPN can disconnect while someone builds a flow. Once the network is allowed again, saving goes on.
- What changes by itself, such as connected instances, is asked for every few seconds. This stops when nobody has used the page for ten minutes, because every request keeps the session. A page left open must not stay signed in for ever.
- `hasUnsavedChanges` of a session counts edits and does not compare content, so it stays true after an edit is undone. The editor therefore compares the flow with its draft itself.
- **A newer server can send values that this console does not know**, such as a status or a mode. They are shown in words, so `SOME_NEW_MODE` is "Some new mode", and nothing is said or offered that is only true for a known value. A version is only called finalized, and can only be published, when the server says exactly that. This also holds for an action in the audit log, for the name of a field, and for the reason of a blocked request, which only shows its status.
- Unexpected errors show the `X-Request-ID` for support.
- Strict content security policy, no external requests, `no-referrer`, and no tokens or secrets in logs, storage or URLs.

## 6. Not in the first version

Run monitoring (the server has no API for it), keeping requests that were tried as tests of a flow, flow templates, merging conflicting edits, real-time collaboration.

## 7. Verification

- **Unit:** graph edits, time windows, payload rules. Property tests that form → CEL → form gives the same result and that foreign expressions are never rewritten.
- **Component (MSW):** every row of the saving and recovery table, both `errors` shapes, both 401 meanings, what each access level sees, and conflicts while publishing.
- **End to end:** Playwright against the real `guardian-server`, in CI at the commit in `e2e/server/commit`, so that a change of the server never breaks the console by surprise. Build the spec's five-stage booking flow from an empty canvas, save, finalize, publish, change it, compare, publish it up to Production, and go back. Also a two-tab conflict, credential rotation, the invite-to-first-sign-in journey with and without email, what a viewer, an editor, a manager and someone with a single flow can do, the urgent tasks on a phone, and an agent token from creating it to revoking it, with a small MCP client as the agent.
- **Browsers:** all end-to-end tests also run in Firefox and WebKit, in CI only those marked with `@every-browser`. [testing.md](testing.md#browsers) says what this proves about Safari and what not.
- **Accessibility:** axe on every screen, and the booking flow built with the keyboard only.
- **Performance:** dragging stays smooth and typing does not lag with 200 stages.
- **Visual:** each changed screen is checked in the browser, in light and dark themes and at 320, 1024 and 1440 px.
