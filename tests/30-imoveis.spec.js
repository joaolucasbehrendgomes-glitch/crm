const { test, expect } = require('@playwright/test');
const { preparar, USER } = require('./helpers');

const IMOVEIS = [
  { id: 'i1', nome: 'Florence Garden', tipo: 'Apartamento', bairro: 'Centro', valor: '1500000', suites: '3', user_id: USER.id, created_at: '2026-12-01T10:00:00Z' },
  { id: 'i2', nome: 'Casa de Outro', tipo: 'Casa', bairro: 'Pioneiros', valor: '900000', user_id: 'outro-usuario', created_at: '2026-12-02T10:00:00Z' },
];

async function abrir(page, perfilNivel) {
  const rede = await preparar(page, { tabelas: { clientes: [], visitas: [], imoveis: IMOVEIS } });
  await page.goto('/index.html');
  await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe(2);
  if (perfilNivel) await page.evaluate(n => { currentProfile = { ...currentProfile, nivel: n }; }, perfilNivel);
  return rede;
}

test('carrega imoveis e converte campos (origem_prop, user_id)', async ({ page }) => {
  await abrir(page);
  const im = await page.evaluate(() => IMOVEIS.find(x => x.id === 'i1'));
  expect(im).toMatchObject({ nome: 'Florence Garden', bairro: 'Centro', suites: '3', userId: USER.id });
});

test('tela de imoveis mostra os nomes', async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => goTo('imoveis'));
  const txt = await page.locator('#view-imoveis').innerText();
  expect(txt).toContain('Florence Garden');
  expect(txt).toContain('Casa de Outro');
});

test('quem pode editar imovel: dono ou admin', async ({ page }) => {
  await abrir(page, 'corretor');
  const r = await page.evaluate(() => ({ meu: podeEditarImovel(IMOVEIS.find(x => x.id === 'i1')), alheio: podeEditarImovel(IMOVEIS.find(x => x.id === 'i2')) }));
  expect(r).toEqual({ meu: true, alheio: false });
  await page.evaluate(() => { currentProfile = { ...currentProfile, nivel: 'admin' }; });
  expect(await page.evaluate(() => podeEditarImovel(IMOVEIS.find(x => x.id === 'i2')))).toBe(true);
});

test('salvar imovel faz upsert em imoveis com user_id do usuario logado', async ({ page }) => {
  const rede = await abrir(page);
  const err = await page.evaluate(() => sbSaveImovel({ id: 'i9', nome: 'Novo', valor: '10' }));
  expect(err).toBeNull();
  const w = rede.escritas.find(e => e.tabela === 'imoveis');
  expect(w.metodo).toBe('POST');
  const corpo = Array.isArray(w.corpo) ? w.corpo[0] : w.corpo;
  expect(corpo).toMatchObject({ id: 'i9', nome: 'Novo', user_id: USER.id });
});

test('excluir imovel sem permissao (banco devolve vazio) vira mensagem de erro', async ({ page }) => {
  await abrir(page);
  // a resposta falsa de DELETE traz lista vazia: o CRM interpreta como "sem permissao"
  const r = await page.evaluate(() => sbDeleteImovel('i2'));
  expect(r && r.message).toContain('sem permiss');
});
