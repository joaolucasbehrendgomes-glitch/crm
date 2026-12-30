// Sistema interno: toda pagina do CRM pede para ficar fora dos buscadores (decisao do Joao, 30/12/2026).
const { test, expect } = require('@playwright/test');
const { execSync } = require('child_process');
const paginas = execSync('git ls-files "*.html"', { cwd: __dirname + '/..', encoding: 'utf8' }).trim().split('\n');
test('ha paginas para conferir', () => { expect(paginas).toEqual(expect.arrayContaining(['index.html', 'sair.html'])); });
for (const p of paginas) test('noindex, nofollow em ' + p, async ({ request }) => {
  const r = await request.get('/' + p); expect(r.status()).toBe(200);
  const metas = (await r.text()).split('</head>')[0].match(/<meta name="robots"[^>]*>/g) || [];
  expect(metas).toEqual(['<meta name="robots" content="noindex, nofollow">']);
});
