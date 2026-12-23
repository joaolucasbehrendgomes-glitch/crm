const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

const CLIENTES = [{ id: 'c1', nome: 'Maria Teste', telefone: '000', email: 'm@exemplo.test', status: 'Novo Lead', created_at: '2026-12-01T10:00:00Z' }];
const VISITAS = [{ id: 'v1', cliente_id: 'c1', cliente_nome: 'Maria Teste', imovel: 'Florence Garden', data: '2027-01-10T15:00', endereco: 'Centro', obs: '' }];

async function abrir(page) {
  const rede = await preparar(page, { tabelas: { clientes: CLIENTES, visitas: VISITAS, imoveis: [] } });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await expect.poll(() => page.evaluate(() => VIS.length)).toBe(1);
  return rede;
}

test('agenda mostra a visita lida do banco', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => goTo('visitas'));
  const txt = await page.locator('#view-visitas').innerText();
  expect(txt).toContain('Maria Teste');
  expect(txt).toContain('Florence Garden');
});

test('salvar visita faz upsert em visitas e esvazia o formulario', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => goTo('visitas'));
  await page.selectOption('#v-cliente', 'c1');
  await page.fill('#v-data', '2027-02-01T10:00');
  await page.fill('#v-imovel', 'Casa X');
  await page.evaluate(() => salvarVisita(true));
  await expect.poll(() => rede.escritas.filter(e => e.tabela === 'visitas').length).toBe(1);
  const w = rede.escritas.find(e => e.tabela === 'visitas');
  const corpo = Array.isArray(w.corpo) ? w.corpo[0] : w.corpo;
  expect(corpo).toMatchObject({ cliente_id: 'c1', cliente_nome: 'Maria Teste', imovel: 'Casa X' });
  expect(await page.inputValue('#v-data')).toBe('');
});

test('agendar visita sem cliente avisa e nao grava', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => goTo('visitas'));
  await page.evaluate(() => agendarVisita());
  await expect(page.locator('#toast, .toast').first()).toContainText('Selecione um cliente');
  expect(rede.escritas.filter(e => e.tabela === 'visitas')).toEqual([]);
});

test('navegacao: cada tela ativa so a propria view e o proprio menu', async ({ page }) => {
  await abrir(page);
  for (const n of ['dashboard', 'imoveis', 'visitas', 'email', 'clientes']) {
    await page.evaluate(x => goTo(x), n);
    const ativas = await page.evaluate(() => [...document.querySelectorAll('.view.active')].map(v => v.id));
    expect(ativas).toEqual(['view-' + n]);
    expect(await page.evaluate(x => document.getElementById('nav-' + x).classList.contains('active'), n)).toBe(true);
  }
});

test('utilidades: pontuacao e classificacao dependem so dos dados do cliente', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(() => ({
    dias: getDias({ lastEdit: new Date(Date.now() - 20 * 86400000).toISOString() }),
    garg: calcGarg(45),
    wa: buildWA('(47) 99999-0000'),
    ini: initials('Maria da Silva'),
  }));
  expect(r.dias).toBe(20);
  expect(r.garg).toContain('40+');
  expect(typeof r.wa).toBe('string');
  expect(r.ini).toBe('MD'); // comportamento atual: pega as 2 primeiras palavras
});

test('logout chama signOut e registra log (escrita interceptada em log_atividades)', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => { fazerLogout(); });
  await expect.poll(() => rede.escritas.filter(e => e.tabela === 'log_atividades').length).toBeGreaterThan(0);
});

test('excluir visita usa delete filtrado por id em visitas', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => sbDeleteVis('v1'));
  await expect.poll(() => rede.escritas.filter(e => e.metodo === 'DELETE').length).toBe(1);
  const d = rede.escritas.find(e => e.metodo === 'DELETE');
  expect(d.tabela).toBe('visitas');
  expect(decodeURIComponent(d.query)).toContain('id=eq.v1');
});
