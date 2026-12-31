// Defeitos achados pelo segundo agente nos 6 essenciais: cada um tem aqui o seu teste.
const { test, expect } = require('@playwright/test'); const { preparar, linhasDeFotos, gravarFotosFalso, uid, fotoDe } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), arq = n => ({ name: n, mimeType: 'image/png', buffer: PNG });
const cli = (id, nome, x = {}) => ({ id, user_id: EU, nome, status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...x }), imo = (id, x = {}) => ({ id, user_id: EU, nome: 'Imovel ' + id, tipo: 'Casa', bairro: 'Centro', valor: 1000000, created_at: '2026-12-01T10:00:00Z', ...x });
async function abrir(page, t, tela, antes) { t = { clientes: [cli('c1', 'Bruna Teste')], ...t }; const r = await preparar(page, { tabelas: t }); if (antes) await antes(); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(t.clientes.length); await expect(page.locator('#login-screen')).toHaveClass(/hidden/); await expect.poll(() => page.evaluate(() => IMOVEIS.length)).toBe((t.imoveis || []).length); if (tela) await page.evaluate(x => goTo(x), tela); return r; }
const fotosGravadas = r => r.escritas.filter(e => e.caminho === '/rest/v1/rpc/gravar_fotos_imovel').map(e => e.corpo);
const gravou = (r, t, m) => r.escritas.filter(e => e.tabela === t && (!m || e.metodo === m)).map(e => [].concat(e.corpo)[0]);

