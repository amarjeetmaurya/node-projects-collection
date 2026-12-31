import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  bookLookupDescription,
  bookLookupInput,
  bookLookupTool,
} from "./book-tool.js";
import { findBooksByAuthor } from "./db.js";
import { readMcpBooks, withMcpClient } from "./mcp-client.js";

const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const instructions =
  "Answer in plain text about the sample bookstore inventory. For an inventory lookup, use the tool with the author’s full name. Base the answer only on the books returned by the tool. If you need the author’s name, ask for clarification.";

async function runQuestion(question, tool, execute) {
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 20000, retryOptions: { attempts: 1 } },
  });
  const { $schema, ...parametersJsonSchema } = tool.inputSchema;
  const declaration = {
    name: tool.name,
    description: tool.description,
    parametersJsonSchema,
  };
  const config = {
    systemInstruction: instructions,
    tools: [{ functionDeclarations: [declaration] }],
  };
  const userMessage = { role: "user", parts: [{ text: question }] };
  const first = await ai.models.generateContent({
    model,
    contents: [userMessage],
    config,
  });
  const calls = first.functionCalls ?? [];
  const trace = { tool: declaration, steps: [] };

  if (!calls.length) {
    return {
      answer: first.text || "Gemini did not return an answer.",
      model,
      trace,
    };
  }

  const modelMessage = first.candidates?.[0]?.content;
  if (!modelMessage)
    throw new Error("Gemini did not return the tool call message.");

  const toolResponses = [];
  for (const { id, name, args } of calls) {
    const input = bookLookupInput.safeParse(args);
    const call = { name, arguments: args };
    const step =
      name === tool.name && input.success
        ? await execute({ name, arguments: input.data })
        : {
            response: {
              error:
                "Expected the book lookup tool with a nonempty author name.",
            },
          };

    trace.steps.push({ call, ...step });
    toolResponses.push({
      functionResponse: { id, name, response: step.response },
    });
  }

  // Keep the model message intact, including any signature attached to a tool call.
  const final = await ai.models.generateContent({
    model,
    contents: [
      userMessage,
      modelMessage,
      { role: "user", parts: toolResponses },
    ],
    config: {
      ...config,
      toolConfig: { functionCallingConfig: { mode: "NONE" } },
    },
  });

  return {
    answer: final.text || "Gemini did not return an answer after the lookup.",
    model,
    trace,
  };
}

export function askGemini(question, via) {
  if (via === "direct") {
    const tool = {
      name: bookLookupTool,
      description: bookLookupDescription,
      inputSchema: z.toJSONSchema(bookLookupInput, { io: "input" }),
    };
    return runQuestion(question, tool, async ({ arguments: { author } }) => ({
      response: { books: await findBooksByAuthor(author) },
    }));
  }

  return withMcpClient(async (client) => {
    const { tools } = await client.listTools();
    const tool = tools.find(({ name }) => name === bookLookupTool);
    if (!tool)
      throw new Error("The MCP server did not advertise the book lookup.");

    return runQuestion(question, tool, async (call) => {
      const mcpResult = await client.callTool(call);
      return { mcpResult, response: { books: readMcpBooks(mcpResult) } };
    });
  });
}
