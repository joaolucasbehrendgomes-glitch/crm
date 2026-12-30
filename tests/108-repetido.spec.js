// Cliente repetido: por telefone, e-mail e nome completo, no cadastro e na edicao. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001';
const cli = (id, nome, x = {}) => ({ id, user_id: EU, nome, telefone: null, email: null, status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...x });
async function abrir(page) {
  const clientes = [cli('c1', 'Bruna da Silva', { telefone: '(48) 99999-1234', email: 'bruna@exemplo.test' }), cli('c2', 'Caio Souza', { telefone: '48988887777' }), cli('c3', 'Caio Souza'), cli('c4', 'Maria'), cli('c5', 'Rui Paz', { telefone: '+595 981 123456' }), cli('c7', 'Fixo Antigo', { telefone: '(11) 5506-1234' }), cli('c6', 'De outro', { user_id: '00000000-0000-4000-8000-000000000002', telefone: '48977776666' })];
  const r = await preparar(page, { tabelas: { clientes } }); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(7); await expect(page.locator('#login-screen')).toHaveClass(/hidden/); return r;
}
const achar = (page, x) => page.evaluate(async x => (await import('./js/repetidos.js')).repetidos({ nome: '', telefone: '', email: '', ...x }).map(r => r.c.id + ':' + r.por.join('+')).join(), x);
test('telefone com e sem 9, com e sem 55, zero e operadora; DDD ou numero diferente nao', async ({ page }) => {
  await abrir(page);
  for (const t of ['48999991234', '4899991234', '5548999991234', '554899991234', '+55 (048) 99999-1234', '0 15 48 99999-1234', '0055 48 9999-1234', '99999-1234']) expect(await achar(page, { telefone: t }), t).toBe('c1:telefone');
  for (const t of ['47999991234', '48999991235', '1234', '', '48977776666']) expect(await achar(page, { telefone: t }), t).toBe('');
  expect(await achar(page, { telefone: '5506-1234' })).toBe('c7:telefone');
  for (const t of ['0981 123456', '595981123456']) expect(await achar(page, { telefone: t }), t).toBe('c5:telefone');
});
test('nome completo sem ligar para acento, maiuscula e "da"; nome solto nao avisa', async ({ page }) => {
  await abrir(page);
  for (const n of ['BRUNA SILVA', 'Bruna dá Silva', 'bruna da silva (Jurerê)']) expect(await achar(page, { nome: n }), n).toBe('c1:nome');
  for (const n of ['Maria', 'Bruna', 'Bruna Silveira']) expect(await achar(page, { nome: n }), n).toBe(''); expect(await achar(page, { email: ' BRUNA@exemplo.test' })).toBe('c1:e-mail');
});
test('editar: avisa so pelo que mudou, nunca pela propria ficha, e deixa salvar mesmo assim', async ({ page }) => {
  const r = await abrir(page), salvar = page.locator('.mf-save', { hasText: 'Salvar' }), patch = () => r.escritas.filter(e => e.tabela === 'clientes' && e.metodo === 'PATCH');
  await page.evaluate(() => openModal('c2')); await expect(page.locator('#f-nome')).toHaveValue('Caio Souza'); await page.locator('#f-obs').fill('outra'); await salvar.click(); await expect.poll(() => patch().length).toBe(1); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/);
  await page.evaluate(() => openModal('c2')); await page.locator('#f-tel').fill('48 9999-1234'); await page.locator('#f-email').focus(); await expect(page.locator('#f-repetido')).toContainText('Já existe: Bruna da Silva (mesmo telefone)');
  await salvar.click(); await expect(page.locator('#repetido-overlay')).toHaveClass(/open/); expect(patch().length).toBe(1);
  await page.getByRole('button', { name: /outra pessoa/ }).click(); await expect.poll(() => patch().length).toBe(2);
});
