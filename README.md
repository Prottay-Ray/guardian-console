<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.svg">
    <img src="docs/images/banner-light.svg" alt="Guardian console. Draw it. Try it. Publish it. Somebody connects the stages Create booking, Pay and Confirm, and Pay checks that the amount is the price.">
  </picture>
</h1>

<p align="center">
  <a href="https://github.com/Prottay-Ray/guardian-console/actions/workflows/ci.yml"><img src="https://github.com/Prottay-Ray/guardian-console/actions/workflows/ci.yml/badge.svg?branch=main" alt="State of CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache_2.0-2457d6" alt="License: Apache 2.0"></a>
  <img src="https://img.shields.io/badge/Node-22.12%2B-0b7a66" alt="Needs Node 22.12 or newer">
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#with-your-ai-agent">Prepare a flow with your AI agent</a> ·
  <a href="docs/deployment.md">Deployment</a> ·
  <a href="docs/design.md">Design</a> ·
  <a href="docs/accessibility.md">Accessibility</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

**The web console of [Guardian](https://github.com/Prottay-Ray/guardian), where your team draws which requests may reach your backend services, in which order and with which values, tries it out, and decides where it applies.**

For example, nobody confirms a booking before paying for it, and nobody pays another amount than its price:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-editor-dark.png">
  <img alt="The flow Checkout in the editor: Create booking, Pay within 5 minutes, and Confirm within 15 minutes. A panel beside them shows the settings of Pay." src="docs/images/flow-editor-light.png">
</picture>

The rules for one process, such as this checkout, are a **flow**, and each of its steps is a **stage**. The services enforce the flow themselves: the requests of your users never go through the console, which talks only to [guardian-server](https://github.com/Prottay-Ray/guardian-server).

## What it does

<table>
  <tr>
    <td width="33%" valign="top"><b>Draw it instead of coding it</b><br>Connect the requests of several services, with branches, loops, time limits, and checks such as <code>amount = price</code>.</td>
    <td width="33%" valign="top"><b>Try it out first</b><br>Enter requests or paste <code>curl</code> commands, and see which ones are blocked and why, before anybody depends on the flow.</td>
    <td width="33%" valign="top"><b>Introduce it carefully</b><br>A version first only reports what it would block, and enforces later, separately in each environment. One button goes back to the version before.</td>
  </tr>
  <tr>
    <td valign="top"><b>See whether it really protects</b><br>Each service gets a credential of its own and the configuration to paste. The page of a flow says which running services have it, and what does not work there.</td>
    <td valign="top"><b>Decide who may do what</b><br>People get access to single projects or flows, and an audit log says who changed what.</td>
    <td valign="top"><b>Work the way you like</b><br>Everything also works with the keyboard alone, on a phone, and in a light or dark theme.</td>
  </tr>
</table>

A flow, and what runs in each environment. Development and Staging block requests that break it. Production lets them through and reports them:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/environments-dark.png">
  <img alt="The page of the flow Checkout. Version 1 runs in Development and Staging in the mode Enforce, and in Production in Monitor." src="docs/images/environments-light.png">
</picture>

Trying it out. This payment is blocked, because its amount is not the price of the booking:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/try-out-dark.png">
  <img alt="The panel Try it out below the flow. It says that Pay is blocked with status 409, because the amount in the request is 45 and the price of the booking is 450." src="docs/images/try-out-light.png">
</picture>

## Quick start

The console needs a server and its databases. [guardian](https://github.com/Prottay-Ray/guardian) starts all of them with one command, so start [by hand](#by-hand) when you do not have Guardian yet.

### With your AI agent

Once Guardian runs, go into the folder of a service of your own, and give this to Claude Code, Codex, Cursor or another agent that can run commands there:

```text
Prepare a flow in Guardian for the service in this folder, so that its requests have to come in
the right order and with the right values. My console is at http://localhost:3000, and this
explains how agents use it:
https://github.com/Prottay-Ray/guardian/blob/main/docs/coding-agents.md

1. Check that you have the tools of Guardian, such as flow_guide. If not, tell me how to connect
   you, that you need "Read, save drafts and publish" and the project of the flow, and to give
   you this again in a new session. Then stop. Only I can agree in the browser. Never ask me for
   a token or a password.
2. Read flow_guide and all endpoints of this service. Find requests that have to come in an
   order, and values that have to fit an earlier request, such as a price. Do not change any code.
3. Show me your proposal: the stages, how long each one waits for the next, which values it
   checks, what somebody can do today in the wrong order or with a wrong value, what changes for
   honest users, and which endpoints stay out and why. You can use check_flow for it, which saves
   nothing. Then wait for my yes.
4. After my yes, save the valid flow as a new draft. If the service is missing in Guardian, tell
   me what to add in the console, and wait. Do not publish anything or change other flows.
5. Give me the link to the draft. Say which warnings are left, what the code and the setup of
   the service still need, and that I can try the flow out in the console. I publish it myself,
   first with MONITOR, which only reports.
```

[Coding agents](https://github.com/Prottay-Ray/guardian/blob/main/docs/coding-agents.md) says what an agent can do in Guardian, and what it can never do. guardian has [a prompt that starts Guardian](https://github.com/Prottay-Ray/guardian#with-your-ai-agent) and shows it with an example.

### By hand

This starts the server, the console and their databases. You need Git and Docker:

```bash
git clone https://github.com/Prottay-Ray/guardian.git
cd guardian
docker compose up --detach --wait
```

The first start builds everything and takes a few minutes. Show the password that it created:

```bash
docker compose logs setup
```

Then open <http://localhost:3000>, and sign in as `admin@example.com`. The console leads you to your first flow.

### Only the console, from its sources

This is for people who work on the console. You need Node 22.12 or newer, pnpm, and a running [guardian-server](https://github.com/Prottay-Ray/guardian-server):

```bash
git clone https://github.com/Prottay-Ray/guardian-console.git
cd guardian-console
cp .env.example .env.local   # the address of your guardian-server
pnpm install
pnpm dev                     # http://localhost:3000
```

A local server without HTTPS needs [a few settings](CONTRIBUTING.md#run-it) before you can sign in.

## Documents

| I want to …                                                       | Read                                                                                                      |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Start all of Guardian on my computer                              | [Quick start of guardian](https://github.com/Prottay-Ray/guardian/blob/main/docs/quickstart.md)           |
| Protect a Spring Boot service of my own                           | [Protect your first service](https://github.com/Prottay-Ray/guardian/blob/main/docs/connect-a-service.md) |
| Run the console in a container, or behind a load balancer         | [Deployment](docs/deployment.md)                                                                          |
| Run all of Guardian in production                                 | [Guardian in production](https://github.com/Prottay-Ray/guardian/blob/main/docs/production.md)            |
| Know why the console looks and works the way it does              | [Design](docs/design.md)                                                                                  |
| Know how it meets WCAG 2.2 AA                                     | [Accessibility](docs/accessibility.md)                                                                    |
| Change the console                                                | [Contributing](CONTRIBUTING.md)                                                                           |
| Run the end-to-end tests, or see what was tested in which browser | [Testing](docs/testing.md)                                                                                |

## Versions and status

**Not released yet.** The first release will be 1.0.0. Until then there is no published image, so [build it yourself](docs/deployment.md).

Server, console and SDK are released together under one version number. Use the same version of server and console. [CHANGELOG.md](CHANGELOG.md) says what changed.

The console works in current versions of Chrome, Edge, Firefox and Safari. Safari was only tested with its engine, [not with the app itself](docs/testing.md#browsers).

## Part of Guardian

| Repository                                                            | What it does                                                              |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| [guardian](https://github.com/Prottay-Ray/guardian)                   | Start here: documentation, deployment and examples                        |
| [guardian-server](https://github.com/Prottay-Ray/guardian-server)     | Stores flows, people and credentials, and delivers flows to your services |
| [guardian-console](https://github.com/Prottay-Ray/guardian-console)   | The web console where people build and publish flows                      |
| [guardian-java-sdk](https://github.com/Prottay-Ray/guardian-java-sdk) | Runs in your Spring Boot services and enforces the flows                  |

## Contributing, security and license

- [CONTRIBUTING.md](CONTRIBUTING.md) says how to run and check the console, and where new code goes
- [SECURITY.md](SECURITY.md) says how to report a vulnerability
- [Apache License 2.0](LICENSE)
