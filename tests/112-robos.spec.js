// Sistema interno: toda pagina do CRM pede para ficar fora dos buscadores (decisao do Joao, 30/12/2026).
const { test, expect } = require('@playwright/test');
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..');   // le a pasta, sem git: tools/rodar-original.sh copia os testes para fora do repositorio
const html = dir => fs.readdirSync(path.join(raiz, dir)).filter(f => f.endsWith('.html')).map(f => path.posix.join(dir, f));
const paginas = fs.readdirSync(raiz, { withFileTypes: true }).filter(d => d.isDirectory() && !['node_modules', 'test-results', 'tests'].includes(d.name) && !d.name.startsWith('.')).flatMap(d => html(d.name)).concat(html('.'));
test('ha paginas para conferir', () => { expect(paginas).toEqual(expect.arrayContaining(['index.html', 'sair.html'])); });
for (const p of paginas) test('noindex, nofollow em ' + p, async ({ request }) => {
  const r = await request.get('/' + p); expect(r.status()).toBe(200);
  const metas = (await r.text()).split('</head>')[0].match(/<meta name="robots"[^>]*>/g) || [];
  expect(metas).toEqual(['<meta name="robots" content="noindex, nofollow">']);
});
