// A small loopback-only site. No injected scripts or access to the repository.
'use strict';
const fs = require('node:fs');
const http = require('node:http');
const { once } = require('node:events');
const path = require('node:path');
const demo = require('./demo-mod.json');

async function serveDemo(port = 0) {
  const page = fs.readFileSync(path.join(__dirname, 'demo.html'));
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/mods.json') {
      res.writeHead(200, {
        'Content-Type': 'application/json',
        'Content-Disposition': 'attachment; filename="mods.json"',
      });
      return res.end(JSON.stringify({ kind: 'debug-overlay-mods', format: 1, origin, mods: [demo] }, null, 2));
    }
    if (req.url === '/' || req.url === '/other') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(page);
    }
    res.writeHead(404).end();
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  return { server, origin };
}

if (require.main === module) {
  serveDemo(Number(process.env.PORT || 4173)).then(({ origin }) => {
    console.log('Open ' + origin + '/ in a browser with Mods UI installed. Stop with Ctrl+C.');
  }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { serveDemo };
