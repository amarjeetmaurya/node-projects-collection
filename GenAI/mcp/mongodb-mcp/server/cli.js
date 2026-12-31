import { findBooksByAuthor } from './db.js';
import { runMcpLookup } from './mcp-client.js';

const args = process.argv.slice(2);
const direct = args[0] === '--direct';
const author = (direct ? args.slice(1) : args).join(' ').trim();

async function run() {
  if (direct) {
    if (!author) {
      throw new Error('Pass an author name after npm run direct --.');
    }

    console.dir(await findBooksByAuthor(author), { depth: null });
    return;
  }

  const { tools, call, result } = await runMcpLookup(author);
  console.log('1. Discover tools');
  console.dir(tools, { depth: null });

  if (!call) return;

  console.log('\n2. Send the tool call');
  console.dir(call);
  console.log('\n3. Receive the tool result');
  console.dir(result, { depth: null });

  if (result.isError) process.exitCode = 1;
}

try {
  await run();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
