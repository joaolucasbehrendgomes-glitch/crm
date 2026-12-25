const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

const velho = '2026-12-01T10:00:00Z';
const lead = (id, extra = {}) => ({ id, nome: `Lead ${id}`, telefone: '48 99999-0000', status: 'Novo Lead', data_lead: '2020-05-01', created_at: velho, updated_at: velho, ...extra });

async function abrir(page, clientes, interacoes = [], opcoes = {}) {
  const rede = await preparar(page, { tabelas: { clientes, interacoes, visitas: [], imoveis: [] }, ...opcoes });
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => typeof DB !== 'undefined' && DB.length)).toBe(clientes.length);
  await page.evaluate(() => goTo('dashboard'));
  return rede;
}
const dias = n => new Date(Date.now() - n * 86400000).toISOString();
const nomes = page => page.locator('#dash-fila .ait-name').allInnerTexts();

test('ordena pela nota: ano mais novo, e-mail e regiao sobem', async ({ page }) => {
  await abrir(page, [lead('a'), lead('b', { data_lead: '2022-01-01' }), lead('c', { data_lead: '2022-01-01', email: 'x@exemplo.test', local: 'Centro' })]);
  await expect.poll(() => nomes(page)).toEqual(['Lead c', 'Lead b', 'Lead a']);
  await expect(page.locator('#dash-fila .ait-sub').first()).toContainText('região anotada');
});

test('fica fora: sem telefone, encerrado e quem teve contato nos ultimos 7 dias', async ({ page }) => {
  const agora = new Date().toISOString();
  await abrir(page, [
    lead('ok'), lead('semtel', { telefone: '' }), lead('perdido', { status: 'Perdido' }), lead('vendido', { status: 'Venda Fechada' }),
    lead('falei'), lead('editado', { updated_at: agora }), lead('antigo'),
  ], [{ cliente_id: 'falei', created_at: agora }, { cliente_id: 'antigo', created_at: velho }]);
  await expect.poll(async () => (await nomes(page)).sort()).toEqual(['Lead antigo', 'Lead ok']);
});

test('lista no maximo 20', async ({ page }) => {
  await abrir(page, Array.from({ length: 45 }, (_, i) => lead(`n${i}`)));
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(20);
});

test('Liguei grava a ligacao do usuario e tira o lead da lista', async ({ page }) => {
  const rede = await abrir(page, [lead('a'), lead('b', { data_lead: '2022-01-01' })], [], { guardar: true });
  await page.locator('#dash-fila .fila-liguei').first().click();
  await expect.poll(() => nomes(page)).toEqual(['Lead a']);
  const corpo = [].concat(rede.escritas.find(e => e.tabela === 'interacoes').corpo)[0];
  expect(corpo).toMatchObject({ cliente_id: 'b', tipo: 'ligacao', user_id: '00000000-0000-4000-8000-000000000001' });
});

test('se a ligacao nao grava, o lead continua na lista', async ({ page }) => {
  await abrir(page, [lead('a')]);
  await page.route('**/rest/v1/interacoes*', r => r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', json: { message: 'falhou' } }) : r.fallback());
  await page.locator('#dash-fila .fila-liguei').click();
  await expect(page.locator('body')).toContainText('Erro ao registrar a ligação');
  await expect(page.locator('#dash-fila .fila-liguei')).toBeEnabled();
});

test('quem nunca foi contatado vem antes de quem ja foi, mesmo com nota menor; o contato mais antigo volta primeiro', async ({ page }) => {
  const rede = await abrir(page, [
    lead('ha8', { data_lead: '2022-01-01', email: 'x@exemplo.test' }), lead('ha30', { data_lead: '2022-01-01', email: 'x@exemplo.test' }), lead('nunca'),
  ], [{ cliente_id: 'ha8', created_at: dias(8) }, { cliente_id: 'ha30', created_at: dias(30) }]);
  await expect.poll(() => nomes(page)).toEqual(['Lead nunca', 'Lead ha30', 'Lead ha8']);
  // a ordem depende de ler o historico inteiro: nao pode voltar a cortar por data
  expect(rede.leituras.filter(l => l.tabela === 'interacoes').some(l => l.query.includes('created_at=gte'))).toBe(false);
});

test('em proposta volta ao topo depois do descanso', async ({ page }) => {
  await abrir(page, [lead('frio'), lead('quente', { status: 'Em Proposta' })], [{ cliente_id: 'quente', created_at: dias(8) }]);
  await expect.poll(() => nomes(page)).toEqual(['Lead quente', 'Lead frio']);
});

test('ficha editada ha 8 dias nao ganha pontos sobre a importada', async ({ page }) => {
  await abrir(page, [lead('a'), lead('b', { updated_at: dias(8) })]);
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(2);
  const notas = await page.locator('#dash-fila .ait-right > span').allInnerTexts();
  expect(new Set(notas).size).toBe(1);
});

test('admin nao recebe na lista o lead de outro corretor', async ({ page }) => {
  await abrir(page, [lead('meu', { user_id: '00000000-0000-4000-8000-000000000001' }), lead('alheio', { user_id: '00000000-0000-4000-8000-000000000002' })]);
  await expect.poll(() => nomes(page)).toEqual(['Lead meu']);
});

test('le todas as interacoes, alem das primeiras 1000', async ({ page }) => {
  const muitas = Array.from({ length: 1500 }, () => ({ cliente_id: 'x', created_at: dias(1) }));
  muitas.push({ cliente_id: 'falei', created_at: dias(2) });
  await abrir(page, [lead('falei'), lead('livre')], muitas);
  await expect.poll(() => nomes(page)).toEqual(['Lead livre']);
});

test('nome com codigo aparece como texto', async ({ page }) => {
  await abrir(page, [lead('a', { nome: '<img src=x onerror="window.furou=1">', local: '"><img src=x onerror="window.furou=1">' })]);
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(1);
  await expect(page.locator('#dash-fila img')).toHaveCount(0);
  expect(await page.evaluate(() => window.furou)).toBeUndefined();
});

test('se nao conseguir ler os contatos, avisa e nao mostra lista', async ({ page }) => {
  await preparar(page, { tabelas: { clientes: [lead('a')], visitas: [], imoveis: [] } });
  await page.route('**/rest/v1/interacoes*', r => r.fulfill({ status: 500, contentType: 'application/json', json: { message: 'falhou' } }));
  await page.goto('/index.html');
  await expect(page.locator('#dash-fila')).toContainText('Não consegui ler');
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(0);
});

test('resposta antiga que chega depois nao passa por cima da nova', async ({ page }) => {
  await abrir(page, [lead('a')]);
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(1);
  let soltar, n = 0, segurando = null;
  const espera = new Promise(r => { soltar = r; });
  await page.route('**/rest/v1/interacoes*', async r => {
    const offset = new URL(r.request().url()).searchParams.get('offset');
    if (offset && offset !== '0') return r.fulfill({ status: 200, contentType: 'application/json', json: [] });
    if (++n === 1) { segurando = true; await espera; return r.fulfill({ status: 200, contentType: 'application/json', json: [] }); }
    return r.fulfill({ status: 200, contentType: 'application/json', json: [{ cliente_id: 'a', created_at: new Date().toISOString() }] });
  });
  await page.evaluate(() => { renderDash(); });
  await expect.poll(() => segurando).toBe(true);
  await page.evaluate(() => { renderDash(); });
  await expect(page.locator('#dash-fila')).toContainText('Ninguém na fila');
  soltar();
  await page.waitForTimeout(500);
  await expect(page.locator('#dash-fila .fila-item')).toHaveCount(0);
});
