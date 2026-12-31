const api = 'http://127.0.0.1:4310/api/books';
const form = document.querySelector('#lookup');
const authorInput = document.querySelector('#author');
const buttons = form.querySelectorAll('button');
const output = document.querySelector('.output');
const status = document.querySelector('#status');
const matches = document.querySelector('#matches');
const books = document.querySelector('#books');
const tracePanel = document.querySelector('#trace');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const author = authorInput.value.trim();
  const via = event.submitter?.value ?? 'direct';
  const label = via === 'mcp' ? 'MCP' : 'Direct';

  if (!author) {
    status.textContent = 'Enter an author name.';
    authorInput.focus();
    return;
  }

  for (const button of buttons) button.disabled = true;
  output.setAttribute('aria-busy', 'true');
  matches.hidden = true;
  tracePanel.hidden = true;
  status.textContent = `Running ${label.toLowerCase()} lookup…`;

  try {
    const params = new URLSearchParams({ author, via });
    const response = await fetch(`${api}?${params}`);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);

    const items = data.books.map((book) => {
      const item = document.createElement('li');
      const title = document.createElement('strong');
      const authorName = document.createElement('span');
      title.textContent = book.title;
      authorName.textContent = book.author;
      item.append(title, authorName);
      return item;
    });
    books.replaceChildren(...items);
    matches.hidden = items.length === 0;

    if (data.trace) {
      for (const step of ['tools', 'call', 'result']) {
        document.getElementById(step).textContent = JSON.stringify(data.trace[step], null, 2);
      }
      tracePanel.hidden = false;
    }

    const count = items.length === 1 ? '1 book' : `${items.length} books`;
    status.textContent = `${label} lookup found ${count} for ${author}.`;
  } catch (error) {
    status.textContent = error instanceof TypeError
      ? 'Could not reach the Node API. Run npm start in mongodb-mcp and try again.'
      : error.message;
  } finally {
    output.setAttribute('aria-busy', 'false');
    for (const button of buttons) button.disabled = false;
  }
});
