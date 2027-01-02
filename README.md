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
  <a href="https://github.com/Prottay-Ray/guardian/blob/main/docs/start/quickstart.md">Start Guardian</a> ·
  <a href="https://github.com/Prottay-Ray/guardian/blob/main/docs/console/index.md">Use the console</a> ·
  <a href="#build-and-test-it">Build and test it</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

**The web console of [Guardian](https://github.com/Prottay-Ray/guardian), where your team draws which requests may reach your backend services, in which order and with which values, tries it out, and decides where it applies.**

For example, nobody confirms a booking before paying for it, and nobody pays another amount than its price:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/flow-editor-dark.png">
  <img alt="The flow Checkout in the editor: Create booking, Pay within 5 minutes, and Confirm within 15 minutes. A panel beside them shows the settings of Pay." src="docs/images/flow-editor-light.png">
</picture>

The rules for one process, such as this checkout, are a **flow**, and each of its steps is a **stage**. The services enforce the flow themselves: the requests of your users never go through the console, which talks only to [guardian-server](https://github.com/Prottay-Ray/guardian-server).

## Use it

The documentation for users is in [guardian](https://github.com/Prottay-Ray/guardian), which also starts the console together with its server and databases:

- [Start Guardian on your computer](https://github.com/Prottay-Ray/guardian/blob/main/docs/start/quickstart.md)
- [Use the console](https://github.com/Prottay-Ray/guardian/blob/main/docs/console/index.md), and [the tutorials](https://github.com/Prottay-Ray/guardian/blob/main/docs/tutorials/index.md)
- [Run the console in a container](https://github.com/Prottay-Ray/guardian/blob/main/docs/operate/containers.md#run-the-console), and [all of Guardian in production](https://github.com/Prottay-Ray/guardian/blob/main/docs/operate/production.md)
- [Prepare a flow with your coding agent](https://github.com/Prottay-Ray/guardian/blob/main/docs/agents/set-up.md)

**Not released yet.** The first release will be 1.0.0, and until then there is no published image.

## Build and test it

You need Node 22.12 or newer and pnpm:

```bash
pnpm install
pnpm test
pnpm build
```

To open it in a browser with `pnpm dev`, you also need a running [guardian-server](https://github.com/Prottay-Ray/guardian-server) and [a few settings](CONTRIBUTING.md#run-it).

## Work on it

- [CONTRIBUTING.md](CONTRIBUTING.md) says how to run and check the console, and where new code goes
- [Design](docs/design.md) says why the console looks and works the way it does
- [Accessibility](docs/accessibility.md) says how it meets WCAG 2.2 AA
- [Testing](docs/testing.md) has the end-to-end tests, and what was tested in which browser
- [CHANGELOG.md](CHANGELOG.md) says what changed
- [SECURITY.md](SECURITY.md) says how to report a vulnerability
- [Apache License 2.0](LICENSE)
