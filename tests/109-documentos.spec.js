// Documentos do imovel. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', OUTRO = '00000000-0000-4000-8000-000000000002', XSS = '<img src=x onerror="window.furou=1">.pdf';
const imo = (id, x = {}) => ({ id, user_id: EU, nome: 'Casa ' + id, mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', ...x });
const doc = (id, imovel_id, x = {}) => ({ id, imovel_id, user_id: EU, nome: `Doc ${id}.pdf`, caminho: `${EU}/${imovel_id}/${id}.pdf`, tamanho: 2500000, created_at: '2026-12-01T10:00:00Z', ...x });
async function abrir(page, docs = []) {
  const tabelas = { clientes: [{ id: 'c1', user_id: EU, nome: 'Bruna', status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }], imoveis: [imo('A'), imo('B')], imovel_documentos: docs };
  await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1')); const r = await preparar(page, { tabelas, guardar: true }); r.t = tabelas; await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe(2); await page.evaluate(() => goTo('imoveis')); return r;
}
const botao = (page, id) => page.locator(`.im-docs[onclick="verDocumentos('${id}')"]`), arq = (name, tam = 1000) => ({ name, mimeType: '', buffer: Buffer.alloc(tam, 1) });
test('lista so os do imovel, com endereco assinado e nome como texto; Esc fecha', async ({ page }) => {
  await abrir(page, [doc('d1', 'A', { nome: XSS }), doc('d2', 'B')]); await expect(botao(page, 'A')).toHaveText('📎1'); await botao(page, 'A').click();
  await expect(page.locator('#docs-lista .rep-item')).toHaveCount(1); await expect(page.locator('.doc-nome')).toHaveText(XSS); await expect(page.locator('#docs-lista')).toContainText('2,4 MB');
  const a = page.getByRole('link', { name: 'Abrir', exact: true }); expect(await a.getAttribute('href')).toContain('/object/sign/imoveis-documentos/'); expect(await a.getAttribute('rel')).toContain('noopener');
  await page.keyboard.press('Escape'); await expect(page.locator('#docs-overlay')).not.toHaveClass(/open/); expect(await page.evaluate(() => window.furou)).toBeUndefined();
});
test('anexar: sobe na pasta do corretor e guarda a linha; recusa tipo estranho, vazio e maior que 10 MB', async ({ page }) => {
  const r = await abrir(page); await botao(page, 'A').click(); await expect(page.locator('#docs-lista')).toContainText('Nenhum documento');
  await page.setInputFiles('#docs-campo', [arq('Escritura.PDF'), arq('programa.exe'), arq('vazio.pdf', 0), arq('grande.pdf', 10485761)]);
  await expect(page.locator('#docs-estado')).toContainText('programa.exe: use PDF'); await expect(page.locator('#docs-estado')).toContainText('vazio.pdf: está vazio'); await expect(page.locator('#docs-estado')).toContainText('grande.pdf: passa de 10 MB');
  const g = r.escritas.filter(e => e.tabela === 'imovel_documentos'), s = r.escritas.filter(e => e.tabela === 'storage'); expect(g.length).toBe(1); expect(s.length).toBe(1); const c = [].concat(g[0].corpo)[0];
  expect(c).toMatchObject({ imovel_id: 'A', nome: 'Escritura.PDF', tamanho: 1000 }); expect(c.caminho).toMatch(new RegExp(`^${EU}/A/[0-9a-f-]{36}\\.pdf$`)); expect(s[0].caminho).toBe('imoveis-documentos/' + c.caminho); await expect(botao(page, 'A')).toHaveText('📎1');
});
test('banco recusa a linha: avisa e tira o arquivo que ja tinha subido', async ({ page }) => {
  const r = await abrir(page); await page.route('**/rest/v1/imovel_documentos*', x => x.request().method() === 'POST' ? x.fulfill({ status: 403, contentType: 'application/json', json: { message: 'nao' } }) : x.fallback());
  await botao(page, 'A').click(); await page.setInputFiles('#docs-campo', [arq('a.pdf')]); await expect(page.locator('#docs-estado')).toContainText('a.pdf: não foi guardado'); expect(r.escritas.filter(e => e.tabela === 'storage').map(e => e.metodo)).toEqual(['POST', 'DELETE']);
});
test('apagar pergunta por cima da janela, so diz que apagou se apagou, e o arquivo fica para a Lixeira', async ({ page }) => {
  const r = await abrir(page, [doc('d1', 'A')]); let volta = []; await page.route('**/rest/v1/imovel_documentos*', x => { if (x.request().method() !== 'DELETE') return x.fallback(); if (volta.length) r.t.imovel_documentos.length = 0; return x.fulfill({ status: 200, contentType: 'application/json', json: volta }); });
  const apagar = async () => { await page.getByRole('button', { name: 'Apagar', exact: true }).first().click(); await page.locator('#confirm-input').fill('EXCLUIR'); await page.locator('#confirm-ok-btn').click(); };
  await botao(page, 'A').click(); await apagar(); await expect(page.locator('#toast')).toContainText('Não foi apagado'); await expect(page.locator('.doc-nome')).toHaveCount(1);
  volta = [{ id: 'd1' }]; await apagar(); await expect(page.locator('#docs-lista')).toContainText('Nenhum documento'); expect(r.escritas.filter(e => e.tabela === 'storage')).toEqual([]);
});
test('sem a tabela no banco os imoveis continuam aparecendo', async ({ page }) => {
  await abrir(page, [doc('d1', 'A')]); await page.route('**/rest/v1/imovel_documentos*', x => x.fulfill({ status: 404, contentType: 'application/json', json: { message: 'nao existe' } }));
  await page.reload(); await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe(2); await page.evaluate(() => goTo('imoveis')); await expect(botao(page, 'A')).toHaveText('📎'); await botao(page, 'A').click(); await expect(page.locator('#docs-lista')).toContainText('Não consegui ler');
});
test('contagem de documentos pendurada nao esconde os imoveis; o erro de um imovel nao aparece no outro', async ({ page }) => {
  await page.route('**/rest/v1/imovel_documentos*', () => {});
  const t = { clientes: [], imoveis: [imo('A'), imo('B')], imovel_documentos: [] }; await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1')); await preparar(page, { tabelas: t, guardar: true }); await page.route('**/rest/v1/imovel_documentos*', () => {});
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe(2); await page.evaluate(() => goTo('imoveis')); await expect(botao(page, 'A')).toBeVisible();
  await botao(page, 'A').click(); await page.setInputFiles('#docs-overlay input[type=file]', arq('ruim.exe')); await expect(page.locator('#docs-estado')).toContainText('ruim.exe');
  await page.evaluate(() => { fecharDocumentos(); verDocumentos('B'); }); await expect(page.locator('#docs-estado')).toHaveText('');
});
