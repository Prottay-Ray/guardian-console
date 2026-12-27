# guardian-console

The web console of [Guardian](https://github.com/Prottay-Ray/guardian), which makes sure that requests reach your backend services in the right order. For example, nobody confirms a booking before paying for it. In the console, your team draws these rules, tries them out, and decides where they apply.

[![CI](https://github.com/Prottay-Ray/guardian-console/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Prottay-Ray/guardian-console/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)
![Node 22.12 or newer](https://img.shields.io/badge/Node-22.12%2B-blue)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-editor-dark.png">
  <img alt="The flow editor with the flow Checkout. Three stages are connected from top to bottom: Create booking, Pay within 5 minutes, and Confirm within 15 minutes. Pay is selected, and a panel on the right shows its service and the request that belongs to it." src="docs/images/flow-editor-light.png">
</picture>

The rules for one process, such as this checkout, are a **flow**, and each of its steps is a **stage**. The services enforce the flow themselves: the requests of your users never go through the console. It is a static single-page app that talks only to [guardian-server](https://github.com/Prottay-Ray/guardian-server).

## What it does

- **Draw a flow instead of writing code.** Connect the requests of several services, with branches, loops, time limits and conditions
- **Try it out before anybody depends on it.** Enter requests or paste `curl` commands, and see which ones are blocked and why
- **Introduce it carefully.** A version first only reports what it would block, and enforces later, separately in each environment. One button goes back to the version before
- **See whether it really protects something.** The page of a flow says which running services have it, and what does not work there
- **Connect your services.** Each one gets a credential of its own, and the console shows the configuration to paste
- **Decide who may do what.** People get access to single projects or flows, and an audit log says who changed what
- **Work the way you like.** Everything also works with the keyboard alone, on a phone, and in a light or dark theme

A flow, and what runs in each environment. Development and Staging block requests that break it. Production lets them through and reports them:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/environments-dark.png">
  <img alt="The page of the flow Checkout. Beside its three stages, a list says that version 1 runs in Development and Staging in the mode Enforce, and in Production in the mode Monitor." src="docs/images/environments-light.png">
</picture>

Trying it out. This payment is blocked, because its amount is not the price of the booking:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/try-out-dark.png">
  <img alt="The panel Try it out below the flow. It says that Pay is blocked with status 409, because the amount in the request is 45 and the price of the booking is 450." src="docs/images/try-out-light.png">
</picture>

## Quick start

**Most people should start with [guardian](https://github.com/Prottay-Ray/guardian).** It starts the server, the console and their databases with one command. You need Git and Docker:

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
