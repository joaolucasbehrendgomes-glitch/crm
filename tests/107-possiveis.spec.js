// Possiveis clientes: parecer da IA na aba Conversas e respostas de e-mail de quem nao e cliente. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', XSS = '<img src=x onerror="window.furou=1">';
const conv = (id, dia, x = {}) => ({ id, user_id: EU, canal: 'whatsapp', cliente_id: null, contato_nome: 'Contato ' + id, contato_telefone: null, ultima_mensagem_em: `2026-12-${dia}T10:00:00Z`, created_at: '2026-12-10T15:00:00Z', mercado: 'Brasil', recusada_em: null, ...x });
const par = (conversa_id, cara_de_cliente, x = {}) => ({ conversa_id, resumo: 'Resumo ' + conversa_id, cara_de_cliente, motivo: 'Motivo ' + conversa_id, atualizado_em: '2026-12-29T10:00:00Z', ...x });
const resp = (envio_id, para, assunto = 'Casa na praia') => ({ envio_id, visto_em: '2026-12-29T10:00:00Z', emails_enviados: { para, assunto } });
async function abrir(page, tabelas) {
  tabelas = { clientes: [{ id: 'c1', user_id: EU, nome: 'Bruna Teste', telefone: null, email: 'Bruna@exemplo.test', status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z' }], ...tabelas };
  const r = await preparar(page, { tabelas }); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await expect(page.locator('#login-screen')).toHaveClass(/hidden/);
  await page.evaluate(() => goTo('conversas')); await expect(page.locator('#cx-abas button')).toHaveCount(3); return r;
}
test('quem tem cara de cliente vem primeiro, depois sem parecer, depois os outros', async ({ page }) => {
  await abrir(page, { conversas: [conv('nao', 29), conv('sem', 28), conv('sim1', 27), conv('sim2', 26)], conversa_pareceres: [par('nao', false), par('sim1', true), par('sim2', true, { motivo: XSS, resumo: XSS })], conversa_resumos: [{ conversa_id: 'sim1', resumo: 'Praia; 3 quartos' }] });
  await expect.poll(() => page.locator('.cx-item').evaluateAll(l => l.map(x => x.dataset.id))).toEqual(['sim1', 'sim2', 'sem', 'nao']);
  const um = page.locator('#cx-lista [data-id=sim1]'); await expect(um).toContainText('Tem cara de cliente'); await expect(um).toContainText('Motivo sim1'); await expect(um).toContainText('Resumo sim1'); await expect(um).toContainText('O que respondeu ao atendimento: Praia; 3 quartos');
  await expect(page.locator('#cx-lista [data-id=nao] .cx-parecer')).toHaveText('✖️ Não tem cara de cliente'); await expect(page.locator('#cx-lista [data-id=sem]')).toContainText('Ainda sem parecer');
  expect(await page.evaluate(() => window.furou)).toBeUndefined();
});
test('mensagem depois do parecer avisa que ele esta velho', async ({ page }) => {
  await abrir(page, { conversas: [conv('a', 30), conv('b', 28)], conversa_pareceres: [par('a', true), par('b', true)] });
  await expect(page.locator('#cx-lista [data-id=a]')).toContainText('Chegou mensagem depois'); await expect(page.locator('#cx-lista [data-id=b]')).not.toContainText('Chegou mensagem depois');
});
test('aprovar leva o resumo para a ficha e nada e gravado antes de salvar', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a', 28)], conversa_pareceres: [par('a', true)] }); await page.getByRole('button', { name: 'Aprovar como lead' }).click();
  await expect(page.locator('#f-obs')).toHaveValue('Resumo da conversa: Resumo a'); expect(r.escritas.filter(e => e.tabela !== 'log_atividades')).toEqual([]);
});
test('e-mail: so quem respondeu e nao e cliente; aprovar abre a ficha; nao aprovar some', async ({ page }) => {
  const r = await abrir(page, { conversas: [], email_respostas: [resp(1, 'Novo@exemplo.test'), resp(2, 'bruna@exemplo.test'), resp(3, 'novo@exemplo.test'), resp(4, 'fora@exemplo.test')], emails_nao_aprovados: [{ para: 'fora@exemplo.test' }] });
  const item = page.locator('[data-para]'); await expect(item).toHaveCount(1); await expect(item).toContainText('novo@exemplo.test'); await expect(page.locator('#cx-abas button').first()).toHaveText('Possíveis clientes (1)');
  expect(r.leituras.find(l => l.tabela === 'email_respostas').query).toContain('como=eq.respondeu');
  await item.getByRole('button', { name: 'Aprovar como lead' }).click(); await expect(page.locator('#f-email')).toHaveValue('novo@exemplo.test'); await page.keyboard.press('Escape');
  await item.getByRole('button', { name: 'Não aprovar' }).click(); await expect(item).toHaveCount(0); expect(r.escritas.filter(e => e.tabela === 'emails_nao_aprovados').map(e => e.corpo)).toEqual([{ para: 'novo@exemplo.test' }]);
});
test('sem os pareceres no banco a tela continua funcionando', async ({ page }) => {
  await page.route('**/rest/v1/conversa_pareceres*', x => x.fulfill({ status: 404, contentType: 'application/json', json: { message: 'nao existe' } }));
  await abrir(page, { conversas: [conv('a', 28)] }); await expect(page.locator('#cx-lista [data-id=a]')).toContainText('Ainda sem parecer');
});