test('fotos subindo: a ficha fica travada, nada se perde e nada fecha', async ({ page }) => {
  const r = await abrir(page, { imoveis: [imo(uid('A')), imo(uid('B'))], imovel_fotos: linhasDeFotos('A', [fotoDe('A', 1), fotoDe('A', 2)]) }, 'imoveis'); let solta; const espera = new Promise(s => { solta = s; });
  await page.route('**/storage/v1/object/imoveis-fotos/**', async x => { if (x.request().method() === 'POST') await espera; return x.fallback(); });
  await page.evaluate(i => openImovelModal(i), uid('A')); await page.locator('#im-fotos-campo').setInputFiles([arq('n.png')]); await expect(page.locator('.foto-item')).toHaveCount(3); await page.locator('#im-salvar').click(); await expect(page.locator('#im-salvar')).toHaveText('Enviando foto 1 de 1...');
  await page.keyboard.press('Escape'); await page.mouse.click(3, 3); await page.locator('[data-tira="0"]').click({ force: true, timeout: 1000 }).catch(() => {}); await expect(page.locator('#sair-overlay')).not.toHaveClass(/open/); await expect(page.locator('#imovel-modal-overlay')).toHaveClass(/open/); await expect(page.locator('.foto-item')).toHaveCount(3);
  solta(); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/); expect(gravou(r, 'imoveis')).toEqual([]); expect(fotosGravadas(r)).toHaveLength(1); expect(fotosGravadas(r)[0].p_quero).toEqual([fotoDe('A', 1), fotoDe('A', 2), expect.stringContaining(uid('A') + '/')]); expect(await page.evaluate(() => IMOVEIS.map(i => i.id).sort())).toEqual([uid('A'), uid('B')]);
  await page.evaluate(i => openImovelModal(i), uid('B')); await expect(page.locator('#im-salvar')).toHaveText(/Salvar/); await page.locator('#im-obs').fill('livre de novo'); await page.locator('#im-salvar').click(); await expect.poll(() => gravou(r, 'imoveis')[0]).toEqual({ obs: 'livre de novo' });
});
test('aba aberta ha tempo: grava so o que mudou, e junta as fotos dos dois aparelhos', async ({ page }) => {
  const im = imo(uid('A')), t = { imoveis: [im], imovel_fotos: linhasDeFotos('A', [fotoDe('A', 1), fotoDe('A', 2)]), clientes: [cli('c1', 'Bruna Teste', { user_id: 'outro-corretor', obs: 'x' })] }; const r = await abrir(page, t, 'imoveis'); Object.assign(im, { situacao: 'Vendido' }); t.imovel_fotos.splice(0, 9, ...linhasDeFotos('A', [fotoDe('A', 2), fotoDe('A', 3)]));
  await page.evaluate(i => openImovelModal(i), uid('A')); await page.locator('#im-obs').fill('nova'); await page.locator('#im-salvar').click(); await expect.poll(() => gravou(r, 'imoveis')).toEqual([{ obs: 'nova' }]); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  expect(fotosGravadas(r)).toEqual([]); t.imovel_fotos.splice(0, 9, ...linhasDeFotos('A', [fotoDe('A', 2), fotoDe('A', 4)]));   // o outro aparelho tirou a 1 e pos a 4
  await page.evaluate(i => openImovelModal(i), uid('A')); await page.locator('#im-fotos-campo').setInputFiles([arq('n.png')]); await expect(page.locator('.foto-item')).toHaveCount(3); await page.locator('#im-salvar').click(); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/); expect(fotosGravadas(r)[0]).toMatchObject({ p_quero: [fotoDe('A', 1), fotoDe('A', 2), expect.stringContaining(EU + '/' + uid('A') + '/')], p_eram: [fotoDe('A', 1), fotoDe('A', 2)] }); expect(await page.evaluate(() => IMOVEIS[0].fotos)).toEqual([fotoDe('A', 2), expect.stringContaining(EU + '/' + uid('A') + '/'), fotoDe('A', 4)]); expect(gravou(r, 'imoveis')).toHaveLength(1);
  await page.evaluate(() => openModal('c1')); await page.locator('#f-obs').fill('y'); await page.evaluate(() => saveClient()); expect(gravou(r, 'clientes')).toEqual([{ obs: 'y' }]); expect(await page.evaluate(() => DB[0].userId)).toBe('outro-corretor'); await expect(page.locator('#toast')).toContainText('Atualizado');
});
test('editar o que ja foi apagado em outro aparelho avisa, e a ficha continua aberta', async ({ page }) => {
  await abrir(page, { imoveis: [imo('A')] }, 'imoveis'); for (const t of ['imoveis', 'clientes']) await page.route(`**/rest/v1/${t}*`, x => x.request().method() === 'PATCH' ? x.fulfill({ status: 200, contentType: 'application/json', json: [] }) : x.fallback());
  await page.evaluate(() => openImovelModal('A')); await page.locator('#im-obs').fill('z'); await page.locator('#im-salvar').click(); await expect(page.locator('#toast')).toContainText('já não existe'); await expect(page.locator('#imovel-modal-overlay')).toHaveClass(/open/); await expect(page.locator('#im-obs')).toHaveValue('z'); await page.evaluate(() => closeImovelModal());
  await page.evaluate(() => { openModal('c1'); document.getElementById('f-obs').value = 'w'; return saveClient(); }); await expect(page.locator('#modal-overlay')).toHaveClass(/open/); await expect(page.locator('#f-obs')).toHaveValue('w');
});
test('juntar a este: pergunta antes de largar o que foi digitado', async ({ page }) => {
  const r = await abrir(page, { clientes: [cli('c1', 'Bruna Teste', { telefone: '48999991234' })], conversas: [{ id: 'v1', user_id: EU, canal: 'whatsapp', contato_nome: 'Bru', contato_telefone: '5548999991234', mercado: 'Brasil', created_at: '2026-12-01T10:00:00Z', ultima_mensagem_em: '2026-12-01T10:00:00Z' }] }, 'conversas');
  await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await page.locator('#f-obs').fill('digitei isto'); await page.evaluate(() => saveClient()); await page.locator('#repetido-lista button').click(); await expect(page.locator('#sair-overlay')).toHaveClass(/open/); expect(r.escritas).toEqual([]); await page.locator('#sair-ficar').click(); await expect(page.locator('#f-obs')).toHaveValue('digitei isto');
  await page.evaluate(() => saveClient()); await page.locator('#repetido-lista button').click(); await page.locator('#sair-sim').click(); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/); expect(r.escritas.map(e => e.corpo)).toEqual([{ p_conversa_id: 'v1', p_cliente_id: 'c1' }]);
});
test('compativeis: so o tipo ja basta; muito fora do valor nao aparece', async ({ page }) => {
  await abrir(page, { clientes: [cli('c1', 'Bruna', { procura_tipos: ['Casa'] }), cli('c2', 'Caio', { procura_tipos: ['Casa'], procura_valor_max: 500000, procura_regiao: 'Centro' })], imoveis: [imo('A', { valor: 9000000 })] });
  await page.evaluate(() => abrirFicha('c1')); await expect(page.locator('#match-list-c1 .match-card')).toHaveCount(1); await page.evaluate(() => abrirFicha('c2')); await expect(page.locator('#match-list-c2 .match-card')).toHaveCount(0);
});
test('lembretes: leitura que falhou se recupera ao abrir o painel', async ({ page }) => {
  let falha = true; await abrir(page, { lembretes: [{ id: 'l1', user_id: EU, cliente_id: 'c1', texto: 'Ligar ja', quando: new Date(Date.now() + 36e5).toISOString() }] }, null, () => page.route('**/rest/v1/lembretes*', x => falha ? x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }) : x.fallback()));
  await expect(page.locator('#dash-lembretes')).toContainText('Não consegui'); falha = false; await page.evaluate(() => goTo('dashboard')); await expect(page.locator('#dash-lembretes')).toContainText('Ligar ja');
});
test('layouts A e B: o botao abre a ficha com lembretes, e o layout escolhido volta', async ({ page }) => {
  await abrir(page, {}, 'clientes'); for (const l of ['a', 'b']) {
    await page.evaluate(x => setLayout(x), l); await page.locator(`#vc-${l} [aria-label="Abrir a ficha e os lembretes"]`).first().click(); await expect(page.locator('#lem-texto-c1')).toBeVisible(); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/); expect(await page.evaluate(() => localStorage.getItem('crm_layout'))).toBe(l);
    await page.getByRole('button', { name: 'Voltar para a lista' }).click(); await expect(page.locator('#vc-' + l)).toBeVisible(); await expect(page.locator('#vc-c')).toBeHidden(); }
});
test('telefone com (0) e do Paraguai com 0 contam como o mesmo', async ({ page }) => {
  await abrir(page, { clientes: [cli('c1', 'A', { telefone: '+55 (0)48 99999-1234' }), cli('c2', 'B', { telefone: '+595 (0)981 123456' })] });
  expect(await page.evaluate(async () => { const { repetidos } = await import('./js/repetidos.js'); return ['48999991234', '+595 981 123456', '0981 123456', '47999991234'].map(telefone => repetidos({ telefone }).map(x => x.c.id).join()); })).toEqual(['c1', 'c2', 'c2', '']);
});
test('recusada que escreve de novo aparece marcada', async ({ page }) => {
  const v = (id, x) => ({ id, user_id: EU, canal: 'whatsapp', contato_nome: id, mercado: 'Brasil', recusada_em: '2026-12-02T10:00:00Z', created_at: '2026-12-01T10:00:00Z', ...x }); await abrir(page, { conversas: [v('v1', { ultima_mensagem_em: '2026-12-03T10:00:00Z' }), v('v2', { ultima_mensagem_em: '2026-12-01T10:00:00Z' })] }, 'conversas');
  await page.getByRole('button', { name: /Não aprovadas \(2\) 🔔/ }).click(); await expect(page.locator('.cx-item').filter({ hasText: 'Escreveu depois' })).toHaveCount(1);
});
test('imoveis abertos logo no inicio ja trazem o proprietario', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1')); await preparar(page, { tabelas: { clientes: [cli('c1', 'Bruna')], imoveis: [imo('A')], imovel_proprietarios: [{ imovel_id: 'A', nome: 'Dono Teste', telefone: '48999990000' }] } }); await page.route('**/rest/v1/imovel_proprietarios*', async x => { await new Promise(s => setTimeout(s, 700)); return x.fallback(); });
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await page.evaluate(() => goTo('imoveis')); await expect(page.locator('.im-prop')).toContainText('Dono Teste');
});
test('internet pendurada: depois do prazo destrava com tudo digitado, e salvar de novo nao duplica nem reenvia foto', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T12:00:00Z') }); const ids = { clientes: [], imoveis: [] }; let pendura = true; const r = await abrir(page, {}, 'imoveis');
  for (const t of ['clientes', 'imoveis']) await page.route(`**/rest/v1/${t}*`, x => { if (x.request().method() !== 'POST') return x.fallback(); ids[t].push([].concat(x.request().postDataJSON())[0]); return pendura ? undefined : x.fallback(); });
  await page.evaluate(() => openImovelModal()); await page.locator('#im-nome').fill('Casa'); await page.locator('#im-fotos-campo').setInputFiles([arq('1.png')]); await expect(page.locator('.foto-item')).toHaveCount(1); await page.locator('#im-salvar').click(); await expect.poll(() => ids.imoveis.length).toBe(1); await page.clock.runFor(31000);
  await expect(page.locator('#toast')).toContainText('não respondeu'); await expect(page.locator('#im-nome')).toHaveValue('Casa'); await expect(page.locator('#im-salvar')).toBeEnabled(); pendura = false; await page.locator('#im-salvar').click(); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  expect(ids.imoveis[1].id).toBe(ids.imoveis[0].id); expect(ids.imoveis[1]).not.toHaveProperty('fotos'); expect(fotosGravadas(r)).toHaveLength(1); expect(r.escritas.filter(e => e.tabela === 'storage').map(e => e.metodo)).toEqual(['POST', 'POST']);   // a foto e a pequena, uma vez so
  pendura = true; await page.evaluate(() => { openModal(); document.getElementById('f-nome').value = 'Novo'; document.getElementById('f-nome').focus(); saveClient(); }); await expect.poll(() => ids.clientes.length).toBe(1); await page.clock.runFor(31000); await expect(page.locator('#f-nome')).toBeFocused();
  pendura = false; await page.evaluate(() => saveClient()); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/); expect(ids.clientes[1].id).toBe(ids.clientes[0].id); expect(await page.evaluate(() => [DB.length, IMOVEIS.length])).toEqual([2, 1]);
});
test('lembrete criado durante uma releitura aparece uma vez so', async ({ page }) => {
  const t = { lembretes: [] }; let solta; const espera = new Promise(s => { solta = s; }); await abrir(page, t); await page.route('**/rest/v1/lembretes*', async x => { if (x.request().method() !== 'POST') return x.fallback(); t.lembretes.push({ ...[].concat(x.request().postDataJSON())[0], feito_em: null }); await espera; return x.fallback(); });
  await page.evaluate(() => abrirFicha('c1')); await page.locator('#lem-quando-c1').fill('2030-06-01T10:00'); await page.locator('#lem-salvar-c1').click(); await expect.poll(() => t.lembretes.length).toBe(1); await page.evaluate(async () => (await import('./js/lembretes.js')).carregarLembretes()); await expect(page.locator('#lembretes-c1 .lem-item')).toHaveCount(1); solta(); await expect(page.locator('#toast')).toContainText('Lembrete para'); await expect(page.locator('#lembretes-c1 .lem-item')).toHaveCount(1);
});
test('ligar a conversa demora: a proxima ficha ja abre livre', async ({ page }) => {
  await abrir(page, { conversas: [{ id: 'v1', user_id: EU, canal: 'whatsapp', contato_nome: 'Bru', mercado: 'Brasil', created_at: '2026-12-01T10:00:00Z', ultima_mensagem_em: '2026-12-01T10:00:00Z' }] }, 'conversas'); await page.route('**/rpc/vincular_cliente', () => {}); await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await page.evaluate(() => { saveClient(); }); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/);
  await page.evaluate(() => openModal()); await page.locator('#f-nome').click({ timeout: 3000 }); await page.keyboard.press('Escape'); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/);
});
// banco falso que guarda de verdade; a resposta pode se perder depois de gravar
async function bancoQuePerde(page, tabela, linha) {
  const b = { linha, some: true }; await page.route(`**/rest/v1/${tabela}*`, x => { const m = x.request().method(); if (m === 'GET') return x.fulfill({ status: 200, contentType: 'application/json', json: [b.linha] }); if (m !== 'PATCH') return x.fallback(); Object.assign(b.linha, x.request().postDataJSON()); return b.some ? x.abort('connectionreset') : x.fulfill({ status: 200, contentType: 'application/json', json: [b.linha] }); }); return b;
}
test('gravou mas a resposta se perdeu: mudar de ideia e salvar de novo deixa o banco igual a tela, sem foto quebrada', async ({ page }) => {
  const t = { imoveis: [imo(uid('A'), { situacao: 'Disponível' })], imovel_fotos: linhasDeFotos('A', [fotoDe('A', 1)]) }, r = await abrir(page, t, 'imoveis'), b = await bancoQuePerde(page, 'imoveis', imo(uid('A'), { situacao: 'Disponível' })), arquivos = m => r.escritas.filter(e => e.tabela === 'storage' && e.metodo === m && !/-p\.jpg$/.test(e.caminho)), apagadas = () => arquivos('DELETE').flatMap(e => e.corpo.prefixes).filter(c => !/-p\.jpg$/.test(c)), subiu = i => arquivos('POST')[i].caminho.replace('imoveis-fotos/', ''), noBanco = () => t.imovel_fotos.map(f => f.caminho);
  const salvar = () => page.locator('#im-salvar').click(), por = async n => { await page.locator('#im-fotos-campo').setInputFiles([arq('n.png')]); await expect(page.locator('.foto-item')).toHaveCount(n); }, fechou = () => expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  // 1. perdeu a resposta do imovel: a foto ja subiu e ainda nao esta no banco
  await page.evaluate(i => openImovelModal(i), uid('A')); await page.locator('#im-situacao').selectOption('Vendido'); await por(2); await salvar(); await expect(page.locator('#toast')).toContainText('não respondeu'); expect(b.linha.situacao).toBe('Vendido'); expect(apagadas()).toEqual([]);
  b.some = false; await page.locator('#im-situacao').selectOption('Disponível'); await page.locator('[data-tira="1"]').click(); await salvar(); await fechou(); expect(b.linha).toMatchObject({ situacao: 'Disponível' }); expect(noBanco()).toEqual([fotoDe('A', 1)]); await expect.poll(apagadas).toEqual([subiu(0)]);
  // 2. perdeu a resposta das fotos: gravou, e a pessoa tira a foto antes de salvar de novo
  let some = true; await page.route('**/rpc/gravar_fotos_imovel', x => { const [status, json] = gravarFotosFalso(t, x.request().postDataJSON()); return some ? x.abort('connectionreset') : x.fulfill({ status, contentType: 'application/json', json }); });
  await page.evaluate(i => openImovelModal(i), uid('A')); await por(2); await salvar(); await expect(page.locator('#toast')).toContainText('Imóvel salvo, mas as fotos não. Toque em Salvar de novo.'); expect(noBanco()).toEqual([fotoDe('A', 1), subiu(1)]);
  some = false; await page.locator('[data-tira="1"]').click(); await salvar(); await fechou(); expect(noBanco()).toEqual([fotoDe('A', 1)]); await expect.poll(apagadas).toEqual([subiu(0), subiu(1)]);
  // 3. perdeu outra vez, e salvar de novo sem mudar nada nao duplica nem manda o arquivo outra vez
  some = true; await page.evaluate(i => openImovelModal(i), uid('A')); await por(2); await salvar(); await expect(page.locator('#im-salvar')).toBeEnabled(); some = false; await salvar(); await fechou(); expect(noBanco()).toEqual([fotoDe('A', 1), subiu(2)]); expect(arquivos('POST')).toHaveLength(3); expect(apagadas()).toHaveLength(2);
});
test('cliente: resposta perdida; voltar ao que era vale, e desistir mostra o que ficou no banco', async ({ page }) => {
  await abrir(page, {}); const b = await bancoQuePerde(page, 'clientes', cli('c1', 'Bruna Teste')); await page.evaluate(() => { openModal('c1'); document.getElementById('f-obs').value = 'errado'; return saveClient(); }); expect(b.linha.obs).toBe('errado');
  b.some = false; await page.evaluate(() => { document.getElementById('f-obs').value = ''; return saveClient(); }); expect(b.linha.obs).toBe(null); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/);
  b.some = true; await page.evaluate(() => { openModal('c1'); document.getElementById('f-obs').value = 'ficou'; return saveClient(); }); await page.evaluate(() => closeModal()); await expect.poll(() => page.evaluate(() => DB[0].obs)).toBe('ficou');
});
test('pedido vencido e cancelado, para nao chegar depois do segundo', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-29T12:00:00Z') }); await abrir(page, {}); const cancelou = page.waitForEvent('requestfailed', q => q.method() === 'PATCH'); let chegou = false; await page.route('**/rest/v1/clientes*', x => { if (x.request().method() !== 'PATCH') return x.fallback(); chegou = true; });
  await page.evaluate(() => { openModal('c1'); saveClient(); }); await expect.poll(() => chegou).toBe(true); await page.clock.runFor(31000); await cancelou; await expect(page.locator('#toast')).toContainText('não respondeu');
});
