import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { bookLookupTool } from './book-tool.js';

const projectDirectory = fileURLToPath(new URL('../', import.meta.url));

export async function withMcpClient(run) {
  const client = new Client({ name: 'mongodb-mcp-demo', version: '1.0.0' });
  const env = Object.fromEntries(
    ['MONGODB_URI', 'MONGODB_DATABASE']
      .filter((key) => process.env[key] !== undefined)
      .map((key) => [key, process.env[key]]),
  );
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--env-file-if-exists=.env', 'server/mcp-server.js'],
    cwd: projectDirectory,
    env,
  });

  try {
    await client.connect(transport);
    return await run(client);
  } finally {
    await client.close();
  }
}

export function runMcpLookup(author) {
  return withMcpClient(async (client) => {
    const { tools } = await client.listTools();
    if (!author) return { tools };

    const call = { name: bookLookupTool, arguments: { author } };
    const result = await client.callTool(call);
    return { tools, call, result };
  });
}

export function readMcpBooks(result) {
  const text = result.content?.find((item) => item.type === 'text')?.text;
  if (result.isError || text === undefined) {
    throw new Error('The MCP lookup did not return books. Check the Atlas connection.');
  }
  return JSON.parse(text);
}
