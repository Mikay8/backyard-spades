// Zero-dependency static server for the Expo web export (dist/).
// Used in production on Railway: build runs `npm run build:web`, then
// `node server.js` serves dist/ on $PORT with SPA fallback to index.html.
// Mirrors Flapjack21's server.js.
const fs = require('fs');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, 'dist');
const PORT = process.env.PORT || 8080;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
};

const TITLE = 'Backyard Spades — pick a family partner, promise your rounds, win the backyard';
const DESCRIPTION =
  'Backyard Spades — pick a family partner, promise your rounds, win the backyard. Points only — no real-money gambling.';

function sendFile(req, res, filePath, status = 200) {
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  // Hashed bundles/assets can cache forever; HTML must stay fresh so a new
  // deploy shows up immediately.
  const cache = ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable';
  if (ext !== '.html') {
    // Byte ranges: Safari won't play (or loop) audio from a server without them.
    const size = fs.statSync(filePath).size;
    const headers = { 'Content-Type': type, 'Cache-Control': cache, 'Accept-Ranges': 'bytes' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (m && (m[1] || m[2])) {
      let start = m[1] ? Number(m[1]) : size - Number(m[2]);
      let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
      start = Math.max(0, start);
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
    res.writeHead(status, { ...headers, 'Content-Length': size });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(filePath).pipe(res);
    return;
  }
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': cache });
  // The Expo static export ships no <title>/<meta description> (the app
  // sets the tab title at runtime via expo-router Head). Inject static
  // ones here so crawlers and link previews see them too.
  let html = fs.readFileSync(filePath, 'utf8');
  if (!html.includes('<title')) {
    html = html.replace(
      '<head>',
      `<head><title>${TITLE}</title><meta name="description" content="${DESCRIPTION}"/>`,
    );
  }
  res.end(html);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const safe = path.normalize(path.join(ROOT, urlPath));
  if (!safe.startsWith(ROOT)) {
    res.writeHead(403).end();
    return;
  }
  // Exact file, then directory index, then the SPA entry point.
  if (fs.existsSync(safe) && fs.statSync(safe).isFile()) return sendFile(req, res, safe);
  const asHtml = safe + '.html';
  if (fs.existsSync(asHtml)) return sendFile(req, res, asHtml);
  const dirIndex = path.join(safe, 'index.html');
  if (fs.existsSync(dirIndex)) return sendFile(req, res, dirIndex);
  // Unknown page: the app's 404 screen, with a real 404 status. Asset-looking
  // paths (with an extension) get a plain 404 instead of HTML.
  if (path.extname(urlPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  const notFound = path.join(ROOT, '+not-found.html');
  if (fs.existsSync(notFound)) return sendFile(req, res, notFound, 404);
  return sendFile(req, res, path.join(ROOT, 'index.html'));
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Backyard Spades web serving dist/ on port ${PORT}`);
});
