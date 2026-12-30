// Propostas na ficha do cliente. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', OUTRO = '00000000-0000-4000-8000-000000000002', XSS = '<img src=x onerror="window.furou=1">';
const cli = (id, nome, x = {}) => ({ id, user_id: EU, nome, status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...x });
const pro = (id, x = {}) => ({ id, user_id: EU, cliente_id: 'c1', imovel: 'Casa ' + id, valor: 850000, comissao_pct: 6, comissao_valor: 51000, situacao: 'Em análise', data: '2026-12-10', created_at: '2026-12-10T10:00:00Z', ...x });
async function abrir(page, propostas = [], x = {}) {
  const tabelas = { clientes: [cli('c1', 'Bruna', x), cli('c2', 'Caio')], imoveis: [{ id: 'i1', user_id: EU, nome: 'Casa Jurerê', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z' }], propostas };
  await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1')); const r = await preparar(page, { tabelas, guardar: true }); r.t = tabelas; await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(2); await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await page.evaluate(() => abrirFicha('c1')); return r;
}
const c = (page, k, id = 'c1') => page.locator(`#pro-${k}-${id}`), itens = page => page.locator('#propostas-c1 .pro-item'), escr = (r, m) => r.escritas.filter(e => e.tabela === 'propostas' && e.metodo === m);
const so = (page, metodo, fn) => page.route('**/rest/v1/propostas*', x => x.request().method() === metodo ? fn(x) : x.fallback());
test('cria com comissao em %: a conta acompanha o preco', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#propostas-c1')).toContainText('Nenhuma proposta');
  await c(page, 'imovel').fill('Casa Jurerê'); await c(page, 'pct').fill('6'); await c(page, 'valor').fill('850.000'); await expect(c(page, 'com')).toHaveValue('51.000'); await c(page, 'valor').fill('1,5 milhão'); await expect(c(page, 'com')).toHaveValue('90.000');
  await c(page, 'data').fill('2026-12-15'); await c(page, 'salvar').click(); await expect(itens(page)).toHaveCount(1); await expect(itens(page)).toContainText('Casa Jurerê'); await expect(itens(page)).toContainText('R$ 1.500.000'); await expect(itens(page)).toContainText('R$ 90.000 (6%)'); await expect(itens(page)).toContainText('15/12/2026');
  const g = [].concat(escr(r, 'POST')[0].corpo)[0]; expect(g).toMatchObject({ cliente_id: 'c1', imovel: 'Casa Jurerê', valor: 1500000, comissao_pct: 6, comissao_valor: 90000, situacao: 'Em análise', data: '2026-12-15' }); expect(g.id).toMatch(/^[0-9a-f-]{36}$/);
  await expect(c(page, 'valor')).toHaveValue(''); expect(r.escritas.filter(e => e.tabela === 'clientes')).toEqual([]);
});
test('comissao em dinheiro manda: o % so aparece como conta e o preco nao mexe nela', async ({ page }) => {
  const r = await abrir(page); await c(page, 'imovel').fill('X'); await c(page, 'valor').fill('800.000'); await c(page, 'pct').fill('5,5'); await expect(c(page, 'com')).toHaveValue('44.000'); await c(page, 'com').fill('40.000'); await expect(c(page, 'pct')).toHaveValue(''); await expect(c(page, 'conta')).toContainText('5%');
  await c(page, 'valor').fill('1.000.000'); await expect(c(page, 'com')).toHaveValue('40.000'); await c(page, 'salvar').click(); await expect.poll(() => escr(r, 'POST').length).toBe(1); expect([].concat(escr(r, 'POST')[0].corpo)[0]).toMatchObject({ valor: 1000000, comissao_pct: null, comissao_valor: 40000 });
});
test('sem comissao tambem salva; o que nao se entende avisa e nao salva', async ({ page }) => {
  const r = await abrir(page), ruim = async t => { await c(page, 'salvar').click(); await expect(page.locator('#toast')).toContainText(t); };
  await ruim('qual é o imóvel'); await c(page, 'imovel').fill('X'); await ruim('valor da proposta'); await c(page, 'valor').fill('1,5'); await ruim('valor da proposta'); await c(page, 'valor').fill('500.000');
  await c(page, 'pct').fill('101'); await ruim('Comissão'); await c(page, 'pct').fill('abc'); await ruim('Comissão'); await c(page, 'pct').fill(''); await c(page, 'com').fill('600.000'); await ruim('maior que'); expect(escr(r, 'POST')).toEqual([]);
  await c(page, 'com').fill(''); await c(page, 'salvar').click(); await expect(itens(page)).toHaveCount(1); expect([].concat(escr(r, 'POST')[0].corpo)[0]).toMatchObject({ comissao_pct: null, comissao_valor: null }); await expect(itens(page)).toContainText('sem comissão');
});
test('mudar a situacao e apagar; so diz que gravou se gravou', async ({ page }) => {
  const r = await abrir(page, [pro('p1'), pro('p2', { data: '2026-12-20', imovel: XSS })]); await expect(itens(page)).toHaveCount(2); await expect(itens(page).first().locator('.lem-texto')).toHaveText(XSS); expect(await page.evaluate(() => window.furou)).toBeUndefined();
  await itens(page).nth(1).getByRole('button', { name: 'Mudar' }).click(); await expect(c(page, 'valor')).toHaveValue('850.000'); await expect(c(page, 'pct')).toHaveValue('6'); await expect(c(page, 'com')).toHaveValue('51.000'); await c(page, 'sit').selectOption('Aceita'); await c(page, 'valor').fill('900.000');
  let volta = []; await so(page, 'PATCH', x => x.fulfill({ status: 200, contentType: 'application/json', json: volta })); await c(page, 'salvar').click(); await expect(page.locator('#toast')).toContainText('Não consegui'); await expect(itens(page).nth(1)).toContainText('Em análise'); await expect(c(page, 'valor')).toHaveValue('900.000');
  volta = [{ id: 'p1' }]; await c(page, 'salvar').click(); await expect(itens(page).nth(1)).toContainText('Aceita'); await expect(itens(page).nth(1)).toContainText('R$ 54.000 (6%)');
  let some = []; await so(page, 'DELETE', x => x.fulfill({ status: 200, contentType: 'application/json', json: some })); await itens(page).first().getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('#toast')).toContainText('Não consegui'); await expect(itens(page)).toHaveCount(2);
  some = [{ id: 'p2' }]; await itens(page).first().getByRole('button', { name: 'Apagar' }).click(); await expect(itens(page)).toHaveCount(1); await expect(page.locator('#toast')).toContainText('Lixeira');
});
test('queda de rede: repetir usa o mesmo id e, se ja tinha gravado, atualiza', async ({ page }) => {
  await abrir(page); const ids = []; let n = 0; const muda = [];
  await so(page, 'POST', x => { ids.push([].concat(x.request().postDataJSON())[0].id); return n++ ? x.fulfill({ status: 409, contentType: 'application/json', json: { code: '23505', message: 'duplicate key' } }) : x.abort(); }); await so(page, 'PATCH', x => { muda.push(new URL(x.request().url()).searchParams.get('id')); return x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: ids[0] }] }); });
  await c(page, 'imovel').fill('X'); await c(page, 'valor').fill('500.000'); await c(page, 'salvar').click(); await expect(page.locator('#toast')).toContainText('não respondeu', { timeout: 15000 }); await expect(c(page, 'valor')).toHaveValue('500.000');
  await c(page, 'salvar').click(); await expect(itens(page)).toHaveCount(1); expect(new Set(ids).size).toBe(1); expect(muda).toEqual(['eq.' + ids[0]]);
});
test('trocar de ficha durante a leitura: a resposta velha nao entra na outra', async ({ page }) => {
  await abrir(page); let solta; const espera = new Promise(r => solta = r);
  await so(page, 'GET', async x => { const u = new URL(x.request().url()).searchParams.get('cliente_id'); if (u === 'eq.c1') { await espera; return x.fulfill({ json: [pro('velha')] }).catch(() => {}); } return x.fulfill({ json: [pro('nova', { cliente_id: 'c2' })] }); });
  await page.evaluate(() => { abrirFicha('c1'); abrirFicha('c2'); }); await expect(page.locator('#propostas-c2')).toContainText('Casa nova'); solta(); await page.waitForTimeout(300); await expect(page.locator('#propostas-c2')).not.toContainText('Casa velha'); await expect(page.locator('#propostas-c2 .pro-item')).toHaveCount(1);
});
test('leitura falhou: avisa, nao diz que nao ha nenhuma', async ({ page }) => {
  await abrir(page); await so(page, 'GET', x => x.fulfill({ status: 404, contentType: 'application/json', json: { message: 'nao existe' } })); await page.evaluate(() => abrirFicha('c1')); await expect(page.locator('#propostas-c1')).toContainText('Não consegui ler');
});
test('Paraguai sem R$; ficha de outro corretor nao mostra propostas', async ({ page }) => {
  await abrir(page, [pro('p1')], { mercado: 'Paraguai' }); await expect(itens(page)).toContainText('850.000'); await expect(itens(page)).not.toContainText('R$'); await expect(c(page, 'form')).not.toContainText('R$');
  await page.evaluate(o => { DB.find(x => x.id === 'c2').userId = o; abrirFicha('c2'); }, OUTRO); await expect(page.locator('#nota-input-c2')).toBeVisible(); await expect(c(page, 'form', 'c2')).toHaveCount(0);
});
test('Lixeira mostra a proposta com o imovel e o cliente', async ({ page }) => {
  const r = await abrir(page); r.t.lixeira = [{ id: 'x', lote: '1', user_id: EU, tabela: 'propostas', excluido_em: new Date().toISOString(), imovel: 'Casa Y', cliente_id: 'c1' }]; await page.evaluate(() => goTo('lixeira')); await expect(page.locator('.lx-item')).toContainText('Proposta'); await expect(page.locator('.lx-item .ait-name')).toHaveText('Casa Y (Bruna)');
  expect(r.leituras.filter(l => l.tabela === 'lixeira').map(l => decodeURIComponent(l.url || l.query || '')).join()).toMatch(/imovel|^$/);
});
test('no iPhone o formulario cabe na tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await abrir(page, [pro('p1', { imovel: 'A'.repeat(200) })]); await expect(itens(page)).toBeVisible();
  for (const l of [c(page, 'form'), itens(page)]) await expect.poll(async () => { const b = await l.boundingBox(); return b.x >= 0 && b.x + b.width <= 390; }).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('#pro-form-c1 .fi,#pro-form-c1 button')].filter(e => !e.hidden).every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= 390 && r.width > 100; }))).toBe(true);
});
test('celular: restaurar na Lixeira com a ficha aberta traz a proposta de volta para a tela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); const r = await abrir(page, [pro('p1')]); await expect(itens(page)).toHaveCount(1); await so(page, 'DELETE', x => { r.t.propostas.length = 0; return x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: 'p1' }] }); });
  await itens(page).getByRole('button', { name: 'Apagar' }).click(); await expect(itens(page)).toHaveCount(0); r.t.lixeira = [{ id: 'x', lote: '1', user_id: EU, tabela: 'propostas', excluido_em: new Date().toISOString(), imovel: 'Casa p1', cliente_id: 'c1' }];
  await page.evaluate(() => goTo('lixeira')); r.t.propostas.push(pro('p1')); await page.locator('.lx-item button').click(); await expect(page.locator('#toast')).toContainText('Restaurado'); await page.evaluate(() => goTo('clientes')); await expect(itens(page)).toHaveCount(1);
});
test('reabrir a mesma ficha antes da resposta: a proposta guardada aparece', async ({ page }) => {
  const r = await abrir(page); let solta; const espera = new Promise(k => solta = k); await so(page, 'POST', async x => { const l = [].concat(x.request().postDataJSON())[0]; await espera; r.t.propostas.push({ ...l, created_at: '2026-12-30T10:00:00Z' }); return x.fulfill({ status: 201, contentType: 'application/json', json: [l] }); });
  await c(page, 'imovel').fill('X'); await c(page, 'valor').fill('500.000'); await c(page, 'salvar').click(); await page.evaluate(() => abrirFicha('c1')); await expect(page.locator('#propostas-c1')).toContainText('Nenhuma'); solta(); await expect(itens(page)).toHaveCount(1);
});
test('Mudar tem como desistir, e a proposta nova nao grava por cima da antiga', async ({ page }) => {
  const r = await abrir(page, [pro('p1')]); await expect(c(page, 'desistir')).toBeHidden(); await itens(page).getByRole('button', { name: 'Mudar' }).click(); await c(page, 'desistir').click(); await expect(c(page, 'desistir')).toBeHidden(); await expect(c(page, 'valor')).toHaveValue('');
  await c(page, 'imovel').fill('Nova'); await c(page, 'valor').fill('500.000'); await c(page, 'salvar').click(); await expect(itens(page)).toHaveCount(2); expect(escr(r, 'PATCH')).toEqual([]); expect(escr(r, 'POST').length).toBe(1);
});
test('apagar com a resposta perdida: diz que a internet nao respondeu e le de novo', async ({ page }) => {
  const r = await abrir(page, [pro('p1')]); await expect(itens(page)).toHaveCount(1); await so(page, 'DELETE', x => { r.t.propostas.length = 0; return x.abort(); }); await itens(page).getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('#toast')).toContainText('não respondeu', { timeout: 15000 }); await expect(itens(page)).toHaveCount(0);
});
test('centavos certos e ficha esvaziada no meio da gravacao', async ({ page }) => {
  await abrir(page); const erros = []; page.on('pageerror', e => erros.push(e.message)); await c(page, 'valor').fill('4.669.672,50'); await c(page, 'pct').fill('3'); await expect(c(page, 'com')).toHaveValue('140.090,18');
  let solta; const espera = new Promise(k => solta = k); await so(page, 'POST', async x => { await espera; return x.fulfill({ status: 201, contentType: 'application/json', json: [{ id: 'x' }] }); }); await c(page, 'imovel').fill('X'); await c(page, 'salvar').click(); await page.evaluate(() => { document.getElementById('pro-form-c1').remove(); }); solta(); await expect(page.locator('#toast')).toContainText('guardada'); await page.waitForTimeout(200); expect(erros).toEqual([]);
});
const perde = (page, r, grava) => { let n = 0; return so(page, 'POST', x => { const l = [].concat(x.request().postDataJSON())[0]; if (r.t.propostas.some(p => p.id === l.id)) return x.fulfill({ status: 409, contentType: 'application/json', json: { code: '23505', message: 'duplicate key' } }); r.t.propostas.push({ ...l, created_at: '2026-12-30T10:00:00Z' }); return n++ < grava ? x.abort() : x.fulfill({ status: 201, contentType: 'application/json', json: [l] }); }); };
const preencher = async (page, i, v) => { await c(page, 'imovel').fill(i); await c(page, 'valor').fill(v); await c(page, 'salvar').click(); };
test('gravou e a resposta caiu: a lista confirma, o formulario limpa e a seguinte nao entra no lugar', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#propostas-c1')).toContainText('Nenhuma'); await perde(page, r, 1); await preencher(page, 'Casa A', '500.000'); await expect(itens(page)).toHaveCount(1, { timeout: 15000 }); await expect(c(page, 'imovel')).toHaveValue(''); await expect(page.locator('#toast')).toContainText('guardada');
  await preencher(page, 'Casa B', '900.000'); await expect(itens(page)).toHaveCount(2); expect(r.t.propostas.map(p => p.imovel)).toEqual(['Casa A', 'Casa B']); expect(escr(r, 'PATCH')).toEqual([]);
});
test('sem internet nem para ler: tentar de novo fica na ficha; outro imovel nao entra no lugar do que ja gravou', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#propostas-c1')).toContainText('Nenhuma'); await perde(page, r, 1); let fora = true; await so(page, 'GET', x => fora ? x.abort() : x.fallback()); await preencher(page, 'Casa A', '500.000');
  await expect(page.locator('#propostas-c1')).toContainText('Não consegui ler', { timeout: 20000 }); await expect(c(page, 'imovel')).toHaveValue('Casa A'); await expect(c(page, 'salvar')).toBeEnabled(); fora = false; await preencher(page, 'Casa B', '900.000'); await expect(itens(page)).toHaveCount(2); expect(r.t.propostas.map(p => p.imovel)).toEqual(['Casa A', 'Casa B']);
});
test('botao Tentar de novo le a lista; Mudar nao apaga o que esta escrito e nao guardado', async ({ page }) => {
  await abrir(page, [pro('p1')]); let fora = true; await so(page, 'GET', x => fora ? x.fulfill({ status: 404, contentType: 'application/json', json: { message: 'x' } }) : x.fallback()); await page.evaluate(() => abrirFicha('c1')); await c(page, 'imovel').fill('Rascunho'); fora = false; await page.locator('#propostas-c1').getByRole('button', { name: 'Tentar de novo' }).click(); await expect(itens(page)).toHaveCount(1);
  await itens(page).getByRole('button', { name: 'Mudar' }).click(); await expect(page.locator('#toast')).toContainText('não guardada'); await expect(c(page, 'imovel')).toHaveValue('Rascunho');
});
test('corrigiu o valor e a repeticao tambem caiu: nao diz que guardou, e repetir atualiza a mesma', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#propostas-c1')).toContainText('Nenhuma'); await perde(page, r, 1); let fora = true, n = 0; await so(page, 'GET', x => fora ? x.abort() : x.fallback()); await so(page, 'PATCH', x => { if (!n++) return x.abort(); Object.assign(r.t.propostas[0], x.request().postDataJSON()); return x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: r.t.propostas[0].id }] }); });
  await preencher(page, 'Casa A', '500.000'); await expect(page.locator('#propostas-c1')).toContainText('Não consegui ler', { timeout: 20000 }); await expect(c(page, 'salvar')).toBeEnabled(); fora = false;
  await preencher(page, 'Casa A', '450.000'); await expect(itens(page)).toContainText('R$ 500.000', { timeout: 15000 }); await expect(c(page, 'salvar')).toBeEnabled(); await expect(page.locator('#toast')).toContainText('não respondeu'); await expect(c(page, 'valor')).toHaveValue('450.000');
  await c(page, 'salvar').click(); await expect(itens(page)).toContainText('R$ 450.000'); await expect(itens(page)).toHaveCount(1); expect(r.t.propostas.length).toBe(1);
});
