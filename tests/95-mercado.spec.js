// Chave Brasil | Paraguai | Todos (25/12). Dados ficticios; banco falso.
const { test, expect } = require('@playwright/test');
const { preparar, USER } = require('./helpers');
const dias = n => new Date(Date.now() + n * 86400000).toISOString();
const lead = (id, mercado, extra = {}) => ({ id, user_id: USER.id, nome: `Lead ${id}`, email: `${id}@exemplo.test`, telefone: '48 99999-0000', status: 'Novo Lead', origem: mercado === 'Paraguai' ? 'Site Paraguai' : 'Lista de contatos', mercado, data_lead: '2021-05-01', created_at: dias(-300), updated_at: dias(-300), ...extra });
const imovel = (id, mercado) => ({ id, user_id: USER.id, nome: `Predio ${id}`, mercado, valor: 100, created_at: dias(-9) });
const base = () => ({ clientes: [lead('b1', 'Brasil'), lead('b2', 'Brasil', { status: 'Em Atendimento' }), lead('p1', 'Paraguai')], imoveis: [imovel('ib', 'Brasil'), imovel('ip', 'Paraguai')], visitas: [{ id: 'v1', user_id: USER.id, cliente_id: 'p1', data: dias(-2) }, { id: 'v2', user_id: USER.id, cliente_id: 'b1', data: dias(-2) }, { id: 'v3', user_id: USER.id, cliente_id: 'b1', data: dias(-3) }], interacoes: [], follow_ups: [],
  conversas: [{ id: 'cb', user_id: USER.id, canal: 'instagram', contato_nome: 'Do Brasil', mercado: 'Brasil' }, { id: 'cp', user_id: USER.id, canal: 'instagram', contato_nome: 'Do Paraguai', mercado: 'Paraguai' }],
  mensagens: ['cb', 'cp'].map(c => ({ conversa_id: c, user_id: USER.id, direcao: 'entrada', enviada_em: dias(-1) })), conversa_resumos: [] });
