const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

test('login com campos vazios mostra aviso e nao chama a rede', async ({ page }) => {
  const rede = await preparar(page, { logado: false });
  await page.goto('/index.html');
  await page.click('.login-btn');
  await expect(page.locator('#login-err')).toContainText('Preencha e-mail e senha');
  expect(rede.leituras).toEqual([]);
});

test('login com senha errada mostra a mensagem atual de erro', async ({ page }) => {
  await preparar(page, { logado: false, loginOk: false });
  await page.goto('/index.html');
  await page.fill('#login-user', 'teste@exemplo.test');
  await page.fill('#login-pass', 'qualquer');
  await page.click('.login-btn');
  await expect(page.locator('#login-err')).toContainText('E-mail ou senha incorretos');
  await expect(page.locator('#login-screen')).not.toHaveClass(/hidden/);
});

test('login correto esconde a tela de login e carrega clientes e visitas', async ({ page }) => {
  const rede = await preparar(page, { logado: false, loginOk: true, tabelas: { clientes: [], visitas: [] } });
  await page.goto('/index.html');
  await page.fill('#login-user', 'teste@exemplo.test');
  await page.fill('#login-pass', 'qualquer');
  await page.click('.login-btn');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/, { timeout: 10000 });
  await expect.poll(() => rede.leituras.map(l => l.tabela)).toEqual(expect.arrayContaining(['clientes', 'visitas']));
  expect(rede.escritas.filter(e => e.tabela !== 'log_atividades')).toEqual([]);
});
