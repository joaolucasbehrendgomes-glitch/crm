const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

// 1000 antigos + 1547 importados de uma vez (mesma data de criacao). Dados inventados.
const CLIENTES = Array.from({ length: 2547 }, (_, i) => ({
  id: 'c' + String(i).padStart(5, '0'), nome: i === 2546 ? 'Zuleica Ultima' : 'Lead ' + i,
  email: 'lead' + i + '@exemplo.test', status: 'Novo Lead',
  created_at: i < 1000 ? new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString() : '2026-12-25T12:00:00Z',
}));

async function abrir(page, extra = {}) {
  const rede = await preparar(page, { tabelas: { clientes: CLIENTES, visitas: [], imoveis: [] }, ...extra });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  return rede;
}

test('tela, busca e e-mail em massa recebem os 2547 clientes', async ({ page }) => {
  const rede = await abrir(page);
  await expect.poll(() => page.evaluate(() => DB.length)).toBe(2547);
  expect(await page.evaluate(() => new Set(DB.map(c => c.id)).size)).toBe(2547);
  expect(await page.evaluate(() => getRows().length)).toBe(2547);
  await page.evaluate(() => { document.getElementById('global-search').value = 'zuleica'; onSearch(); });
  expect(await page.evaluate(() => getRows().map(c => c.nome))).toEqual(['Zuleica Ultima']);
  await page.evaluate(() => { goTo('email'); initEmail(); em2SelAll(true); });
  expect(await page.evaluate(() => em2GetSelected().length)).toBe(2547);
  const paginas = rede.leituras.filter(l => l.tabela === 'clientes' && l.query.includes('offset='));
  expect(paginas.length).toBeGreaterThanOrEqual(3);
  for (const l of paginas) expect(decodeURIComponent(l.query)).toContain('order=created_at.asc,id.asc');
  expect(rede.escritas).toEqual([]);
});

test('funciona mesmo se o banco entregar menos que 1000 por vez', async ({ page }) => {
  await abrir(page, { maxLinhas: 400 });
  await expect.poll(() => page.evaluate(() => DB.length)).toBe(2547);
});

test('se uma pagina falhar, avisa e nao mostra lista pela metade', async ({ page }) => {
  await abrir(page, { falharNoOffset: 1000 });
  await expect(page.locator('body')).toContainText('Erro ao carregar dados');
  expect(await page.evaluate(() => DB.length)).toBe(0);
});
