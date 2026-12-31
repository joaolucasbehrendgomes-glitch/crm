// Os 6 itens essenciais, com dados inventados e rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar, linhasDeFotos, uid, fotoDe } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001', OUTRO = '00000000-0000-4000-8000-000000000002', XSS = '<img src=x onerror="window.furou=1">';
const cli = (id, nome, x = {}) => ({ id, user_id: EU, nome, telefone: null, email: null, status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z', updated_at: '2026-12-01T10:00:00Z', ...x });
const conv = (id, x = {}) => ({ id, user_id: EU, canal: 'whatsapp', cliente_id: null, contato_nome: 'Contato ' + id, contato_telefone: null, ultima_mensagem_em: '2026-12-28T10:00:00Z', created_at: '2026-12-20T15:00:00Z', mercado: 'Brasil', recusada_em: null, ...x });
const msg = (i, conversa_id = 'a', x = {}) => ({ id: 'm' + String(i).padStart(3, '0'), conversa_id, user_id: EU, direcao: i % 2 ? 'saida' : 'entrada', autor: i % 2 ? 'agente' : 'cliente', texto: 'mensagem inventada ' + i, enviada_em: new Date(Date.UTC(2026, 11, 28, 10, 0, -i)).toISOString(), ...x });
async function abrir(page, tabelas = {}, tela) {
  tabelas = { clientes: [cli('c1', 'Bruna Teste', { telefone: '(48) 99999-1234', email: 'bruna@exemplo.test' })], ...tabelas };
  const r = await preparar(page, { tabelas }); await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => DB.length)).toBe(tabelas.clientes.length); await expect(page.locator('#login-screen')).toHaveClass(/hidden/); await expect.poll(() => r.leituras.some(l => l.tabela === 'imovel_proprietarios')).toBe(true);
  if (tela) await page.evaluate(t => goTo(t), tela); return r;
}
const rpc = (r, n) => r.escritas.filter(e => e.caminho === '/rest/v1/rpc/' + n).map(e => e.corpo);
const gravou = (r, t, m) => r.escritas.filter(e => e.tabela === t && (!m || e.metodo === m)).map(e => [].concat(e.corpo)[0]);
const falhar = (page, rota, message = 'falhou', status = 400) => page.route(rota, x => x.request().method() === 'GET' ? x.fallback() : x.fulfill({ status, contentType: 'application/json', json: { message } }));
const devolver = (page, rota) => page.route(rota, x => ['DELETE', 'PATCH'].includes(x.request().method()) ? x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: 'x' }] }) : x.fallback());