async function abrir(page, tabelas = base(), op = {}) { const r = await preparar(page, { tabelas, ...op }); await page.goto('/'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(tabelas.clientes.length); await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe(tabelas.imoveis.length); return r; }
const chave = (page, m) => page.locator('#mercado-chave button', { hasText: m }).click();
const nomes = page => page.evaluate(() => getRows().map(c => c.id).sort().join());

test('a chave filtra lista, painel, fila, numeros, conversas, imoveis, e-mail e reativacao', async ({ page }) => {
  await abrir(page); expect(await nomes(page)).toBe('b1,b2,p1');
  await page.evaluate(() => goTo('dashboard'));
  const total = page.locator('#dash-stats .stat-card').first().locator('.stat-val'), num = r => page.locator('#dash-numeros .stat-card', { hasText: r }).locator('.stat-val');
  for (const [m, ids, fila, conv, vis, im, reat] of [['Paraguai', 'p1', ['Lead p1'], ['Do Paraguai'], '1', ['ip'], ['p1']], ['Brasil', 'b1,b2', ['Lead b1', 'Lead b2'], ['Do Brasil'], '2', ['ib'], ['b1']], ['Todos', 'b1,b2,p1', ['Lead b1', 'Lead b2', 'Lead p1'], ['Do Brasil', 'Do Paraguai'], '3', ['ib', 'ip'], ['b1', 'p1']]]) {
    await chave(page, m); expect(await nomes(page)).toBe(ids);
    await expect(total).toHaveText(String(ids.split(',').length)); await expect(num('Conversas')).toHaveText(String(conv.length)); await expect(num('Visitas')).toHaveText(vis);
    await expect.poll(async () => (await page.locator('.fila-item .ait-name').allTextContents()).sort()).toEqual(fila);
    await expect.poll(async () => (await page.locator('.conversa-item .ait-name').allTextContents()).map(t => t.split(' · ')[0]).sort()).toEqual(conv);
    expect(await page.evaluate(() => [...document.querySelectorAll('#im-list [onclick^="openImovelModal"]')].map(b => b.getAttribute('onclick').match(/'(.+)'/)[1]).sort())).toEqual(im);
    expect(await page.evaluate(() => em2Contacts.crm.map(c => c.id.slice(4)).sort().join())).toBe(ids);
    await expect.poll(() => page.evaluate(() => [...document.querySelectorAll('#reat-corpo .reat-item b')].map(b => b.textContent.slice(5)).sort())).toEqual(reat);
    await expect(page.locator('#mercado-chave button[aria-pressed=true]')).toHaveText(m);
  }
});
test('a escolha fica guardada ao recarregar', async ({ page }) => {
  await abrir(page); await chave(page, 'Paraguai'); await page.reload(); await expect.poll(() => nomes(page)).toBe('p1'); await expect(page.locator('#mercado-chave .on')).toHaveText('Paraguai');
});
test('troca de mercado fecha a ficha de outro mercado e abre uma do escolhido', async ({ page }) => {
  await abrir(page); await page.evaluate(() => selectClient('b2')); await chave(page, 'Paraguai');
  await expect(page.locator('.detail-name')).toHaveText('Lead p1'); await expect(page.locator('.detail-meta')).toContainText('Paraguai');
});
test('lead novo: o canal do Paraguai marca Paraguai; canal neutro segue a chave; grava o mercado', async ({ page }) => {
  const r = await abrir(page); const m = page.locator('#f-mercado');
  await page.evaluate(() => openModal()); await expect(m).toHaveValue('Brasil');
  await page.locator('#f-origem').selectOption('Instagram @joaolucasparaguay'); await expect(m).toHaveValue('Paraguai'); await expect(m).toBeDisabled();
  await page.locator('#f-origem').selectOption('WhatsApp 47'); await expect(m).toHaveValue('Brasil'); await expect(m).toBeDisabled();
  await page.locator('#f-origem').selectOption('WhatsApp +595'); await page.locator('#f-nome').fill('Novo'); await page.evaluate(() => saveClient());
  await expect.poll(() => r.escritas.filter(e => e.tabela === 'clientes').map(e => [e.corpo.mercado, e.corpo.origem])).toEqual([['Paraguai', 'WhatsApp +595']]);
  await chave(page, 'Paraguai'); await page.evaluate(() => openModal()); await expect(m).toHaveValue('Paraguai'); await page.locator('#f-origem').selectOption('Indicação'); await expect(m).toHaveValue('Paraguai');
  await m.selectOption('Brasil'); await page.locator('#f-nome').fill('Daqui'); await page.evaluate(() => saveClient()); await expect(page.getByText('mude a chave do topo')).toBeVisible();
});
test('editar guarda o mercado e a origem que o agente gravou, mesmo fora da lista', async ({ page }) => {
  const t = base(); t.clientes[2].origem = 'joaolucas-paraguay.pages.dev'; const r = await abrir(page, t);
  await page.evaluate(() => { openModal('p1'); }); await expect(page.locator('#f-origem')).toHaveValue('joaolucas-paraguay.pages.dev'); await page.evaluate(() => saveClient());
  await expect.poll(() => r.escritas.filter(e => e.tabela === 'clientes').map(e => Object.keys(e.corpo))).toEqual([['nome']]);   // so vai o que mudou: mercado e origem ficam como estavam
  expect(await page.evaluate(() => { const c = DB.find(x => x.id === 'p1'); return [c.mercado, c.origem]; })).toEqual(['Paraguai', 'joaolucas-paraguay.pages.dev']);
  await page.evaluate(() => openModal()); await expect(page.locator('#f-origem')).toHaveValue(''); await expect(page.locator('#f-origem [data-extra]')).toHaveCount(0);
});
test('imovel: grava o mercado, nao mostra R$ no Paraguai, e so combina com lead do mesmo mercado', async ({ page }) => {
  const r = await abrir(page); await page.evaluate(() => { goTo('imoveis'); }); await expect(page.locator('#im-list')).toContainText('R$ 100'); await chave(page, 'Paraguai');
  await expect(page.locator('#im-list')).toContainText('Valor: 100'); await expect(page.locator('#im-list')).not.toContainText('R$');
  await page.evaluate(() => { openImovelModal('ip'); }); await expect(page.locator('#im-mercado')).toHaveValue('Paraguai'); await page.fill('#im-obs', 'nova'); await page.evaluate(() => saveImovel());
  await expect.poll(() => r.escritas.filter(e => e.tabela === 'imoveis').map(e => e.corpo)).toEqual([{ obs: 'nova' }]); expect(await page.evaluate(() => IMOVEIS.find(x => x.id === 'ip').mercado)).toBe('Paraguai');
  await page.evaluate(() => { goTo('clientes'); selectClient('p1'); }); await expect(page.locator('#match-list-p1')).not.toContainText('Predio ib');
});
test('quem foi desmarcado no e-mail continua desmarcado depois de trocar a chave', async ({ page }) => {
  await abrir(page); await page.evaluate(() => { em2SelAll(true); em2Contacts.crm.find(c => c.id === 'crm_b1').checked = false; }); await chave(page, 'Paraguai'); await chave(page, 'Brasil');
  expect(await page.evaluate(() => em2Contacts.crm.map(c => c.id + c.checked).sort())).toEqual(['crm_b1false', 'crm_b2true']);
});
test('reativacao: gemeo de outro mercado em atendimento segura a pessoa', async ({ page }) => {
  const t = base(); t.clientes = [lead('p1', 'Paraguai', { email: 'g@exemplo.test' }), lead('b1', 'Brasil', { email: 'g@exemplo.test', status: 'Em Atendimento' }), lead('p2', 'Paraguai')]; await abrir(page, t);
  await chave(page, 'Paraguai'); await page.evaluate(() => goTo('email')); await expect.poll(() => page.locator('#reat-corpo .reat-item b').allTextContents()).toEqual(['Lead p2']);
});
test('celular: a chave cabe na tela sem estourar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 }); await abrir(page);
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + '/merc-cel.png' });
  for (const m of ['Brasil', 'Paraguai', 'Todos']) await expect(page.locator('#mercado-chave button', { hasText: m })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= 360)).toBe(true); await expect(page.locator('.topbar-right > *').last()).toBeInViewport({ ratio: 1 });
  if (process.env.FOTO) await page.screenshot({ path: process.env.FOTO + '/merc-cel.png' });
});
test('computador: foto', async ({ page }) => { test.skip(!process.env.FOTO); await page.setViewportSize({ width: 1280, height: 800 }); await abrir(page); await chave(page, 'Paraguai'); await page.screenshot({ path: process.env.FOTO + '/merc-pc.png' }); });
test('chave no Paraguai: canal do Brasil grava Brasil; trocar para canal neutro guarda a escolha', async ({ page }) => {
  const r = await abrir(page); await chave(page, 'Paraguai'); const m = page.locator('#f-mercado'), gravou = () => r.escritas.filter(e => e.tabela === 'clientes').map(e => e.corpo.origem + '/' + e.corpo.mercado);
  for (const o of ['WhatsApp 47', 'Instagram @joaolucasjurere', 'Facebook Brasil', 'Site Brasil']) { await page.evaluate(() => openModal()); await page.locator('#f-origem').selectOption(o); await expect(m).toHaveValue('Brasil'); await page.locator('#f-nome').fill('n ' + o); await page.evaluate(() => saveClient()); await expect.poll(gravou).toContain(o + '/Brasil'); }
  await page.evaluate(() => openModal('p1')); await expect(m).toBeDisabled(); await page.locator('#f-origem').selectOption('Indicação'); await expect(m).toHaveValue('Paraguai'); await expect(m).toBeEnabled(); await page.evaluate(() => saveClient()); await expect.poll(gravou).toContain('Indicação/undefined'); expect(await page.evaluate(() => DB.find(x => x.id === 'p1').mercado)).toBe('Paraguai');   // o mercado nao mudou, entao nem vai
});
test('reativacao: mesmo e-mail nos dois mercados grava com a chave em qualquer um', async ({ page }) => {
  const t = base(); t.clientes = [lead('p1', 'Paraguai', { email: 'g@exemplo.test' }), lead('b1', 'Brasil', { email: 'g@exemplo.test', potencial: 'Forte', telefone: '48 98888-0000', data_lead: '2026-12-01', momento: 'Quer comprar' })]; const r = await abrir(page, t);
  await chave(page, 'Paraguai'); await page.evaluate(() => goTo('email')); await expect(page.locator('#reat-corpo .reat-item b')).toHaveText(['Lead p1']); await page.waitForTimeout(800);
  await page.getByRole('button', { name: 'Já enviei por fora' }).click(); await expect.poll(() => r.escritas.filter(e => e.tabela === 'follow_ups').length).toBeGreaterThan(0); await expect(page.locator('#reat-corpo .reat-item')).toHaveCount(0);
});
test('exportar segue a chave, e o Paraguai sai sem R$', async ({ page }) => {
  await abrir(page); await chave(page, 'Paraguai');
  const csv = t => page.evaluate(async t => { let b; const v = URL.createObjectURL; URL.createObjectURL = x => { b = x; return v.call(URL, x); }; exportExcel(t); URL.createObjectURL = v; return b.text(); }, t);
  const c = await csv('clientes'), i = await csv('imoveis'), v = await csv('visitas'); expect(c).toContain('Lead p1'); expect(c).not.toContain('Lead b1'); expect(i).toContain('Predio ip'); expect(i).not.toContain('Predio ib'); expect(v.trim().split('\n')).toHaveLength(2);
  const pdf = t => page.evaluate(t => { let h = ''; const w = window.open; window.open = () => ({ document: { write: x => { h += x; }, close() {} }, print() {} }); exportPDF(t); window.open = w; return h; }, t);
  const pi = await pdf('imoveis'); expect(pi).toContain('Predio ip'); expect(pi).not.toContain('Predio ib'); expect(pi).not.toContain('R$'); expect(await pdf('clientes')).not.toContain('Lead b1');
});
