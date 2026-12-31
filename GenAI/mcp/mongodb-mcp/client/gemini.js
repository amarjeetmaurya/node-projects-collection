const form = document.querySelector('#gemini-form');
const questionInput = document.querySelector('#question');
const buttons = form.querySelectorAll('button');
const status = document.querySelector('#gemini-status');
const output = document.querySelector('#gemini-output');
const answer = document.querySelector('#gemini-answer');
const toolLabel = document.querySelector('#gemini-tool-label');
const tool = document.querySelector('#gemini-tool');
const steps = document.querySelector('#gemini-steps');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const question = questionInput.value.trim();
  const via = event.submitter?.value ?? 'direct';

  if (!question) {
    status.textContent = 'Enter a bookstore question.';
    questionInput.focus();
    return;
  }

  for (const button of buttons) button.disabled = true;
  output.hidden = true;
  status.textContent = 'Asking Gemini…';

  try {
    const response = await fetch('http://127.0.0.1:4310/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, via }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);

    answer.textContent = data.answer;
    toolLabel.textContent = via === 'mcp' ? 'Tool discovered via MCP' : 'Tool defined in Node';
    tool.textContent = JSON.stringify(data.trace.tool, null, 2);
    steps.textContent = data.trace.steps.length
      ? JSON.stringify(data.trace.steps, null, 2)
      : 'Gemini did not request a tool call.';
    output.hidden = false;
    status.textContent = via === 'mcp' ? 'MCP mode completed.' : 'Direct tool mode completed.';
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Could not reach the Node API. Run npm start in mongodb-mcp and try again.'
      : error.message;
  } finally {
    for (const button of buttons) button.disabled = false;
  }
});
