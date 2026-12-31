import { createServer } from 'node:http';
import { z } from 'zod';
import { bookLookupInput } from './book-tool.js';
import { findBooksByAuthor } from './db.js';
import { askGemini } from './gemini.js';
import { readMcpBooks, runMcpLookup } from './mcp-client.js';

const host = '127.0.0.1';
const port = 4310;
const localOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;
const questionInput = z.object({ question: z.string().trim().min(1).max(500), via: z.enum(['direct', 'mcp']) });

function sendJson(response, status, data) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(data));
}

async function handleAsk(request, response) {
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'Content-Type',
    }).end();
    return;
  }
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST, OPTIONS');
    return sendJson(response, 405, { error: 'Use POST to ask Gemini.' });
  }
  if (request.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    return sendJson(response, 415, { error: 'Send the question as JSON.' });
  }

  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 4096) {
      request.resume();
      return sendJson(response, 413, { error: 'The request is too large.' });
    }
    chunks.push(chunk);
  }

  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    return sendJson(response, 400, { error: 'The request body is not valid JSON.' });
  }
  const input = questionInput.safeParse(data);
  if (!input.success) {
    return sendJson(response, 400, { error: 'Enter a question up to 500 characters and choose Direct or MCP.' });
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    return sendJson(response, 503, { error: 'Set GEMINI_API_KEY in .env, then restart the Node server.' });
  }

  const { question, via } = input.data;
  try {
    return sendJson(response, 200, await askGemini(question, via));
  } catch (error) {
    console.error('Gemini lookup failed', error.name, error.status ?? '');
    if (error.status === 504 || error.name === 'TimeoutError' || error.name === 'AbortError') {
      return sendJson(response, 504, { error: 'Gemini took too long to respond. Try again.' });
    }
    if (error.status === 401 || error.status === 403) {
      return sendJson(response, 502, { error: 'Gemini rejected the request. Check your API key and model access.' });
    }
    if (error.status === 429) {
      return sendJson(response, 429, { error: 'Gemini rate limit or quota reached. Try again later.' });
    }
    if (error.status === 503) {
      return sendJson(response, 503, { error: 'Google reports that Gemini is temporarily unavailable. Try again later.' });
    }
    return sendJson(response, 502, { error: 'The Gemini lookup failed. Check the backend terminal and your API setup.' });
  }
}

const server = createServer(async (request, response) => {
  const origin = request.headers.origin;
  response.setHeader('Vary', 'Origin');
  if (origin) {
    if (!localOrigin.test(origin)) {
      return sendJson(response, 403, { error: 'Open the page with a local Live Server.' });
    }
    response.setHeader('Access-Control-Allow-Origin', origin);
  }

  try {
    const url = new URL(request.url, `http://${host}:${port}`);
    if (url.pathname === '/api/ask') return await handleAsk(request, response);
    if (url.pathname !== '/api/books') {
      return sendJson(response, 404, { error: 'Route not found.' });
    }
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET');
      return sendJson(response, 405, { error: 'Use GET for book lookups.' });
    }

    const input = bookLookupInput.safeParse({ author: url.searchParams.get('author') });
    if (!input.success) {
      return sendJson(response, 400, { error: 'Enter an author name.' });
    }

    const { author } = input.data;
    const via = url.searchParams.get('via');
    if (via === 'direct') {
      const books = await findBooksByAuthor(author);
      return sendJson(response, 200, { books });
    }
    if (via !== 'mcp') {
      return sendJson(response, 400, { error: 'Choose Direct or MCP.' });
    }

    const trace = await runMcpLookup(author);
    if (trace.result.isError) {
      return sendJson(response, 502, { error: 'The MCP lookup failed. Check the Atlas connection and try again.' });
    }

    return sendJson(response, 200, { books: readMcpBooks(trace.result), trace });
  } catch (error) {
    console.error('Book lookup failed', error.name);
    return sendJson(response, 500, { error: 'The lookup failed. Check the Node server and Atlas connection.' });
  }
});

server.listen(port, host, () => console.log(`Book lookup API listening at http://${host}:${port}`));