// ---------- 1. conversas
test('conversas: separa as abas, ignora as de outro corretor e mostra as mensagens como texto', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a', { contato_nome: XSS }), conv('b', { cliente_id: 'c1' }), conv('c', { recusada_em: '2026-12-28T10:00:00Z' }), conv('d', { user_id: OUTRO })], mensagens: [msg(0, 'a', { texto: XSS }), msg(1), msg(2, 'a', { texto: null })] }, 'conversas');
  await expect(page.locator('#cx-abas')).toHaveText('Possíveis clientes (1)Já são clientes (1)Não aprovadas (1)'); await page.getByRole('button', { name: 'Ver mensagens' }).click();
  await expect(page.locator('.cx-msg')).toHaveCount(3); await expect(page.locator('.cx-msgs')).toContainText('Atendimento (IA)'); await expect(page.locator('.cx-msgs')).toContainText('sem texto'); await expect(page.locator('#cx-lista img')).toHaveCount(0); expect(await page.evaluate(() => window.furou)).toBeUndefined();
  for (const l of r.leituras.filter(l => l.tabela === 'mensagens' && /texto/.test(l.query))) expect(decodeURIComponent(l.query)).toMatch(new RegExp(`conversa_id=eq.a.*user_id=eq.${EU}`));
  await page.getByRole('button', { name: 'Fechar mensagens' }).click(); await expect(page.locator('.cx-msg')).toHaveCount(0);
});
test('conversas: mais de 50 mensagens vem em partes, em ordem e sem repetir', async ({ page }) => {
  await abrir(page, { conversas: [conv('a')], mensagens: Array.from({ length: 70 }, (_, i) => msg(i)) }, 'conversas'); await page.getByRole('button', { name: 'Ver mensagens' }).click();
  await expect(page.locator('.cx-msg')).toHaveCount(50); await expect(page.locator('.cx-msg').last()).toContainText('inventada 0'); await page.locator('.cx-antes').click(); await expect(page.locator('.cx-msg')).toHaveCount(70); await expect(page.locator('.cx-antes')).toHaveCount(0); await expect(page.locator('.cx-msg').first()).toContainText('inventada 69');
});
test('aceitar: abre a ficha preenchida, nada e gravado antes do Salvar, e depois liga a conversa', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a', { contato_nome: 'Zeca Inventado', contato_telefone: '5547988887777' })], conversa_resumos: [{ conversa_id: 'a', resumo: 'Quer casa' }] }, 'conversas'); await page.getByRole('button', { name: 'Aprovar como lead' }).click();
  await expect(page.locator('#f-nome')).toHaveValue('Zeca Inventado'); await expect(page.locator('#f-origem')).toHaveValue('WhatsApp 47'); await expect(page.locator('#f-obs')).toHaveValue('Resumo da conversa: Quer casa'); expect(r.escritas.filter(e => e.tabela !== 'log_atividades')).toEqual([]);
  await page.locator('.mf-save', { hasText: 'Salvar' }).click(); await expect.poll(() => rpc(r, 'vincular_cliente').length).toBe(1); const c = gravou(r, 'clientes')[0]; expect(c).toMatchObject({ nome: 'Zeca Inventado', telefone: '5547988887777', origem: 'WhatsApp 47', contatos: ['WhatsApp / Mensagem'] }); expect(rpc(r, 'vincular_cliente')[0]).toEqual({ p_conversa_id: 'a', p_cliente_id: c.id });
});
test('aceitar e desistir: sai sem pergunta, e o proximo cliente novo nao leva a conversa', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a')] }, 'conversas'); await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await page.keyboard.press('Escape'); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/);
  await page.evaluate(() => { openModal(); document.getElementById('f-nome').value = 'Outra Pessoa'; return saveClient(); }); expect(gravou(r, 'clientes')).toHaveLength(1); expect(rpc(r, 'vincular_cliente')).toEqual([]);
});
test('canal do Paraguai vai com a origem e o mercado certos', async ({ page }) => {
  await abrir(page, { conversas: [conv('a', { canal: 'instagram', mercado: 'Paraguai', contato_nome: null })] }, 'conversas'); await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await expect(page.locator('#f-origem')).toHaveValue('Instagram @joaolucasparaguay'); await expect(page.locator('#f-mercado')).toHaveValue('Paraguai');
});
test('juntar, recusar, voltar e separar chamam o banco certo; erro nao finge que deu certo', async ({ page }) => {
  const t = { conversas: [conv('a', { contato_telefone: '5548999991234' })] }, r = await abrir(page, t, 'conversas');
  await expect(page.locator('.cx-parecido')).toContainText('Bruna Teste'); await page.getByRole('button', { name: 'Juntar a um cliente' }).click(); await page.locator('.cx-busca input').fill('brun'); await page.locator('.cx-achados button').click(); await expect.poll(() => rpc(r, 'vincular_cliente')).toEqual([{ p_conversa_id: 'a', p_cliente_id: 'c1' }]);
  await page.getByRole('button', { name: 'Não aprovar', exact: true }).click(); await expect.poll(() => rpc(r, 'decidir_conversa')).toEqual([{ p_conversa_id: 'a', p_acao: 'recusar' }]);
  t.conversas[0] = conv('a', { recusada_em: '2026-12-28T10:00:00Z' }); await page.evaluate(() => goTo('conversas')); await page.locator('[data-aba=recusadas]').click(); await page.getByRole('button', { name: 'Voltar para decidir' }).click(); await expect.poll(() => rpc(r, 'decidir_conversa').at(-1).p_acao).toBe('reabrir');
  t.conversas[0] = conv('a', { cliente_id: 'c1' }); await page.evaluate(() => goTo('conversas')); await page.locator('[data-aba=clientes]').click(); await falhar(page, '**/rpc/decidir_conversa'); const b = page.getByRole('button', { name: 'Separar do cliente' }); await b.click(); await expect(page.locator('#toast')).toContainText('Não consegui'); await expect(b).toBeEnabled();
});
test('cliente salvo mas conversa nao ligada: avisa e nao perde o cliente', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a')] }, 'conversas'); await falhar(page, '**/rpc/vincular_cliente'); await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await page.evaluate(() => saveClient()); await expect(page.locator('#toast')).toContainText('Cliente salvo, mas'); expect(gravou(r, 'clientes')).toHaveLength(1); expect(await page.evaluate(() => DB.length)).toBe(2);
});
test('recusada some do painel; ficha do cliente mostra as conversas dele', async ({ page }) => {
  await abrir(page, { conversas: [conv('a', { recusada_em: '2026-12-28T10:00:00Z' }), conv('b', { cliente_id: 'c1' })], mensagens: [msg(0, 'b')] }, 'dashboard'); await expect(page.locator('#dash-conversas')).toContainText('Nenhuma conversa');
  await page.evaluate(() => abrirFicha('c1')); await expect(page.locator('#conversas-c1 .cx-item')).toHaveCount(1); await page.locator('#conversas-c1').getByRole('button').click(); await expect(page.locator('#conversas-c1 .cx-msg')).toHaveCount(1);
});

