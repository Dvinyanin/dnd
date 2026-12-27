# Checking a change in a browser

The tests cover the logic, the server and MCP, but not what is drawn. This is how to check the interface with Playwright. Playwright is not a dependency of the project: use the Playwright MCP server or your own installation outside the repository.

## 1. Start a separate copy

Use a temporary data folder and a free port, so that the check doesn't touch the parties in `data/` or a running `npm run dev`:

```sh
npm run build
DATA_DIR=/path/to/temporary/folder PORT=3210 npm start
```

The server serves the built client, so build again after changing it. Stop the server and delete the folder when you finish.

## 2. Fill a party with data

Create a party. The answer has its id:

```sh
curl http://localhost:3210/api/parties -H 'Content-Type: application/json' -d '{"name":"Check"}'
```

Then call the MCP tools instead of clicking through the interface. No session or `initialize` is needed:

```sh
curl http://localhost:3210/api/parties/<party id>/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"create_sheet","arguments":{"name":"Cellar"}}}'
```

`create_sheet` returns the sheet id. Next, `set_map_plan` draws a map without an image file and `create_characters` puts tokens on it. The tools and their fields are in `server/src/mcp-tools.ts`, examples of calls in `server/src/mcp.test.ts`. An uploaded image has to go through the interface: "Загрузить картинку" on an empty sheet.

## 3. Open it as two users

Most changes must reach other people, so check with two users. Each needs its own browser context, because the user is kept in the browser's storage. The page address is `/p/<party id>#<sheet id>`.

```js
const errors = [];

async function open(browser, url, name) {
  const context = await browser.newContext({
    viewport: { width: 1300, height: 760 },
  });
  await context.addInitScript(
    (value) => localStorage.setItem('dnd.userName', value),
    name,
  );
  const page = await context.newPage();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url);
  await page.waitForFunction(() => window.Konva?.stages[0]);
  await page.waitForTimeout(500);
  return page;
}
```

With the Playwright MCP server, `browser` is `page.context().browser()`.

## 4. Click on the map

The map is a canvas: tokens and drawings are not elements, and locators don't find them. Panels, menus and the toolbar are ordinary HTML. Convert feet on the sheet to a point on the screen:

```js
const toScreen = (page, x, y) =>
  page.evaluate(
    ([x, y]) => {
      const stage = window.Konva.stages[0];
      const box = stage.container().getBoundingClientRect();
      const point = stage.getAbsoluteTransform().point({ x, y });
      return { x: box.x + point.x, y: box.y + point.y };
    },
    [x, y],
  );

const from = await toScreen(ann, 12.5, 12.5);
const to = await toScreen(ann, 32.5, 22.5);
await ann.mouse.move(from.x, from.y);
await ann.mouse.down();
await ann.mouse.move(to.x, to.y, { steps: 10 });
await ann.mouse.up();
```

Calculate the point again after moving the camera, zooming or opening a side panel.

## 5. Look at the result

- Take a screenshot of the other user's page and look at it: a wrong color, an overlap or an unreadable label causes no error.
- Check that `errors` is empty.
- Check the saved values with the `get_party` and `get_sheet` tools.
- For a change to the layout, also try a short window.

## Traps

- After choosing a tool in the toolbar, wait a moment before pressing on the map: in the same frame the canvas still reacts as before.
- After "Новый лист" wait for the name field before typing.
- `prompt` and `confirm` (a text label, erasing everything, removing a map) need a `page.on('dialog', …)` handler. The Playwright MCP server intercepts dialogs on its own page, so use a page from a new context.
