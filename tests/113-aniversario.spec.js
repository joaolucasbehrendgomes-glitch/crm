// Aniversario do cliente: campo na ficha e aviso no painel. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', OUTRO = '00000000-0000-4000-8000-000000000002', XSS = '<img src=x onerror="window.furou=1">';
const z = n => String(n).padStart(2, '0'), md = (d = new Date()) => `${z(d.getMonth() + 1)}-${z(d.getDate())}`, dias = n => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
const cli = (id, x = {}) => ({ id, user_id: EU, nome: 'Cliente ' + id, telefone: '47999990000', status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', nascimento: null, ...x });
async function abrir(page, clientes) {
  await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1'));
  const r = await preparar(page, { tabelas: { clientes, imoveis: [], visitas: [] } });
  await page.goto('/index.html'); await expect(page.locator('#login-screen')).toHaveClass(/hidden/); await expect.poll(() => page.evaluate(() => DB.length)).toBe(clientes.length); await page.evaluate(() => goTo('dashboard')); return r;
}
const bloco = page => page.locator('#dash-aniversarios'), campo = page => page.locator('#f-nasc'), aviso = page => page.locator('#toast');
const gravou = r => r.escritas.filter(e => e.tabela === 'clientes'), salvar = page => page.evaluate(() => saveClient());

test('le o que a pessoa escreve: com ano, sem ano, e recusa o que nao existe', async ({ page }) => {
  await abrir(page, []); const le = t => page.evaluate(t => { const v = lerNascimento(t, new Date(2026, 11, 30)); return v === undefined ? 'recusa' : v; }, t);
  for (const [t, v] of [['15/03', '--03-15'], ['15/03/1980', '1980-03-15'], [' 5/3/1980 ', '1980-03-05'], ['5-3', '--03-05'], ['15.03.1980', '1980-03-15'], ['29/02', '--02-29'], ['29/02/2000', '2000-02-29'], ['30/12/2026', '2026-12-30'], ['', null], ['  ', null]]) expect(await le(t), t).toBe(v);
  for (const t of ['31/12/2026', '15/03/2027', '15/03/80', '31/04', '30/02', '29/02/1981', '29/02/1900', '00/03', '15/00', '15/13', '03', '15 de março', '1980-03-15', '15/03/', '15/03/1899', '15/03/19800']) expect(await le(t), t).toBe('recusa');
});
test('o dia certo: vira a meia-noite do aparelho, e 29/02 cai em 28/02 no ano comum', async ({ page }) => {
  await abrir(page, []); const faz = (v, ...d) => page.evaluate(([v, d]) => fazHoje(v, new Date(...d)), [v, d]);
  expect(await faz('1980-03-15', 2027, 2, 15, 0, 0)).toBe(true); expect(await faz('--03-15', 2027, 2, 15, 23, 59)).toBe(true); expect(await faz('--03-15', 2027, 2, 14, 23, 59)).toBe(false); expect(await faz('--03-15', 2027, 2, 16, 0, 0)).toBe(false);
  expect(await faz('2000-02-29', 2027, 1, 28)).toBe(true); expect(await faz('2000-02-29', 2027, 2, 1)).toBe(false); expect(await faz('--02-29', 2028, 1, 28)).toBe(false); expect(await faz('--02-29', 2028, 1, 29)).toBe(true); expect(await faz('', 2027, 1, 28)).toBe(false);
});
test('painel mostra so quem faz hoje, meu e do mercado escolhido; idade so com ano', async ({ page }) => {
  const ano = new Date().getFullYear() - 40, r = await abrir(page, [cli('a', { nome: 'Ana ' + XSS, nascimento: `${ano}-${md()}` }), cli('b', { nome: 'Bia', nascimento: '--' + md(), telefone: '' }), cli('c', { nome: 'Caio', nascimento: '--' + md(dias(1)) }), cli('d', { nome: 'Davi' }), cli('e', { nome: 'Eva', user_id: OUTRO, nascimento: '--' + md() }), cli('f', { nome: 'Fabi', mercado: 'Paraguai', nascimento: '--' + md() })]);
  await page.evaluate(() => escolherMercado('Brasil')); await page.evaluate(() => goTo('dashboard')); await expect(bloco(page)).toBeVisible(); await expect(bloco(page)).toContainText('Aniversário hoje');
  const it = bloco(page).locator('.lem-item'); await expect(it).toHaveCount(2); await expect(it.nth(0)).toContainText('Ana ' + XSS); await expect(it.nth(0)).toContainText('Faz 40 anos'); await expect(it.nth(1)).toContainText('Bia'); await expect(it.nth(1)).not.toContainText('anos'); expect(await page.evaluate(() => window.furou)).toBeUndefined();
  const wa = bloco(page).locator('a'); await expect(wa).toHaveCount(1); await expect(wa).toHaveAttribute('href', 'https://wa.me/5547999990000');   // so abre a conversa, sem texto
  expect(await page.evaluate(() => !!(document.getElementById('dash-aniversarios').compareDocumentPosition(document.getElementById('dash-lembretes')) & 4))).toBe(true);
  await page.evaluate(() => escolherMercado('Paraguai')); await page.evaluate(() => goTo('dashboard')); await expect(it).toHaveCount(1); await expect(it).toContainText('Fabi');
  await page.evaluate(() => escolherMercado('Brasil')); await page.evaluate(() => goTo('dashboard')); await it.nth(1).getByRole('button', { name: 'Bia' }).click(); await expect(page.locator('.detail-name')).toHaveText('Bia'); expect(r.escritas.length).toBe(0);
});
test('sem ninguem hoje o bloco nao aparece; ao voltar para a aba no dia seguinte, aparece', async ({ page }) => {
  await abrir(page, [cli('c', { nome: 'Caio', nascimento: '--' + md(dias(1)) })]); await expect(bloco(page)).toBeHidden();
  await page.clock.setFixedTime(dias(1)); await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await expect(bloco(page)).toContainText('Caio');
});
test('ficha: mostra, muda so a data, limpa, e nao salva o que nao entendeu', async ({ page }) => {
  const r = await abrir(page, [cli('a', { nascimento: '1980-03-15' })]); await page.evaluate(() => abrirFicha('a')); await expect(page.locator('.detail-meta')).toContainText('🎂 15/03/1980');
  await page.evaluate(() => openModal('a')); await expect(campo(page)).toHaveValue('15/03/1980'); await campo(page).fill('31/02'); await salvar(page); await expect(aviso(page)).toContainText('Não entendi o aniversário'); await expect(page.locator('#modal-overlay')).toHaveClass(/open/); await expect(campo(page)).toBeFocused(); expect(gravou(r).length).toBe(0);
  await campo(page).fill('16/3'); await salvar(page); await expect.poll(() => gravou(r).length).toBe(1); expect(gravou(r)[0].corpo).toEqual({ nascimento: '--03-16' });
});
test('ficha: vazio apaga a data, cliente novo comeca vazio e grava a data', async ({ page }) => {
  const r = await abrir(page, [cli('a', { nascimento: '--03-15' })]); await page.evaluate(() => openModal('a')); await expect(campo(page)).toHaveValue('15/03'); await campo(page).fill(''); await salvar(page); await expect.poll(() => gravou(r).length).toBe(1); expect(gravou(r)[0].corpo).toEqual({ nascimento: null });
  await page.evaluate(() => { openModal('a'); document.getElementById('f-nasc').value = '01/01'; openModal(); }); await expect(campo(page)).toHaveValue(''); await page.fill('#f-nome', 'Nova Pessoa'); await campo(page).fill('07/09/1990'); await salvar(page);
  await expect.poll(() => gravou(r).length).toBe(2); const c = gravou(r)[1].corpo; expect((Array.isArray(c) ? c[0] : c).nascimento).toBe('1990-09-07');
});
