const { test, expect } = require('@playwright/test');
const { preparar, USER } = require('./helpers');
const velho = '2026-01-01T10:00:00Z', dias = n => new Date(Date.now() + n * 86400000).toISOString();
const lead = (id, extra = {}) => ({ id, user_id: USER.id, nome: `Lead ${id}`, email: `${id}@exemplo.test`, telefone: '48 99999-0000', status: 'Novo Lead', data_lead: '2021-05-01', created_at: velho, updated_at: velho, ...extra });
const fu = (id, etapa, status, quando, feito = null, mail = `${id}@exemplo.test`) => ({ id: id + etapa, user_id: USER.id, cliente_id: null, chave_externa: `reativacao|${etapa}|${id}|${mail}`, motivo: 'x', status, agendado_para: quando, concluido_em: feito });
async function abrir(page, clientes, follow_ups = [], interacoes = [], op = {}) {
  await page.addInitScript(() => { window.__abas = []; window.open = () => { const a = { location: { href: '' }, close() { this.fechada = true; } }; window.__abas.push(a); return a; }; });
  const rede = await preparar(page, { tabelas: { clientes, interacoes, visitas: [], imoveis: [] }, ...op });
  // follow_ups como no banco: chave unica por dono, filtro por dono na leitura; "atraso" segura a proxima leitura
  const banco = rede.banco = { linhas: [...follow_ups], atraso: null };
  await page.route('**/rest/v1/follow_ups**', async rota => {
    const q = new URL(rota.request().url()).searchParams, m = rota.request().method(), eq = k => (q.get(k) || '').replace(/^eq\./, '');
    if (m === 'GET') { const foto = banco.linhas.filter(l => l.user_id === eq('user_id')); if (banco.atraso) { const a = banco.atraso; banco.atraso = null; await a; } const de = Number(q.get('offset') || 0); return rota.fulfill({ status: 200, contentType: 'application/json', json: foto.slice(de, de + 1000) }); }
    if (m === 'POST') { const c = rota.request().postDataJSON(); if (banco.atrasoGravar) { banco.gravando = true; await banco.atrasoGravar; } rede.escritas.push({ metodo: m, tabela: 'follow_ups', corpo: c, query: '?' + q }); for (const n of c) banco.linhas = [...banco.linhas.filter(l => l.user_id !== n.user_id || l.chave_externa !== n.chave_externa), n]; return rota.fulfill({ status: 201, body: '' }); }
    if (m === 'DELETE') { rede.escritas.push({ metodo: m, tabela: 'follow_ups', chave: eq('chave_externa') }); banco.linhas = banco.linhas.filter(l => l.user_id !== eq('user_id') || l.chave_externa !== eq('chave_externa')); return rota.fulfill({ status: 204, body: '' }); }
    return rota.fulfill({ status: 204, body: '' });
  });
  // servidor falso de envio: a chave nunca sai duas vezes; "resposta" forca um resultado
  const env = rede.envio = { saiu: [], resposta: null }; rede.modelos = op.modelos || [];
  await page.addInitScript(() => { window.__pausaEnvio = 10; });
  await page.route('**/functions/v1/enviar-email', async rota => {
    const m = rota.request().method(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; if (m === 'OPTIONS') return rota.fulfill({ status: 200, headers: cors });
    const c = rota.request().postDataJSON(), forcada = env.resposta && await env.resposta(c, env); if (forcada) return forcada === 'cai' ? rota.abort() : rota.fulfill({ status: 409, headers: cors, contentType: 'application/json', json: { ok: false, ...forcada } });
    if (env.saiu.some(x => x.chave === c.chave)) return rota.fulfill({ status: 409, headers: cors, contentType: 'application/json', json: { ok: false, motivo: 'ja_enviado', mensagem: 'x' } });
    env.saiu.push(c); return rota.fulfill({ status: 200, headers: cors, contentType: 'application/json', json: { ok: true, motivo: 'enviado' } });
  });
  await page.route('**/rest/v1/email_modelos**', async rota => {
    const m = rota.request().method(); if (op.modelosFora) return rota.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } });
    if (m === 'GET') return rota.fulfill({ status: 200, contentType: 'application/json', json: rede.modelos });
    if (m === 'POST') { const c = rota.request().postDataJSON(); rede.modelos = [...rede.modelos.filter(x => x.nome !== c.nome), c]; return rota.fulfill({ status: 201, body: '' }); }
    const n = new URL(rota.request().url()).searchParams.get('nome').slice(3); rede.modelos = rede.modelos.filter(x => x.nome !== n); return rota.fulfill({ status: 204, body: '' });
  });
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => typeof DB !== 'undefined' && DB.length)).toBe(clientes.length);
  await page.evaluate(() => goTo('email'));
  return rede;
}
const nomes = page => page.locator('#reat-corpo .reat-item:has-text("e-mail ") b').allInnerTexts();
const passo = (page, i, texto) => page.locator('#reat-corpo .reat-item').nth(i).getByRole('button', { name: texto }).click();

