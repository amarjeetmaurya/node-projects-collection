# Learning MCP with a MongoDB bookstore

Start with the question this experiment raised. **If Gemini can already call my Node.js tool and get the right books, what did MCP buy me?**

Run both commands from this folder against the same inventory. Neither command needs a Gemini key.

```sh
npm run direct -- "Ursula K. Le Guin"
npm run mcp -- "Ursula K. Le Guin"
```

In our run, both returned *A Wizard of Earthsea* and *The Left Hand of Darkness*. Look **one step before the books appear**. In direct mode, the CLI imports a JavaScript function and calls it. In MCP mode, the CLI connects to a separate program, asks what tools it offers, and sends a request naming one of them. The same MongoDB function ultimately answers both.

**Model Context Protocol (MCP) gives applications a shared way to discover and use capabilities offered by another program.** The payoff comes when a second application wants to use the bookstore. It can speak MCP to the same server, even if it is written in another language and cannot import our JavaScript function.

## Follow one lookup through the code

| Step | What happens | Where to look |
| --- | --- | --- |
| 1. Choose the path | The terminal reads the author from your arguments. With `--direct` it calls `findBooksByAuthor(author)` immediately. | [server/cli.js](server/cli.js) |
| 2. Connect | On the MCP path, the client starts the MCP server as a local Node child process. They exchange messages on standard input and output, called **stdio**. They can run on the same laptop. | [server/mcp-client.js](server/mcp-client.js) |
| 3. Discover | The client sends `tools/list`. The server advertises `find_books_by_author`, a description, and an input schema requiring an author string. Our Zod definition trims the string and requires at least one character. | [server/book-tool.js](server/book-tool.js), [server/mcp-server.js](server/mcp-server.js) |
| 4. Call | The CLI already knows which tool it wants. The client sends `tools/call` with that name and the author. The registered handler runs the lookup. | [server/mcp-client.js](server/mcp-client.js), [server/mcp-server.js](server/mcp-server.js) |
| 5. Read MongoDB | The native driver queries the configured database’s `books` collection for an exact author match. It returns up to ten books sorted by title, with only `title` and `author`. | [server/db.js](server/db.js) |

Try `npm run mcp` **without an author**. You can see the tool and its schema before asking for any inventory. That is **discovery**. Deciding to use that tool for a particular question is **selection**. In this CLI, ordinary JavaScript makes that decision. No model participates.

## What changes when Gemini joins?

Open the browser experiment and compare these four paths.

| Your input | Direct mode | MCP mode |
| --- | --- | --- |
| An exact author name | Node calls the database helper. | Node discovers and calls the MCP tool. |
| “Which Ursula K. Le Guin books do we have?” | Gemini sees a tool declaration built inside Node. | Gemini sees a declaration Node obtained from the MCP server. |

Follow the bottom-right cell. The browser sends your question to [server/http.js](server/http.js). The Node app acts as the **host** coordinating the conversation. Its **MCP client** connects to the **MCP server** and retrieves the tool list. This demo picks the advertised book tool by name and passes its declaration and your question to Gemini.

Gemini can reply with text or request a function call. For an inventory lookup, the requested arguments might be `{"author":"Ursula K. Le Guin"}`. Node checks the tool name and validates the arguments, calls the MCP server, and gives Gemini the resulting books. Gemini uses them to write its answer. You can follow both branches side by side in [server/gemini.js](server/gemini.js).

**Why did the MCP output look bigger?** Our server serializes the books into a string inside an MCP text content item. The backslashes you saw are escaped quotation marks inside that string. Our client parses it back into books. The browser trace shows both the raw MCP result and the parsed response so you can inspect the conversion. Gemini receives the same `{ books: [...] }` result in both modes. MCP adds protocol messages here. Token compression is a separate concern.

## When would someone choose this?

Imagine your bookstore is out of a title and your partner offers a stock lookup. Your partner controls their inventory and credentials. They give your application access to an MCP server exposing `check_stock`. Once connected, your client can list tools, learn that this one takes an ISBN, and call it. Your partner could move from MongoDB to Postgres while keeping that tool contract. A second compatible assistant could use the same service.

If you own one app and one database, a direct function call is simpler. If your partner already offers a documented HTTP API, you can integrate that too. Documentation explains the route and payload. MCP adds a common, machine-readable way to list and invoke operations across providers. This is why the same client pattern also works for a browser. With Playwright MCP, the tools operate a browser. For example, an assistant can open the storefront, search for an author, and report which titles actually appear on screen. That tests a different claim from “these records exist in MongoDB.” [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp)

Three practical details matter when moving beyond this local demo.

- **Finding a server and discovering its tools are two steps.** First configure a local launch command or a remote server URL, supplied by the provider or found in a directory. Then connect and list its tools. A website’s `robots.txt` is not required. Remote servers can use Streamable HTTP. Our browser’s HTTP API and our local MCP stdio connection are two separate links. [MCP Registry](https://modelcontextprotocol.io/registry/about)
- **Discovery grants no permission by itself.** A partner might be allowed to check wholesale stock while a customer can only browse the public catalog. A remote server can use OAuth to identify the authorized caller and check the required scope, role, and record access on every call. A claim in a chat prompt is insufficient proof. This demo exposes one read-only tool and implements no partner roles.
- **A tool can change things, too.** A food service might expose menu lookup, cart updates, and order placement. Those are distinct operations. The service can let someone browse first, require login for their cart, and ask for confirmation before placing an order. MCP carries the requests. The service owns the ordering rules. [Swiggy order-food example](https://mcp.swiggy.com/builders/docs/build/recipes/order-food/)

## Run the browser comparison

1. Use Node.js 22.9 or later and run `npm ci` in this folder.
2. On first setup, copy [.env.example](.env.example) to `.env`. Set `MONGODB_URI` and `MONGODB_DATABASE` to your learning database. The default database name is `mcp_learning`. For a visible match, the `books` collection needs a document such as `{"title":"A Wizard of Earthsea","author":"Ursula K. Le Guin"}`. An empty array is a successful lookup with zero matches.
3. Set `GEMINI_API_KEY` for the natural-language comparison. The code defaults to `gemini-3.5-flash-lite` and reads `GEMINI_MODEL` if you set it.
4. Run `npm start` and open [client/index.html](client/index.html) with Live Server. The page calls the local Node HTTP server at `127.0.0.1:4310`. [client/app.js](client/app.js) handles exact lookups and [client/gemini.js](client/gemini.js) handles natural-language questions.
5. Ask the same inventory question in both Gemini modes. Compare the **tool declaration**, the **requested arguments**, and the **books sent back**. Gemini’s wording may vary. The evidence for what it knows about your inventory is the tool result.
