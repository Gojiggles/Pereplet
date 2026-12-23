# Pereplet 1.6 · Переплёт

Pereplet is an offline visual editor for branching text RPGs. Build mechanics with parameters, items, actions and conditions, arrange scenes on a graph and export a game that runs on SugarCube 2.37.3. The editor includes English and Russian interfaces.

[Русское руководство](Start.md) · [Внутреннее устройство и тесты](src/README.md)

## Get Pereplet

On the project site, click **Open editor** or **Download HTML**. You can also choose **Code → Download ZIP** on GitHub, extract the archive and open [docs/Pereplet.html](docs/Pereplet.html) from your file manager. No setup or server is required.

**По-русски** · Нажмите **Code → Download ZIP**, распакуйте архив и откройте **docs/Pereplet.html**. Кнопки RU и EN рядом с тестом меняют язык интерфейса.

## Quick start

1. Open the editor in Chrome or Firefox. The downloaded editor and single-file games work offline.
2. Click **EN** next to **Тест**. To open the English demo, click the project name and choose **Open example**. Save your work first if you have made changes. Toggling the editor language leaves your project intact.
3. Click **Test**. Try **Call out to the guide → Open inventory → Drink**. Close the inventory with Esc or × to return to the conversation. The potion is consumed and the player keeps the health gain.
4. For a blank project, click the project name and choose **New project**. Set the game title, starting scene and interface language in **Settings**.
5. Use **Ctrl+S** for a portable project JSON or save a project ZIP for larger media libraries. The automatic browser backup holds only one project. Keep your own copies.
6. Choose **Export → Game · HTML** for one playable file. For a large game use **Game · ZIP with assets** and keep the extracted game and assets together. Twee export is available for Twine tooling.

## New in 1.6

Save your current project, then open the project menu and choose **Example · Training yard**. You can also play [Training yard](docs/Training-en.html) or load its [editable JSON](examples/Training-en.json).

- **Input arguments.** Create an action called Spend stamina. Add a numeric Cost argument with a default of 5. Require Stamina ≥ Cost and subtract Cost from Stamina. Use this action on two choices, passing 5 and 12. Enable **Cancel this choice if the action is unavailable** to roll back the entire turn if the condition fails. Otherwise an unavailable action is skipped. Calls support literals, parameters, expressions and forwarded arguments.
- **Repeat.** Set a count and build a sequence of operations in the loop body. The count is evaluated once. Each repeat block accepts 0 to 1,000 iterations. Each turn has a shared budget of 10,000 steps.
- **Input fields.** Bind a field to an editable text, number or Boolean parameter. Apply refreshes the current scene. Choices submit visible fields before running their actions unless you disable **Apply input before this choice**. Confirmed changes in a subscene update the current turn.
- **Compatibility.** Save a separate copy before opening an older project. 1.6 imports 1.5 JSON and project ZIP files. The new format requires 1.6 or later.

## Building your first mechanic

Create a numeric parameter named Health, starting at 60 with a maximum of 100. In Settings, add a Parameter block to the sidebar and select a bar. Add an item named Potion with an initial quantity of two. Create a Heal action that adds 25 to Health and removes one Potion. Require Health below 100 and at least one Potion. Link the action to the item and label it Drink. Open Test and use it from Inventory.

## Inventory windows and history

New projects include an Inventory button. Its badge counts distinct items. Search matches names, descriptions and categories. Filter by category, sort by name or quantity and use items without leaving the window. Entries with zero quantity disappear. On narrow screens the details appear below the list.

- To show just one category, add a sidebar Inventory block, choose a category and give the button a label.
- To open the full inventory from a scene or nested subscene, set a choice’s transition to **Open inventory**.
- To upgrade an existing sidebar, go to **Settings → Sidebars → Inventory** and select **Open in window**. Older projects keep their original sidebar list by default.
- Inventory windows use subscene history rules. Opening and closing them adds no turn. Item actions update the current turn and survive closing the window. Changing state after going back replaces the forward branch. Inline sidebar actions still use regular turns.

## Language and examples

**Editor language** is a local browser preference. **Game interface language** belongs to the project and controls built-in labels in previews and exports. Author-written titles, text, categories and button labels stay as written.

| Files | Purpose |
| --- | --- |
| [docs/Pereplet.html](docs/Pereplet.html) | Bilingual editor |
| [docs/index.html](docs/index.html) | GitHub Pages home page |
| [Lights of the Pass](docs/Lights-of-the-Pass.html) · [Project](examples/Lights-of-the-Pass.json) | English demo |
| [Огни перевала](docs/Ogni.html) · [Проект](examples/Ogni.json) | Russian demo |
| [examples](examples/) | Russian project and game ZIPs with separate assets, plus Twee source |
| [src](src/) | Source, tests and vendored SugarCube runtime |

## Build and test

Run from the unpacked repository root with Python 3.9 or newer. Building the editor uses only the Python standard library.

```sh
python3 src/build.py dist
```

Open `dist/Pereplet.html`. The development tests additionally use Python Playwright with its Chromium and Firefox browsers. Run the example exporter before the integration tests.

```sh
python3 src/export_example.py dist
python3 src/mechanics_test.py dist
python3 src/inventory_test.py dist
python3 src/subscene_test.py dist
```

See [developer notes](src/README.md) for the full suite. SugarCube is included locally with its [license](src/vendor/LICENSE) and [third-party notices](src/vendor/NOTICES). Keep both with redistributions.


## Updating the published build

After running the build and tests, copy the updated Pereplet.html and the demo HTML files from `dist/` into `docs/`. Keep `docs/index.html` and the illustration. Update the demo sources in `examples/` when they change.
