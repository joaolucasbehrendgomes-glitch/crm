const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

const CLIENTES = [
  { id: 'c1', nome: 'Maria Teste', telefone: '000', email: 'maria@exemplo.test', status: 'Novo Lead', created_at: '2026-12-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' },
  { id: 'c2', nome: 'Joao Teste', telefone: '111', email: 'joao@exemplo.test', status: 'Em Proposta', created_at: '2026-12-02T10:00:00Z', updated_at: '2026-12-02T10:00:00Z' },
];

async function abrir(page, extra = {}) {
  const rede = await preparar(page, { tabelas: { clientes: CLIENTES, visitas: [], imoveis: [], ...extra } });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await expect.poll(() => page.evaluate(() => typeof DB !== 'undefined' && DB.length)).toBe(2);
  return rede;
}

test('lista os clientes lidos do banco (nomes aparecem na tela)', async ({ page }) => {
  await abrir(page);
  const texto = await page.locator('body').innerText();
  expect(texto).toContain('Maria Teste');
  expect(texto).toContain('Joao Teste');
});

test('converte campos do banco para o modelo interno (fromSB)', async ({ page }) => {
  await abrir(page);
  const c = await page.evaluate(() => DB.find(x => x.id === 'c2'));
  expect(c).toMatchObject({ nome: 'Joao Teste', status: 'Em Proposta', telefone: '111', email: 'joao@exemplo.test' });
});

test('salvar cliente novo faz upsert em clientes (interceptado, nada vai ao banco real)', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => openModal());
  await page.fill('#f-nome', 'Cliente Novo');
  await page.evaluate(() => saveClient());
  await expect.poll(() => rede.escritas.filter(e => e.tabela === 'clientes').length).toBeGreaterThan(0);
  const w = rede.escritas.find(e => e.tabela === 'clientes');
  expect(w.metodo).toBe('POST');
  expect(w.query).toContain('on_conflict=id');
  const corpo = Array.isArray(w.corpo) ? w.corpo[0] : w.corpo;
  expect(corpo.nome).toBe('Cliente Novo');
});

test('salvar cliente sem nome: comportamento ATUAL e um erro (atribuicao a const) e nada e gravado', async ({ page }) => {
  const rede = await abrir(page);
  const erros = [];
  page.on('pageerror', e => erros.push(String(e.message)));
  await page.evaluate(() => openModal());
  await page.fill('#f-nome', '');
  await page.evaluate(() => { saveClient().catch(e => window.__erroSalvar = String(e.message)); });
  await expect.poll(() => page.evaluate(() => window.__erroSalvar || '')).toMatch(/constant|const/i);
  expect(rede.escritas.filter(e => e.tabela === 'clientes')).toEqual([]);
});

test('excluir cliente usa delete filtrado por id em clientes', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => sbDeleteClient('c1'));
  await expect.poll(() => rede.escritas.filter(e => e.metodo === 'DELETE').length).toBe(1);
  const d = rede.escritas.find(e => e.metodo === 'DELETE');
  expect(d.tabela).toBe('clientes');
  expect(decodeURIComponent(d.query)).toContain('id=eq.c1');
});

test('dashboard conta os clientes por status', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => goTo('dashboard'));
  const txt = (await page.locator('#dash-stats').innerText()).replace(/\s+/g, ' ').toUpperCase();
  expect(txt).toBe('2 TOTAL 1 NOVO LEAD 0 ATENDIMENTO 1 EM PROPOSTA 0 FECHADAS 0 PERDIDOS');
});
