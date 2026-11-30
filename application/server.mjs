import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const pages = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.mjs', ['app.mjs', 'text/javascript']],
  ['/analysis.mjs', ['analysis.mjs', 'text/javascript']]
]);
createServer(async (req, res) => {
  const page = pages.get(req.url);
  if (!page) return res.writeHead(404).end();
  try {
    const data = await readFile(new URL(page[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': page[1] }).end(data);
  } catch {
    res.writeHead(500).end('Could not load page.');
  }
}).listen(8080, '0.0.0.0');