// ---------- 2. lembretes
const daqui = d => new Date(Date.now() + d * 864e5), campo = d => { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}T${z(d.getHours())}:${z(d.getMinutes())}`; };
const lem = (id, dias, x = {}) => ({ id, user_id: EU, cliente_id: 'c1', texto: 'Lembrar ' + id, quando: daqui(dias).toISOString(), feito_em: null, na_agenda_em: null, ...x });
test('lembrete: cria com a hora certa, recusa sem data e hora passada', async ({ page }) => {
  const r = await abrir(page); await page.evaluate(() => abrirFicha('c1')); const b = page.locator('#lem-salvar-c1'), q = page.locator('#lem-quando-c1'); await b.click(); await expect(page.locator('#toast')).toContainText('Escolha o dia'); await q.fill(campo(daqui(-1))); await b.click(); await expect(page.locator('#toast')).toContainText('já passou'); expect(gravou(r, 'lembretes')).toEqual([]);
  const d = campo(daqui(2)); await page.locator('#lem-texto-c1').fill(XSS); await q.fill(d); await b.click(); await expect(page.locator('#lembretes-c1 .lem-item')).toHaveCount(1); expect(gravou(r, 'lembretes')[0]).toMatchObject({ cliente_id: 'c1', user_id: EU, texto: XSS, quando: new Date(d).toISOString() }); await expect(page.locator('#lembretes-c1 img')).toHaveCount(0); await expect(q).toHaveValue('');
});
test('lembrete: mudar, feito, apagar; falha deixa como estava', async ({ page }) => {
  const r = await abrir(page, { lembretes: [lem('l1', 1, { na_agenda_em: '2026-12-28T10:00:00Z' }), lem('l2', 2)] }); await page.evaluate(() => abrirFicha('c1')); const itens = page.locator('#lembretes-c1 .lem-item'); await expect(itens).toHaveCount(2); await expect(itens.first()).toContainText('no Calendário');
  await itens.first().getByRole('button', { name: 'Feito' }).click(); await expect.poll(() => gravou(r, 'lembretes', 'PATCH').length).toBe(1); await expect(itens).toHaveCount(1);
  await itens.getByRole('button', { name: 'Mudar' }).click(); await page.locator('#lem-texto-c1').fill('Outro texto'); await page.locator('#lem-salvar-c1').click(); await expect(itens).toContainText('Outro texto'); expect(gravou(r, 'lembretes', 'PATCH')[1]).toMatchObject({ texto: 'Outro texto' });
  await itens.getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('#toast')).toContainText('Não consegui'); await expect(itens).toHaveCount(1); await devolver(page, '**/rest/v1/lembretes*'); await itens.getByRole('button', { name: 'Apagar' }).click(); await expect(itens).toHaveCount(0);
});
test('painel: atrasados e proximos 7 dias, com o nome do cliente; o resto fica na ficha', async ({ page }) => {
  await abrir(page, { lembretes: [lem('velho', -1), lem('perto', 3), lem('longe', 20)] }, 'dashboard'); const p = page.locator('#dash-lembretes'); await expect(p.locator('.lem-item')).toHaveCount(2); await expect(p.locator('.lem-item').first()).toContainText('atrasado'); await p.locator('.lem-nome').first().click(); await expect(page.locator('#lembretes-c1 .lem-item')).toHaveCount(3);
});

// ---------- 3. imovel
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), arq = n => ({ name: n, mimeType: 'image/png', buffer: PNG });
const imo = (id, x = {}) => ({ id, user_id: EU, nome: 'Imovel ' + id, tipo: 'Casa', bairro: 'Centro', valor: 1000000, created_at: '2026-12-01T10:00:00Z', ...x });
test('imovel novo: fotos, area, link, situacao; proprietario vai em tabela separada', async ({ page }) => {
  const r = await abrir(page, {}, 'imoveis'); await page.evaluate(() => openImovelModal()); await page.locator('#im-nome').fill('Galpao'); await page.locator('#im-tipo').selectOption('Galpão'); await page.locator('#im-area').fill('1.200,50'); await page.locator('#im-link').fill('www.exemplo.test/1'); await page.locator('#im-propnome').fill(XSS); await page.locator('#im-proptel').fill('48999990000');
  await page.locator('#im-fotos-campo').setInputFiles([arq('1.png'), arq('2.png')]); await expect(page.locator('.foto-item')).toHaveCount(2); await page.locator('#im-salvar').click(); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  const i = gravou(r, 'imoveis')[0], f = r.escritas.filter(e => e.tabela === 'storage'); expect(i).toMatchObject({ tipo: 'Galpão', area_m2: 1200.5, link: 'https://www.exemplo.test/1', situacao: 'Disponível' }); expect(i).not.toHaveProperty('fotos'); const [g] = rpc(r, 'gravar_fotos_imovel'); expect(g).toMatchObject({ p_imovel: i.id, p_eram: [] }); expect(g.p_quero).toHaveLength(2); expect(f.map(e => e.caminho.replace('imoveis-fotos/', '')).sort()).toEqual(g.p_quero.flatMap(c => [c, c.replace('.jpg', '-p.jpg')]).sort()); for (const c of g.p_quero) expect(c).toMatch(new RegExp(`^${EU}/${i.id}/[0-9a-f-]{36}\\.jpg$`));
  expect(JSON.stringify(i)).not.toContain('48999990000'); expect(gravou(r, 'imovel_proprietarios')[0]).toMatchObject({ imovel_id: i.id, nome: XSS, telefone: '48999990000' }); await expect(page.locator('.im-prop')).toContainText('48999990000'); await expect(page.locator('.im-prop img')).toHaveCount(0); expect(await page.evaluate(() => window.furou)).toBeUndefined();
});
test('editar: tirar foto apaga o arquivo so depois de salvar; o resto da ficha fica', async ({ page }) => {
  const r = await abrir(page, { imoveis: [imo(uid('i1'), { area_m2: 90, tipo: 'Outro', link: 'https://exemplo.test/a' })], imovel_fotos: linhasDeFotos('i1', [fotoDe('i1', 1), fotoDe('i1', 2)]), imovel_proprietarios: [{ imovel_id: uid('i1'), nome: 'Dono', telefone: '1' }] }, 'imoveis'); await expect(page.locator('.im-capa img')).toHaveAttribute('src', /object\/sign/);
  await page.evaluate(i => openImovelModal(i), uid('i1')); await page.getByRole('button', { name: 'Usar a foto 2 como capa' }).click(); await page.getByRole('button', { name: 'Tirar a foto 2' }).click(); await page.keyboard.press('Escape'); await expect(page.locator('#sair-overlay')).toHaveClass(/open/); await page.locator('#sair-ficar').click(); expect(r.escritas.filter(e => e.tabela === 'storage')).toEqual([]);
  await page.locator('#im-salvar').click(); await expect.poll(() => r.escritas.filter(e => e.tabela === 'storage').map(e => [e.metodo, e.corpo])).toEqual([['DELETE', { prefixes: [fotoDe('i1', 1), fotoDe('i1', 1).replace('.jpg', '-p.jpg')] }]]); expect(rpc(r, 'gravar_fotos_imovel')).toEqual([{ p_imovel: uid('i1'), p_quero: [fotoDe('i1', 2)], p_eram: [fotoDe('i1', 1), fotoDe('i1', 2)] }]); expect(gravou(r, 'imoveis')).toEqual([]); expect(gravou(r, 'imovel_proprietarios')).toEqual([]);
});
test('foto que nao sobe: nada e salvo e a ficha continua aberta', async ({ page }) => {
  const r = await abrir(page, {}, 'imoveis'); await page.route('**/storage/v1/object/imoveis-fotos/**', x => x.fulfill({ status: 400, contentType: 'application/json', json: { message: 'nao' } })); await page.evaluate(() => openImovelModal()); await page.locator('#im-fotos-campo').setInputFiles([arq('1.png')]); await expect(page.locator('.foto-item')).toHaveCount(1); await page.locator('#im-salvar').click(); await expect(page.locator('#toast')).toContainText('nada foi salvo'); await expect(page.locator('#imovel-modal-overlay')).toHaveClass(/open/); expect(gravou(r, 'imoveis')).toEqual([]);
});
test('proprietario que nao salva: avisa, e salvar de novo nao duplica o imovel', async ({ page }) => {
  const r = await abrir(page, {}, 'imoveis'); await falhar(page, '**/rest/v1/imovel_proprietarios*'); await page.evaluate(() => openImovelModal()); await page.locator('#im-propnome').fill('Dono'); await page.locator('#im-salvar').click(); await expect(page.locator('#toast')).toContainText('o proprietário não'); await page.unroute('**/rest/v1/imovel_proprietarios*'); await page.locator('#im-salvar').click(); await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  expect(gravou(r, 'imoveis')).toHaveLength(1); expect(await page.evaluate(() => IMOVEIS.length)).toBe(1);
});
test('area e link: o que entende, o que recusa', async ({ page }) => {
  await abrir(page); expect(await page.evaluate(() => ['', '120', '113,26', '1.200', '12 ha', '80 m²', 'abc', '0', '-5'].map(x => { const v = areaDigitada(x); return v === undefined ? 'NAO' : v; }))).toEqual([null, 120, 113.26, 1200, 120000, 80, 'NAO', 'NAO', 'NAO']);
  expect(await page.evaluate(() => ['', 'exemplo.com/1', 'http://exemplo.com', 'javascript:alert(1)', 'data:text/html,x', 'oi'].map(x => linkDigitado(x) ?? 'NAO'))).toEqual(['', 'https://exemplo.com/1', 'http://exemplo.com/', 'NAO', 'NAO', 'NAO']);
});
test('vendido: filtro, selo, e nao entra nos compativeis', async ({ page }) => {
  await abrir(page, { clientes: [cli('c1', 'Bruna', { local: 'Centro' })], imoveis: [imo('i1', { situacao: 'Vendido' }), imo('i2')] }, 'imoveis'); await expect(page.locator('#im-situacoes')).toHaveText('Todos (2)Disponíveis (1)Vendidos (1)Nos sites (0)Ocultos (2)'); await page.getByRole('button', { name: /Vendidos/ }).click(); await expect(page.locator('.im-card')).toHaveCount(1); await expect(page.locator('.im-vendido')).toHaveCount(1); await page.evaluate(() => abrirFicha('c1')); await expect(page.locator('#match-list-c1 .match-card')).toHaveCount(1); await expect(page.locator('#match-list-c1')).toContainText('Imovel i2');
});

// ---------- 4. perfil
test('perfil: grava, mostra e volta igual ao editar', async ({ page }) => {
  const r = await abrir(page); await page.evaluate(() => openModal('c1')); await page.locator('#g-procura [data-v="Casa"]').click(); await page.locator('#f-pvmin').fill('2 milhões'); await page.locator('#f-pvmax').fill('800 mil'); await page.locator('#f-pdmin').fill('3'); await page.locator('#f-pregiao').fill('Centro, Praia Teste'); await page.evaluate(() => saveClient());
  expect(gravou(r, 'clientes')[0]).toMatchObject({ procura_tipos: ['Casa'], procura_valor_min: 800000, procura_valor_max: 2000000, procura_dorms_min: 3, procura_regiao: 'Centro, Praia Teste' }); await expect(page.locator('#procura-c1')).toContainText('R$ 800.000 a R$ 2.000.000'); await expect(page.locator('#procura-c1')).toContainText('a partir de 3');
  await page.evaluate(() => { openModal('c1'); return saveClient(); }); expect(gravou(r, 'clientes')[1]).toEqual({ id: 'c1' }); await expect(page.locator('#procura-c1')).toContainText('a partir de 3');
  await page.evaluate(() => openModal('c1')); await page.locator('#f-pdmax').fill('x'); await page.evaluate(() => saveClient()); await expect(page.locator('#toast')).toContainText('só o número'); expect(gravou(r, 'clientes')).toHaveLength(2);
});
test('compativeis usam o perfil; sem perfil vale a regra antiga', async ({ page }) => {
  await abrir(page); const p = { procuraTipos: ['Casa'], procuraValorMin: 800000, procuraValorMax: 1200000, procuraDormsMin: 3, procuraDormsMax: 3, procuraRegiao: 'Bairro X, Centro', local: 'Longe' }, i = { tipo: 'Casa', valor: 1000000, dorms: 3, bairro: 'Centro' };
  const s = await page.evaluate(([p, i]) => [calcMatch(p, i), calcMatch(p, { ...i, tipo: 'Fazenda' }), calcMatch(p, { ...i, valor: 1400000, dorms: 4 }), calcMatch(p, { ...i, valor: 9000000, dorms: 9 }), calcMatch({ ...p, procuraTipos: ['Terreno'] }, { ...i, tipo: 'Loteamento' }), calcMatch({ local: 'Centro,', imovelAtual: 'R$ 1.000.000' }, i), calcMatch({ local: 'Longe,' }, i)].map(x => x.score), [p, i]); expect(s).toEqual([100, 0, 75, 0, 95, 65, 0]);
});

// ---------- 5. lixeira
const lx = (id, tabela, lote, x = {}) => ({ id, lote, user_id: EU, tabela, excluido_em: new Date(Date.now() - 3 * 864e5).toISOString(), ...x });
test('lixeira: junta o que foi apagado de uma vez, restaura pelo principal e recarrega', async ({ page }) => {
  const r = await abrir(page, { lixeira: [lx('n1', 'notas', '1', { texto: 'x' }), lx('n2', 'notas', '1'), lx('p', 'clientes', '1', { nome: XSS }), lx('v', 'imoveis', '2', { nome: 'Casa' })] }, 'lixeira'); await expect(page.locator('.lx-item')).toHaveCount(2); const i = page.locator('.lx-item', { hasText: 'Cliente' }); await expect(i).toContainText('Com 2 notas'); await expect(i).toContainText('some em 27 dias'); await expect(page.locator('#lx-lista img')).toHaveCount(0);
  const antes = r.leituras.filter(l => l.tabela === 'clientes').length; await i.getByRole('button').click(); await expect.poll(() => rpc(r, 'restaurar_item')).toEqual([{ p_lixeira_id: 'p' }]); await expect.poll(() => r.leituras.filter(l => l.tabela === 'clientes').length).toBeGreaterThan(antes); await expect(page.locator('#toast')).toContainText('Restaurado');
});
test('lixeira: nota de cliente apagado explica o que fazer; vazia diz que esta vazia', async ({ page }) => {
  const t = { lixeira: [lx('n1', 'notas', '1')] }; await abrir(page, t, 'lixeira'); await falhar(page, '**/rpc/restaurar_item', 'falta_o_principal: x'); await page.locator('.lx-item button').click(); await expect(page.locator('#toast')).toContainText('Restaure antes o cliente'); await expect(page.locator('.lx-item button')).toBeEnabled(); t.lixeira.length = 0; await page.evaluate(() => goTo('lixeira')); await expect(page.locator('#lx-lista')).toContainText('vazia');
});

// ---------- 6. repetido
test('repetido: por telefone, e-mail ou nome, sem falso alarme', async ({ page }) => {
  await abrir(page, { clientes: [cli('c1', 'Bruna  Teste', { telefone: '(48) 99999-1234', email: 'Bruna@exemplo.test' }), cli('c2', 'Lead sem nome'), cli('c3', 'José da Silva', { telefone: '47 3333-4444 / 47 98888-0000' }), cli('c4', 'Alheio', { user_id: OUTRO, telefone: '48999991234' })] });
  const acha = d => page.evaluate(async d => { const { repetidos } = await import('./js/repetidos.js'); return repetidos({ nome: '', telefone: '', email: '', ...d }).map(r => r.c.id + ':' + r.por.join('+')); }, d);
  expect(await acha({ telefone: '+55 48 99999-1234' })).toEqual(['c1:telefone']); expect(await acha({ telefone: '99991234' })).toEqual(['c1:telefone']); expect(await acha({ telefone: '11999991234' })).toEqual([]); expect(await acha({ telefone: '47988880000' })).toEqual(['c3:telefone']); expect(await acha({ email: ' bruna@EXEMPLO.test ' })).toEqual(['c1:e-mail']); expect(await acha({ nome: 'jose da  SILVA' })).toEqual(['c3:nome']); expect(await acha({ nome: 'Lead sem nome' })).toEqual([]); expect(await acha({})).toEqual([]);
});
test('repetido: avisa ao sair do campo e para no Salvar; voltar, abrir o existente ou salvar assim mesmo', async ({ page }) => {
  const r = await abrir(page); await page.evaluate(() => openModal()); await page.locator('#f-nome').fill('Outra'); await page.locator('#f-tel').fill('48999991234'); await page.locator('#f-email').focus(); await expect(page.locator('#f-repetido')).toContainText('Já existe: Bruna Teste (mesmo telefone)'); const salvar = page.locator('#modal-overlay .mf-save');
  await salvar.click(); await expect(page.locator('#repetido-overlay')).toHaveClass(/open/); expect(gravou(r, 'clientes')).toEqual([]); await page.locator('#repetido-voltar').click(); await expect(page.locator('#f-nome')).toHaveValue('Outra'); await salvar.click(); await page.getByRole('button', { name: 'Abrir ficha' }).click(); await page.locator('#sair-sim').click(); await expect(page.locator('.detail-name')).toHaveText('Bruna Teste');
  await page.evaluate(() => { openModal(); document.getElementById('f-nome').value = 'bruna teste'; saveClient(); }); await page.locator('#repetido-salvar').click(); await expect.poll(() => gravou(r, 'clientes').length).toBe(1);
});
test('repetido vindo de conversa: junta ao existente sem criar cliente; editar nao pergunta', async ({ page }) => {
  const r = await abrir(page, { conversas: [conv('a', { contato_nome: 'Bruna Teste' })] }, 'conversas'); await page.getByRole('button', { name: 'Aprovar como lead' }).click(); await page.evaluate(() => saveClient()); await page.getByRole('button', { name: 'Juntar a este' }).click(); await expect.poll(() => rpc(r, 'vincular_cliente')).toEqual([{ p_conversa_id: 'a', p_cliente_id: 'c1' }]); await expect(page.locator('#modal-overlay')).not.toHaveClass(/open/); expect(gravou(r, 'clientes')).toEqual([]);
  await page.evaluate(() => { openModal('c1'); return saveClient(); }); await expect(page.locator('#repetido-overlay')).not.toHaveClass(/open/); expect(gravou(r, 'clientes')).toHaveLength(1);
});
test('dois toques no Salvar criam um cliente so', async ({ page }) => {
  const r = await abrir(page); await page.evaluate(() => { openModal(); document.getElementById('f-nome').value = 'Novo'; return Promise.all([saveClient(), saveClient()]); }); expect(gravou(r, 'clientes')).toHaveLength(1);
});