test('abrir a tela nao grava, nao envia e nao abre aba', async ({ page }) => {
  const r = await abrir(page, [lead('a'), lead('b')]);
  await expect.poll(() => nomes(page)).toHaveLength(2);
  expect(r.escritas).toEqual([]); expect(await page.evaluate(() => window.__abas)).toEqual([]);
});
test('lote: no maximo 30, maior nota primeiro, conta os marcados hoje', async ({ page }) => {
  const muitos = Array.from({ length: 70 }, (_, i) => lead('n' + i)); muitos.push(lead('top', { data_lead: '2026-01-01', local: 'Centro' }));
  const hoje = Array.from({ length: 5 }, (_, i) => fu('n' + i, 1, 'concluido', dias(0), new Date().toISOString()));
  await abrir(page, muitos, hoje);
  await expect.poll(() => nomes(page)).toHaveLength(25); expect((await nomes(page))[0]).toBe('Lead top');
  await expect(page.locator('.reat-num')).toContainText('66 pessoas');
});
test('fica fora: sem e-mail valido, em atendimento, contato recente, de outro corretor, e-mail repetido', async ({ page }) => {
  await abrir(page, [lead('ok'), lead('sem', { email: '' }), lead('ruim', { email: 'x@y' }), lead('dois', { email: 'a@b.com,c@d.com' }), lead('at', { status: 'Em Atendimento' }), lead('per', { status: 'Perdido' }), lead('rec'), lead('outro', { user_id: '00000000-0000-4000-8000-0000000000ff' }), lead('rep', { email: 'OK@exemplo.test ', data_lead: '2020-01-01' })],
    [], [{ id: 1, cliente_id: 'rec', created_at: dias(-20) }]);
  await expect.poll(() => nomes(page)).toEqual(['Lead ok']);
});
test('etapas: vencida entra com o numero certo; futura, terminada, saiu e respondeu ficam fora', async ({ page }) => {
  await abrir(page, ['v', 'f', 't', 's', 'r', 'novo'].map(x => lead(x)).concat(lead('gemeo', { email: 's@exemplo.test' })), [
    fu('v', 1, 'concluido', dias(-95), dias(-95)), fu('v', 2, 'pendente', dias(-3)), fu('f', 1, 'concluido', dias(-10), dias(-10)), fu('f', 2, 'pendente', dias(80)),
    fu('t', 4, 'concluido', dias(-9), dias(-9)), fu('s', 'saiu', 'concluido', dias(-9), dias(-9)), fu('r', 1, 'concluido', dias(-9), dias(-9)), fu('r', 'respondeu', 'concluido', dias(-8), dias(-8))]);
  await expect.poll(() => nomes(page)).toEqual(['Lead v', 'Lead novo', 'Lead r']);
  await expect(page.locator('#reat-corpo .reat-item').first()).toContainText('e-mail 2 de 4');
  await expect(page.locator('#reat-corpo .reat-item').last()).toContainText('respondeu ao e-mail'); await expect(page.locator('#reat-corpo a.wa-pill')).toHaveCount(1);
});
test('ja enviei: grava esta etapa e agenda a proxima em 3 meses; clique duplo nao marca o seguinte; desfazer devolve', async ({ page }) => {
  const r = await abrir(page, [lead('a', { local: 'Centro' }), lead('b')]);
  await expect.poll(() => nomes(page)).toHaveLength(2);
  await page.locator('#reat-corpo .reat-item').first().getByRole('button', { name: 'Já enviei por fora' }).dblclick();
  await expect.poll(() => nomes(page)).toEqual(['Lead b']); await page.waitForTimeout(300);
  expect(r.escritas).toHaveLength(1); const [e] = r.escritas;
  expect(e.tabela).toBe('follow_ups'); expect(e.query).toContain('on_conflict=user_id%2Cchave_externa');
  expect(e.corpo.map(x => [x.chave_externa, x.status, x.cliente_id, x.user_id])).toEqual([['reativacao|1|a|a@exemplo.test', 'concluido', null, USER.id], ['reativacao|2|a|a@exemplo.test', 'pendente', null, USER.id]]);
  const d = (new Date(e.corpo[1].agendado_para) - Date.now()) / 86400000; expect(d).toBeGreaterThan(88); expect(d).toBeLessThan(93);
  await page.getByRole('button', { name: 'Desfazer' }).click(); await expect.poll(() => nomes(page)).toHaveLength(2);
  expect(r.banco.linhas).toEqual([]);
  expect(await page.evaluate(() => window.__abas)).toEqual([]);
});
test('respondeu e pediu para sair: encerram a fila da pessoa e cancelam o proximo', async ({ page }) => {
  const r = await abrir(page, [lead('a')], [fu('a', 1, 'concluido', dias(-5), dias(-5)), fu('a', 2, 'pendente', dias(80))]);
  await page.locator('#reat-quem').selectOption('a'); await page.getByRole('button', { name: 'Pediu para sair' }).click();
  await expect.poll(() => r.escritas.length).toBe(1);
  expect(r.escritas[0].corpo.map(x => [x.chave_externa, x.status])).toEqual([['reativacao|saiu|a|a@exemplo.test', 'concluido'], ['reativacao|2|a|a@exemplo.test', 'cancelado']]);
  await expect(page.locator('#reat-quem option')).toHaveCount(1);
});
test('falha ao ler o andamento: nao mostra lista (nao repete e-mail)', async ({ page }) => {
  await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toHaveLength(1);
  await page.route('**/rest/v1/follow_ups**', x => x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }));
  await page.evaluate(() => renderReativacao()); await expect(page.locator('#reat-corpo')).toContainText('Não consegui ler o andamento');
  expect(await nomes(page)).toEqual([]);
});
test('falha ao gravar: a pessoa continua na lista', async ({ page }) => {
  await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toHaveLength(1);
  await page.route('**/rest/v1/follow_ups**', x => x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }));
  await passo(page, 0, 'Já enviei por fora'); await page.waitForTimeout(300); expect(await nomes(page)).toEqual(['Lead a']);
});
test('ver e editar: arte com o nome, cabe no celular e nao envia', async ({ page }) => {
  const r = await abrir(page, [lead('a', { nome: 'MARIA <b>x</b>' })]); await expect.poll(() => nomes(page)).toHaveLength(1);
  await passo(page, 0, 'Ver e editar'); await expect(page.locator('#reat-arte')).toContainText('Olá, Maria!'); await expect(page.locator('#reat-arte')).toContainText('SAIR');
  for (const w of [360, 393, 820, 1180]) { await page.setViewportSize({ width: w, height: 800 }); expect(await page.evaluate(() => { const c = document.querySelector('.reat').getBoundingClientRect(); return [...document.querySelectorAll('#reat-previa table,#reat-previa .fi,.reat button')].every(e => e.getBoundingClientRect().right <= c.right); })).toBe(true); }
  expect(r.envio.saiu).toEqual([]); expect(r.escritas).toEqual([]);
});
test('contas: nomes estranhos, fim de mes e textos sem promessa nem Paraguai', async ({ page }) => {
  await abrir(page, [lead('a')]);
  const x = await page.evaluate(async () => {
    const m = await import('/js/reativacao.js');
    return { n: ['JOSÉ da Silva', "d'ávila", '+55 48', 'a@b.com', '', null].map(m.primeiroNome), f: m.linhasDeEnvio({ id: 'z' }, 1, 'd', new Date(2026, 10, 30, 12))[1].agendado_para, tarde: m.linhasDeEnvio({ id: 'z' }, 2, 'd', new Date(2026, 6, 1, 12), new Date(2026, 0, 1, 12))[1].agendado_para, fim: m.linhasDeEnvio({ id: 'z' }, 4, 'd').length, t: JSON.stringify(m.TEXTOS) };
  });
  expect(x.n).toEqual(['José', "D'ávila", '', '', '', '']); expect(new Date(x.f).getMonth()).toBe(1); expect(new Date(x.f).getDate()).toBe(28);
  expect(new Date(x.tarde) - new Date(2026, 6, 1, 12)).toBe(60 * 86400000); expect(x.fim).toBe(1);
  expect(x.t).not.toMatch(/paragua|desconto|R\$|garant|—|lembrei|não se fala|procurava/i);
});

