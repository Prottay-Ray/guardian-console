# Accessibility

The console aims to meet [WCAG 2.2](https://www.w3.org/TR/WCAG22/), levels A and AA. This is the result
of our own review of 25 December 2026. Nobody outside the project has checked it.

**Result:** all 55 criteria of both levels are met or do not apply.

**Not done yet:** nobody has listened to the console with a screen reader, and nobody who depends on
assistive technology has tried it. We only checked what the browser tells a screen reader: names,
roles, states and messages. Please open an issue for whatever does not work for you.

## How it was checked

| Name         | What was done                                                                                                                                                     |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Tool**     | axe with its rules for WCAG 2.2 A and AA, on every page and the main dialogs and lists, light and dark. Runs with the end-to-end tests                            |
| **Keyboard** | Walked through every page with Tab, and looked at each stop: its name, its focus mark, its size, and whether something covers it. The journeys below run as tests |
| **Zoom**     | Every page at 320 × 256 pixels, which is 1280 × 1024 at 400 %, and with the text size of the browser set to 200 %                                                 |
| **Spacing**  | Every page with the text spacing that criterion 1.4.12 names                                                                                                      |
| **Contrast** | Calculated for the colours of borders, icons and lines on each background                                                                                         |
| **Review**   | Read the code and the accessibility tree                                                                                                                          |

Colours that a person chose in the system (forced colours, such as the contrast themes of Windows) and
reduced motion are not a part of level AA. They were checked in Chrome and work.

## Criteria of level A

| Criterion                      | Result         | How      | Notes                                                                                                                                                                                                                              |
| ------------------------------ | -------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.1.1 Non-text Content         | Met            | Tool     | Icons beside text are hidden from screen readers. Icons alone have a name                                                                                                                                                          |
| 1.2.1 to 1.2.3 Audio and video | Does not apply | Review   | There is none                                                                                                                                                                                                                      |
| 1.3.1 Info and Relationships   | Met            | Tool     | The outline has the same content as the canvas, as a list                                                                                                                                                                          |
| 1.3.2 Meaningful Sequence      | Met            | Review   |                                                                                                                                                                                                                                    |
| 1.3.3 Sensory Characteristics  | Met            | Review   |                                                                                                                                                                                                                                    |
| 1.4.1 Use of Color             | Met            | Review   | Connectors differ in their line too, and every state has a word or an icon                                                                                                                                                         |
| 1.4.2 Audio Control            | Does not apply | Review   | There is no sound                                                                                                                                                                                                                  |
| 2.1.1 Keyboard                 | Met            | Keyboard | Connecting two stages by hand is a list in the settings of the stage                                                                                                                                                               |
| 2.1.2 No Keyboard Trap         | Met            | Keyboard | Tab also leaves the field for expressions                                                                                                                                                                                          |
| 2.1.4 Character Key Shortcuts  | Met            | Review   | All shortcuts need Ctrl or Cmd                                                                                                                                                                                                     |
| 2.2.1 Timing Adjustable        | Met            | Review   | A session ends after 30 minutes without use. Two minutes before, a dialog offers to stay. Other limits are 24 hours, or protect a one-time link that can be requested again                                                        |
| 2.2.2 Pause, Stop, Hide        | Met            | Review   | Only signs for loading move by themselves                                                                                                                                                                                          |
| 2.3.1 Three Flashes            | Met            | Review   | Nothing flashes                                                                                                                                                                                                                    |
| 2.4.1 Bypass Blocks            | Met            | Keyboard | The first link skips to the content, and in the editor to the stages                                                                                                                                                               |
| 2.4.2 Page Titled              | Met            | Keyboard |                                                                                                                                                                                                                                    |
| 2.4.3 Focus Order              | Met            | Keyboard | A dialog starts in its first field, at the safe answer of a question, or at itself, so that its title and text are read. Its X comes last. It gives the focus back to what opened it. On the canvas, connectors come before stages |
| 2.4.4 Link Purpose             | Met            | Keyboard |                                                                                                                                                                                                                                    |
| 2.5.1 Pointer Gestures         | Met            | Review   | Buttons zoom the canvas too                                                                                                                                                                                                        |
| 2.5.2 Pointer Cancellation     | Met            | Review   | The buttons of a number count while pressed, and the other one takes it back                                                                                                                                                       |
| 2.5.3 Label in Name            | Met            | Keyboard |                                                                                                                                                                                                                                    |
| 2.5.4 Motion Actuation         | Does not apply | Review   |                                                                                                                                                                                                                                    |
| 3.1.1 Language of Page         | Met            | Tool     |                                                                                                                                                                                                                                    |
| 3.2.1 On Focus                 | Met            | Keyboard |                                                                                                                                                                                                                                    |
| 3.2.2 On Input                 | Met            | Review   |                                                                                                                                                                                                                                    |
| 3.2.6 Consistent Help          | Does not apply | Review   | The console offers no contact or help pages                                                                                                                                                                                        |
| 3.3.1 Error Identification     | Met            | Review   | In words at the field, and in the list of problems                                                                                                                                                                                 |
| 3.3.2 Labels or Instructions   | Met            | Tool     |                                                                                                                                                                                                                                    |
| 3.3.7 Redundant Entry          | Met            | Review   | Only the password is asked for again, for safety. Confirming with single sign-on keeps what was entered                                                                                                                            |
| 4.1.2 Name, Role, Value        | Met            | Tool     |                                                                                                                                                                                                                                    |

## Criteria of level AA

| Criterion                                 | Result         | How      | Notes                                                                                                                                                       |
| ----------------------------------------- | -------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1.2.4, 1.2.5 Audio and video              | Does not apply | Review   | There is none                                                                                                                                               |
| 1.3.4 Orientation                         | Met            | Zoom     |                                                                                                                                                             |
| 1.3.5 Identify Input Purpose              | Met            | Review   | At sign-in and for passwords. Other forms are about other people, where the browser must not fill in anything                                               |
| 1.4.3 Contrast (Minimum)                  | Met            | Tool     |                                                                                                                                                             |
| 1.4.4 Resize Text                         | Met            | Zoom     | The text on the canvas does not follow the text size of the browser. It grows with the zoom of the page and of the canvas                                   |
| 1.4.5 Images of Text                      | Met            | Review   |                                                                                                                                                             |
| 1.4.10 Reflow                             | Met            | Zoom     | A canvas needs two directions, which the criterion allows. A narrow window starts with the outline, where a flow can be built                               |
| 1.4.11 Non-text Contrast                  | Met            | Contrast | The borders of fields and switches, focus marks, connectors and icons with a meaning have at least 3:1                                                      |
| 1.4.12 Text Spacing                       | Met            | Spacing  | Long names on the canvas end in "…". The settings show them in full                                                                                         |
| 1.4.13 Content on Hover or Focus          | Met            | Review   | Escape closes a hint, and the pointer can move onto it                                                                                                      |
| 2.4.5 Multiple Ways                       | Met            | Review   | The menu links to all areas from every page. Flows and services are also reached from their project                                                         |
| 2.4.6 Headings and Labels                 | Met            | Keyboard |                                                                                                                                                             |
| 2.4.7 Focus Visible                       | Met            | Keyboard | A dialog that has the focus itself shows no mark, because it is no control. The first Tab leads to one that does                                            |
| 2.4.11 Focus Not Obscured (Minimum)       | Met            | Keyboard | Also in an open dialog at 400 %                                                                                                                             |
| 2.5.7 Dragging Movements                  | Met            | Review   | Buttons move the selected stages. A click adds a stage, a list connects it, and selecting a stage in the outline or the commands brings it into view        |
| 2.5.8 Target Size (Minimum)               | Met            | Keyboard | Links in tables are lower than 24 pixels, but far enough apart. A canvas that is zoomed out has smaller buttons. The outline has the same ones in full size |
| 3.1.2 Language of Parts                   | Met            | Review   | Everything is in English, except the names that people choose                                                                                               |
| 3.2.3 Consistent Navigation               | Met            | Review   | The editor has its own bar and leads back to the flow                                                                                                       |
| 3.2.4 Consistent Identification           | Met            | Review   |                                                                                                                                                             |
| 3.3.3 Error Suggestion                    | Met            | Review   | Many problems of a flow come with a button that fixes them                                                                                                  |
| 3.3.4 Error Prevention                    | Met            | Review   | Deleting asks first or can be undone. Publishing to Production shows what changes before                                                                    |
| 3.3.8 Accessible Authentication (Minimum) | Met            | Review   | Password managers and pasting work, also for the one-time code                                                                                              |
| 4.1.3 Status Messages                     | Met            | Review   | Saving, checking, results and empty searches are announced                                                                                                  |

## Safari and the keyboard

Safari on a Mac moves only between fields with Tab. To reach links and buttons too, hold Option, or turn
on "Press Tab to highlight each item on a webpage" in the settings of Safari under Advanced. This is so on
every website. In a dialog, Option + Tab stops at the last button, and Option + Shift + Tab leads back.
With the setting, Tab goes round as in other browsers.

## Important tasks with the keyboard

Each was done without a mouse, and runs as a test in [keyboard.spec.ts](../e2e/keyboard.spec.ts).

| Task                             | Works | What is slow or confusing                                                                                      |
| -------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------- |
| Build a flow of four stages      | Yes   | Each service in the list on the left is a stop of its own. "Skip to the stages" or Ctrl or Cmd + K avoids them |
| Finalize and publish it          | Yes   | After publishing, the way to the switch leads over the link to the flow and "Change settings"                  |
| Switch it off                    | Yes   |                                                                                                                |
| Add a person                     | Yes   |                                                                                                                |
| Create a credential              | Yes   | "Done" stays disabled until the box about the secret is ticked, and Tab passes over it until then              |
| Allow a program that signs in    | Yes   | The focus starts at the top of the page, and never on "Allow"                                                  |
| Create and revoke an agent token | Yes   | "Done" stays disabled until the box about the token is ticked, as for a credential                             |

In the outline, Enter on a stage leads to its settings, and Escape leads back to the stage.
