const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

test('sem sessao: mostra a tela de login e nao le nenhuma tabela', async ({ page }) => {
  const rede = await preparar(page, { logado: false });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toBeVisible();
  await expect(page.locator('#login-screen')).not.toHaveClass(/hidden/);
  expect(rede.leituras).toEqual([]);
  expect(rede.escritas).toEqual([]);
});

test('com sessao: esconde o login, le profiles, clientes e visitas e nao escreve nada', async ({ page }) => {
  const rede = await preparar(page, { tabelas: { clientes: [], visitas: [] } });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await expect.poll(() => rede.leituras.map(l => l.tabela)).toEqual(expect.arrayContaining(['profiles', 'clientes', 'visitas']));
  expect(rede.escritas).toEqual([]);
  expect(rede.externas.filter(h => !h.includes('fonts.g'))).toEqual([]);
});
