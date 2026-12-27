# Working on the console

These rules keep the code easy to change. Checks enforce those marked with ✔. The others are for the
author and the reviewer. [README.md](README.md) shows the folders, and
[docs/design.md](docs/design.md) explains why the product works the way it does.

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
- **Types of the server** come from `src/api/schema.gen.ts`. ✔ Never edit that file. README.md says how
  to generate it.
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
- **Comments** say why, in one or two plain sentences. The code says what.

## Tests

- Put a test next to the code it tests. `src/test/app.tsx` opens a page with its real routes and a
  fake server. A test fails when a screen asks that server for something that the test did not prepare.
- Test pure functions directly, and screens through what a person sees and does.
- A fixed bug gets a test that fails without the fix.
- A new journey, such as publishing, gets an end-to-end test in `e2e/`.

## Before you commit

```bash
pnpm format && pnpm typecheck && pnpm lint && pnpm boundaries && pnpm test
```

Run `pnpm test:e2e` too when you change a journey. README.md says what it needs. CI runs it as well, but
skips it while it cannot read the server.

When you change a decision that `docs/design.md` describes, change the document in the same commit.
