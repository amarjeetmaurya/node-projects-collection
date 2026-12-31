import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { bookLookupDescription, bookLookupInput, bookLookupTool } from './book-tool.js';
import { findBooksByAuthor } from './db.js';

serveStdio(() => {
  const server = new McpServer({ name: 'mongodb-books', version: '1.0.0' });

  server.registerTool(
    bookLookupTool,
    {
      description: bookLookupDescription,
      inputSchema: bookLookupInput,
    },
    async ({ author }) => {
      const books = await findBooksByAuthor(author);

      return {
        content: [{ type: 'text', text: JSON.stringify(books) }],
      };
    },
  );

  return server;
}, { onerror: (error) => console.error(error.message) });