// ---- achados do segundo agente (25/12) ----
test('leitura atrasada nao devolve para a lista quem acabou de ser marcado', async ({ page }) => {
  const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toEqual(['Lead a']);
  let soltar; r.banco.atraso = new Promise(x => { soltar = x; });
  await page.evaluate(() => { window.__p = renderReativacao(); }); await expect.poll(() => r.banco.atraso === null).toBe(true);
  await passo(page, 0, 'Já enviei por fora'); await page.waitForTimeout(200); soltar();   // o navegador so faz a leitura igual depois de soltar a primeira
  await expect.poll(() => nomes(page)).toEqual([]); await page.evaluate(() => window.__p); await page.waitForTimeout(300);
  expect(await nomes(page)).toEqual([]); expect(r.banco.linhas).toHaveLength(2);
});
test('saiu vale para o e-mail e para a pessoa: lead apagado, e-mail corrigido e gemeo', async ({ page }) => {
  await abrir(page, [lead('g1', { email: 'X@exemplo.test' }), lead('c', { email: 'novo@exemplo.test' }), lead('ok')], [fu('apagado', 'saiu', 'concluido', dias(-9), dias(-9), 'x@exemplo.test'), fu('c', 'saiu', 'concluido', dias(-9), dias(-9), 'velho@exemplo.test')]);
  await expect.poll(() => nomes(page)).toEqual(['Lead ok']);
});
test('saida marcada em outra aba: esta nao envia, nao marca e nao desfaz por cima', async ({ page }) => {
  for (const b of ['Enviar', 'Já enviei por fora']) {
    const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toEqual(['Lead a']);
    r.banco.linhas.push(fu('a', 'saiu', 'concluido', dias(0), dias(0)));
    await passo(page, 0, b); await expect.poll(() => nomes(page)).toEqual([]);
    expect(r.escritas).toEqual([]); expect(r.envio.saiu).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
test('desfazer nao apaga a marca refeita em outra aba', async ({ page }) => {
  const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toEqual(['Lead a']);
  await passo(page, 0, 'Não quer receber'); await expect.poll(() => r.escritas.length).toBe(1);
  r.banco.linhas[0] = { ...r.banco.linhas[0], concluido_em: dias(1) };
  await page.getByRole('button', { name: 'Desfazer' }).click(); await expect(page.getByText('Isto mudou em outro lugar')).toBeVisible(); expect(r.banco.linhas).toHaveLength(1);
});
test('gemeos: um em atendimento, encerrado ou com contato recente segura o outro; dois vencidos saem uma vez', async ({ page }) => {
  const m = x => ({ email: x + '@exemplo.test' });
  await abrir(page, [lead('a1', m('a')), lead('a2', { ...m('a'), status: 'Em Atendimento' }), lead('b1', m('b')), lead('b2', { ...m('b'), status: 'Perdido' }), lead('c1', m('c')), lead('c2', m('c')), lead('d1', m('d')), lead('d2', m('d')), lead('f1', m('f')), lead('f2', m('f'))],
    [...['d1', 'd2'].flatMap(i => [fu(i, 1, 'concluido', dias(-95), dias(-95), 'd@exemplo.test'), fu(i, 2, 'pendente', dias(-2), null, 'd@exemplo.test')]), fu('f1', 1, 'concluido', dias(-95), dias(-95), 'f@exemplo.test'), fu('f1', 2, 'pendente', dias(30), null, 'f@exemplo.test')], [{ id: 1, cliente_id: 'c2', created_at: dias(-10) }]);
  await expect.poll(() => nomes(page)).toEqual(['Lead d1']);
});
test('quem respondeu e depois pede para sair pode ser marcado, e some o WhatsApp', async ({ page }) => {
  const r = await abrir(page, [lead('a')], [fu('a', 1, 'concluido', dias(-9), dias(-9)), fu('a', 'respondeu', 'concluido', dias(-8), dias(-8))]);
  await expect(page.locator('#reat-corpo a.wa-pill')).toHaveCount(1);
  await page.locator('#reat-quem').selectOption('a'); await page.getByRole('button', { name: 'Pediu para sair' }).click();
  await expect(page.locator('#reat-corpo a.wa-pill')).toHaveCount(0); expect(r.banco.linhas.map(l => l.chave_externa)).toContain('reativacao|saiu|a|a@exemplo.test');
});
test('mudanca em massa nas fichas nao zera o lote; marcas de outro corretor nao contam', async ({ page }) => {
  const agora = new Date().toISOString(), deles = Array.from({ length: 30 }, (_, i) => ({ ...fu('o' + i, 1, 'concluido', agora, agora), user_id: '00000000-0000-4000-8000-0000000000ff' }));
  await abrir(page, [lead('a', { updated_at: agora }), lead('b', { updated_at: agora })], deles);
  await expect.poll(() => nomes(page)).toHaveLength(2);
});
test('leitura iniciada durante a gravacao, com foto velha, nao traz a pessoa de volta', async ({ page }) => {
  const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toEqual(['Lead a']);
  let gravar, ler; r.banco.atrasoGravar = new Promise(x => { gravar = x; });
  await passo(page, 0, 'Já enviei por fora'); await expect.poll(() => r.banco.gravando === true).toBe(true);
  r.banco.atraso = new Promise(x => { ler = x; });                       // a leitura pedida no meio espera a gravacao acabar
  await page.evaluate(() => { window.__p = renderReativacao(); }); await page.waitForTimeout(100); expect(r.banco.atraso).not.toBe(null);
  gravar(); await expect.poll(() => nomes(page)).toEqual([]);
  ler(); await page.evaluate(() => window.__p); await page.waitForTimeout(200); expect(await nomes(page)).toEqual([]);
});

// ---- segunda rodada do segundo agente (25/12) ----
for (const [nome, fazer] of [['enviar para outra pessoa', p => passo(p, 1, 'Enviar')], ['redesenhar a tela', p => p.evaluate(() => { renderReativacao(); })]]) {
  test(`marcar e logo ${nome}, com rede lenta: a marca nao se perde`, async ({ page }) => {
    const r = await abrir(page, [lead('a'), lead('b')]); await expect.poll(() => nomes(page)).toHaveLength(2);
    const quem = (await nomes(page))[0].replace('Lead ', '');
    let soltar; r.banco.atraso = new Promise(x => { soltar = x; });
    await passo(page, 0, 'Não quer receber'); await expect.poll(() => r.banco.atraso === null).toBe(true);
    await fazer(page); await page.waitForTimeout(100); soltar();
    await expect.poll(() => r.banco.linhas.map(l => l.chave_externa)).toEqual([`reativacao|saiu|${quem}|${quem}@exemplo.test`]);
    await expect.poll(() => nomes(page)).toHaveLength(1); expect(await nomes(page)).not.toContain('Lead ' + quem);
    if (!nome.startsWith('redesenhar')) await expect(page.getByText('ainda estou gravando')).toBeVisible();
    expect(r.envio.saiu).toEqual([]);
  });
}
test('lead sem e-mail marcado nao arrasta os outros sem e-mail', async ({ page }) => {
  await abrir(page, [lead('a', { email: '' }), lead('b', { email: '' }), lead('c', { email: null }), lead('ok')], [fu('a', 'respondeu', 'concluido', dias(-3), dias(-3), '')]);
  await expect.poll(() => nomes(page)).toEqual(['Lead ok', 'Lead a']);   // o segundo e a linha 'respondeu ao e-mail', so dele
  await expect(page.locator('#reat-corpo a.wa-pill')).toHaveCount(1);
});
test('desfazer que falha no meio pode ser repetido e termina', async ({ page }) => {
  const r = await abrir(page, [lead('a')], [fu('a', 1, 'concluido', dias(-95), dias(-95)), fu('a', 2, 'pendente', dias(-2))]); await expect.poll(() => nomes(page)).toHaveLength(1);
  await passo(page, 0, 'Já enviei por fora'); await expect.poll(() => nomes(page)).toEqual([]);
  let falhar = true; await page.route('**/rest/v1/follow_ups**', x => falhar && x.request().method() === 'DELETE' ? x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }) : x.fallback());
  await page.waitForTimeout(750); await page.getByRole('button', { name: 'Desfazer' }).click(); await expect(page.getByText('Não consegui desfazer')).toBeVisible();
  falhar = false; await page.getByRole('button', { name: 'Desfazer' }).click(); await expect.poll(() => nomes(page)).toEqual(['Lead a']);
  expect(r.banco.linhas.map(l => [l.chave_externa.split('|')[1], l.status]).sort()).toEqual([['1', 'concluido'], ['2', 'pendente']]);
});
test('ficha mudou em outro lugar: nao envia', async ({ page }) => {
  for (const [b, muda] of [['Enviar', { status: 'Perdido' }], ['Enviar', { status: 'Em Atendimento' }], ['Enviar', { email: 'outro@exemplo.test' }]]) {
    const c = lead('a'), r = await abrir(page, [c]); await expect.poll(() => nomes(page)).toHaveLength(1);
    Object.assign(c, muda); await passo(page, 0, b); await expect(page.getByText('A ficha desta pessoa mudou')).toBeVisible();
    expect(r.escritas).toEqual([]); expect(r.envio.saiu).toEqual([]);
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
test('ficha mudou depois de escrever por fora: "Ja enviei" e "Nao quer receber" continuam sendo anotados', async ({ page }) => {
  for (const [b, etapa] of [['Já enviei por fora', '1'], ['Não quer receber', 'saiu']]) {
    const c = lead('a'), r = await abrir(page, [c]); await expect.poll(() => nomes(page)).toHaveLength(1);
    c.status = 'Em Atendimento'; await passo(page, 0, b);
    await expect.poll(() => r.banco.linhas.map(l => l.chave_externa)).toContain(`reativacao|${etapa}|a|a@exemplo.test`); await page.unrouteAll({ behavior: 'ignoreErrors' });
  }
});
test('gemeo de outro corretor nao prende a pessoa', async ({ page }) => {
  const r = await abrir(page, [lead('a', { email: 'g@exemplo.test' }), lead('z', { email: 'g@exemplo.test', status: 'Em Atendimento', user_id: '00000000-0000-4000-8000-0000000000ff' })]);
  await expect.poll(() => nomes(page)).toEqual(['Lead a']); await passo(page, 0, 'Enviar');
  await expect.poll(() => r.envio.saiu.map(x => x.para)).toEqual(['g@exemplo.test']);
});

// ---- envio por dentro do CRM ----
test('enviar: sai um e-mail com nome, assunto e chave; anota esta etapa e agenda a proxima; sem aba e sem desfazer', async ({ page }) => {
  const r = await abrir(page, [lead('a', { nome: 'Maria Silva' })]); await expect.poll(() => nomes(page)).toHaveLength(1);
  await page.locator('#reat-corpo .reat-item').first().getByRole('button', { name: 'Enviar' }).dblclick(); await expect.poll(() => nomes(page)).toEqual([]);
  expect(r.envio.saiu).toHaveLength(1); const [e] = r.envio.saiu; expect([e.para, e.assunto, e.chave]).toEqual(['a@exemplo.test', 'Um oi do João Lucas', 'reativacao|1|a@exemplo.test']);
  for (const x of [e.texto, e.html]) { expect(x).toContain('Olá, Maria!'); expect(x).toContain('SAIR'); }
  expect(r.banco.linhas.map(l => [l.chave_externa, l.status])).toEqual([['reativacao|1|a|a@exemplo.test', 'concluido'], ['reativacao|2|a|a@exemplo.test', 'pendente']]);
  await expect(page.getByRole('button', { name: 'Desfazer' })).toHaveCount(0); expect(await page.evaluate(() => window.__abas)).toEqual([]);
});
test('enviar os de hoje: confirma, um por vez, cada um com o seu; cancelar nao envia', async ({ page }) => {
  const r = await abrir(page, ['a', 'b', 'c'].map(x => lead(x))); await expect.poll(() => nomes(page)).toHaveLength(3);
  page.once('dialog', d => d.dismiss()); await page.getByRole('button', { name: 'Enviar os 3' }).click(); await page.waitForTimeout(150); expect(r.envio.saiu).toEqual([]);
  page.once('dialog', d => { expect(d.message()).toContain('3 e-mail'); d.accept(); }); await page.getByRole('button', { name: 'Enviar os 3' }).click();
  await expect.poll(() => nomes(page)).toEqual([]); expect(r.envio.saiu.map(x => x.para).sort()).toEqual(['a@exemplo.test', 'b@exemplo.test', 'c@exemplo.test']); await expect(page.locator('#toast')).toContainText('3 enviado(s).');
});
test('lote: parar no meio; recusa de uma pessoa segue; envio nao ligado ou limite para tudo', async ({ page }) => {
  const seis = ['a', 'b', 'c', 'd'].map(x => lead(x)), vai = async () => { page.once('dialog', d => d.accept()); await page.getByRole('button', { name: 'Enviar os 4' }).click(); };
  let r = await abrir(page, seis); await expect.poll(() => nomes(page)).toHaveLength(4); r.envio.resposta = c => c.para.startsWith('b@') ? { motivo: 'falhou', mensagem: 'O Gmail não aceitou' } : null;
  await vai(); await expect.poll(() => nomes(page)).toEqual(['Lead b']); await expect(page.locator('.reat-lote')).toContainText('3 enviado(s), 1 não saiu. Não saiu: Lead b: O Gmail não aceitou'); await page.unrouteAll({ behavior: 'ignoreErrors' });
  for (const motivo of ['sem_config', 'limite', 'senha']) { r = await abrir(page, seis); await expect.poll(() => nomes(page)).toHaveLength(4); let n = 0; r.envio.resposta = () => { n++; return { motivo, mensagem: 'parou' }; }; await vai(); await expect(page.locator('.reat-lote')).toContainText('0 enviado(s), 1 não saiu'); await page.waitForTimeout(100); expect(n).toBe(1); expect(r.banco.linhas).toEqual([]); await page.unrouteAll({ behavior: 'ignoreErrors' }); }
  r = await abrir(page, seis); await expect.poll(() => nomes(page)).toHaveLength(4); await page.evaluate(() => { window.__pausaEnvio = 400; }); await vai(); await page.getByRole('button', { name: 'Parar' }).click(); await expect(page.locator('.reat-lote')).toContainText('enviado(s)'); await page.waitForTimeout(500);
  expect(r.envio.saiu.length).toBeLessThan(4); expect(await nomes(page)).toHaveLength(4 - r.envio.saiu.length);
});
test('saiu mas nao anotou: avisa e, ao clicar de novo, so anota', async ({ page }) => {
  const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toHaveLength(1);
  const tapa = x => x.request().method() === 'POST' ? x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }) : x.fallback(); await page.route('**/rest/v1/follow_ups**', tapa);
  await passo(page, 0, 'Enviar'); await expect(page.getByText('não consegui anotar')).toBeVisible(); expect(await nomes(page)).toHaveLength(1); await page.unroute('**/rest/v1/follow_ups**', tapa);
  await passo(page, 0, 'Enviar'); await expect.poll(() => nomes(page)).toEqual([]); expect(r.envio.saiu).toHaveLength(1);
});
test('queda da conexao no envio: nao anota como enviado e para', async ({ page }) => {
  const r = await abrir(page, [lead('a')]); await expect.poll(() => nomes(page)).toHaveLength(1); r.envio.resposta = () => 'cai';
  await passo(page, 0, 'Enviar'); await expect(page.locator('#toast')).toContainText('conexão caiu'); expect(await nomes(page)).toHaveLength(1); expect(r.banco.linhas).toEqual([]);
});
test('editar: vale so para a pessoa, ou guardado para todos; {nome} e troca; volta ao original', async ({ page }) => {
  const r = await abrir(page, [lead('a', { nome: 'Ana' }), lead('b', { nome: 'Bia' }), lead('c', { nome: '+55' })]); await expect.poll(() => nomes(page)).toHaveLength(3);
  const ver = async n => { const i = (await nomes(page)).indexOf(n); await passo(page, i, 'Ver e editar'); };
  await ver('Ana'); await page.fill('#reat-texto', 'Texto só da Ana <img src=x>\n\nSegundo'); await expect(page.locator('#reat-arte')).toContainText('Texto só da Ana <img src=x>'); expect(await page.locator('#reat-arte img').count()).toBe(0);
  await page.getByRole('button', { name: 'Enviar só para esta pessoa' }).click(); await expect.poll(() => nomes(page)).toHaveLength(2); expect(r.envio.saiu[0].texto).toContain('Texto só da Ana'); expect(r.modelos).toEqual([]);
  await page.waitForTimeout(750); await ver('Bia'); await page.fill('#reat-assunto', 'Novidade, {nome}'); await page.fill('#reat-texto', 'Para {nome}.'); await page.getByRole('button', { name: 'Guardar este texto' }).click(); await expect.poll(() => r.modelos.map(m => m.nome)).toEqual(['reativacao-1']);
  page.once('dialog', d => d.accept()); await page.getByRole('button', { name: 'Enviar os 2' }).click(); await expect.poll(() => nomes(page)).toEqual([]);
  const de = p => r.envio.saiu.find(x => x.para.startsWith(p)); expect(de('b@').assunto).toBe('Novidade, Bia'); expect(de('b@').texto).toContain('Para Bia.'); expect(de('c@').assunto).toBe('Novidade'); expect(de('c@').texto).not.toContain('{nome}');
});
test('voltar ao texto original apaga o guardado; sem ler os textos guardados, nao envia', async ({ page }) => {
  let r = await abrir(page, [lead('a')], [], [], { modelos: [{ nome: 'reativacao-1', assunto: 'Meu', corpo: 'Meu texto' }] }); await expect.poll(() => nomes(page)).toHaveLength(1);
  await passo(page, 0, 'Ver e editar'); await expect(page.locator('#reat-texto')).toHaveValue('Meu texto'); await page.getByRole('button', { name: 'Voltar ao texto original' }).click(); await expect(page.locator('#reat-assunto')).toHaveValue('Um oi do João Lucas'); expect(r.modelos).toEqual([]); await page.unrouteAll({ behavior: 'ignoreErrors' });
  r = await abrir(page, [lead('a')], [], [], { modelosFora: true }); await expect.poll(() => nomes(page)).toHaveLength(1); await passo(page, 0, 'Enviar'); await expect(page.getByText('Não consegui ler os seus textos')).toBeVisible(); expect(r.envio.saiu).toEqual([]);
});
test('lote: saiu e nao anotou, para e diz; clicar de novo nao repete', async ({ page }) => {
  const r = await abrir(page, [lead('a'), lead('b')]); await expect.poll(() => nomes(page)).toHaveLength(2);
  const tapa = x => x.request().method() === 'POST' ? x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } }) : x.fallback(); await page.route('**/rest/v1/follow_ups**', tapa);
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Enviar os 2' }).click(); await expect(page.locator('.reat-lote')).toContainText('não consegui anotar'); expect(r.envio.saiu).toHaveLength(1); expect(await nomes(page)).toHaveLength(2);
  await page.unroute('**/rest/v1/follow_ups**', tapa); await page.getByRole('button', { name: 'Enviar os 2' }).click(); await expect.poll(() => nomes(page)).toEqual([]); expect(r.envio.saiu.map(x => x.para).sort()).toEqual(['a@exemplo.test', 'b@exemplo.test']);
});
test('lote: duvida e contada a parte, com o nome, e o aviso seguinte nao a cobre', async ({ page }) => {
  const r = await abrir(page, ['a', 'b', 'c'].map(x => lead(x))); await expect.poll(() => nomes(page)).toHaveLength(3); const ordem = await nomes(page);
  let n = 0; r.envio.resposta = () => [{ motivo: 'duvida', mensagem: 'Não tenho certeza.' }, null, { motivo: 'saiu', mensagem: 'Pediu para não receber.' }][n++];
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Enviar os 3' }).click();
  await expect(page.locator('.reat-lote')).toContainText(`1 enviado(s), 1 em dúvida, 1 não saiu. Em dúvida, olhe os Enviados do Gmail: ${ordem[0]}: Não tenho certeza. Não saiu: ${ordem[2]}`);
});
test('{nome} sem nome: comeco de frase, meio e paragrafos', async ({ page }) => {
  await abrir(page, [lead('a')]); const f = (nome, assunto, corpo) => page.evaluate(async a => { const m = await import('/js/reativacao.js'); const e = m.montarEmail({ id: 'a', email: 'a@b.test', nome: a[0] }, 1, { assunto: a[1], corpo: a[2] }); return [e.assunto, e.texto]; }, [nome, assunto, corpo]);
  let e = await f('', '{nome}, uma novidade', 'Primeiro.\n\n{nome}, tudo bem?\n\nOi, {nome}. Fim'); expect(e[0]).toBe('Uma novidade'); expect(e[1]).toContain('Primeiro.\n\nTudo bem?\n\nOi. Fim');
  e = await f('Ana', '{nome}, uma novidade', 'x\n\n{nome}, tudo bem?'); expect(e[0]).toBe('Ana, uma novidade'); expect(e[1]).toContain('x\n\nAna, tudo bem?');
});
test('tela pedindo para redesenhar no meio do lote nao pula ninguem', async ({ page }) => {
  const r = await abrir(page, ['a', 'b', 'c', 'd', 'e'].map(x => lead(x))); await expect.poll(() => nomes(page)).toHaveLength(5); page.on('dialog', d => d.accept());
  await page.evaluate(() => { reatEnviarTodos(); window.__i = setInterval(() => renderReativacao(), 7); }); await expect(page.locator('#toast')).toContainText('5 enviado(s).'); await page.evaluate(() => clearInterval(window.__i)); expect(r.envio.saiu).toHaveLength(5);
});
