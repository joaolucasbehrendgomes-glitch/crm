// Servidor estatico minimo para os testes (so localhost, so leitura). Sem dependencias.
const http = require('http'); const fs = require('fs'); const path = require('path');
const RAIZ = path.resolve(__dirname, '..'); const PORTA = Number(process.argv[2] || 4173);
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p.endsWith('/')) p += 'index.html';
  const f = path.resolve(RAIZ, '.' + p);
  if (!f.startsWith(RAIZ + path.sep) || f.includes(path.sep + 'node_modules' + path.sep + '.') || f.startsWith(path.join(RAIZ, '.git'))) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { res.writeHead(404); return res.end('nao achei'); }
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(d);
  });
}).listen(PORTA, '127.0.0.1', 1024);
