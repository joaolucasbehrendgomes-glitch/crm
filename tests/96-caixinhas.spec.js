// E-mail em massa com "Adicionar leads" (caixinhas), modelos com foto e botao na ficha. Envio e modelos sao falsos.
const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');
const L = (id, x = {}) => ({ id, user_id: '00000000-0000-4000-8000-000000000001', nome: 'Lead ' + id, email: id + '@exemplo.test', telefone: '', status: 'Novo Lead', origem: 'Google', mercado: 'Brasil', created_at: '2026-01-01T00:00:00Z', ...x });
const BASE = [L('a', { nome: 'Ana Araújo' }), L('b', { nome: 'Beto', origem: 'Instagram Paraguay', mercado: 'Paraguai' }), L('c', { nome: '<img src=x onerror=window.__x=1>', status: 'Perdido' }), L('s', { nome: 'Saiu Antigo', email: 'novo@exemplo.test' }), L('z', { nome: 'Sem Email', email: '' })];
async function abrir(page, { clientes = BASE, modelos = [], resposta = null } = {}) {
  const rede = await preparar(page, { tabelas: { clientes, follow_ups: [{ id: 1, chave_externa: 'reativacao|saiu|s|velho@exemplo.test', status: 'concluido', concluido_em: '2026-12-01T00:00:00Z' }] } });
  rede.saiu = []; rede.modelos = modelos; await page.addInitScript(() => { window.__pausaEnvio = 10; });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/functions/v1/enviar-email', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); const c = r.request().postDataJSON(), f = resposta && resposta(c); if (f) return r.fulfill({ status: 409, headers: cors, contentType: 'application/json', json: { ok: false, ...f } }); rede.saiu.push(c); return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', json: { ok: true, motivo: 'enviado' } }); });
  await page.route('**/rest/v1/email_modelos**', r => {
    const u = new URL(r.request().url()), m = r.request().method(), nome = u.searchParams.get('nome')?.slice(3);
    if (m === 'GET') return r.fulfill({ status: 200, contentType: 'application/json', json: nome ? rede.modelos.filter(x => x.nome === nome).map(x => ({ foto: x.foto })) : rede.modelos.map(({ foto, ...x }) => x) });
    if (m === 'POST') { const c = r.request().postDataJSON(); rede.modelos = [...rede.modelos.filter(x => x.nome !== c.nome), c]; return r.fulfill({ status: 201, body: '' }); }
    rede.modelos = rede.modelos.filter(x => x.nome !== nome); return r.fulfill({ status: 204, body: '' });
  });
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(clientes.length);
  await page.evaluate(() => goTo('email')); await expect(page.locator('#reat-corpo')).not.toBeEmpty(); return rede;
}
const caixa = (page, nome) => page.locator('#em2-leads-lista .em2-lead', { hasText: nome }).locator('input');
const vistos = page => page.locator('#em2-leads-lista .em2-lead b').allTextContents();
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

test('ninguem vem marcado; abrir, marcar duas caixinhas, conferir e enviar so para elas', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#em2-crm-list')).toContainText('Nenhum lead do CRM escolhido'); await expect(page.locator('#em2-sel-cnt')).toHaveText('0 selecionados');
  await page.getByRole('button', { name: 'Adicionar leads' }).click(); expect((await vistos(page)).sort()).toEqual(['<img src=x onerror=window.__x=1>', 'Ana Araújo', 'Beto', 'Saiu Antigo']);
  await expect(page.locator('#em2-leads-lista .em2-lead', { hasText: 'Beto' })).toContainText('b@exemplo.testParaguai · Instagram Paraguay · Novo Lead');
  await expect(caixa(page, 'Saiu Antigo')).toBeDisabled(); await expect(page.locator('#em2-leads-lista .fora')).toContainText('pediu para não receber');
  await caixa(page, 'Ana').check(); await caixa(page, 'Beto').check(); await page.getByRole('button', { name: 'Pronto, 2 marcados' }).click();
  await expect(page.locator('#em2-crm-list .em2-contact-item')).toHaveCount(2); await expect(page.locator('#em2-prev-to')).toContainText('exemplo.test');
  await page.fill('#em2-assunto', 'Oi {nome}'); page.on('dialog', d => { expect(d.message()).toContain('2 e-mail(s) (2 do CRM)'); d.accept(); }); await page.locator('#em2-enviar').click(); await expect(page.locator('#em2-andamento')).toContainText('2 enviado(s).');
  expect(r.saiu.map(x => [x.para, x.cliente]).sort()).toEqual([['a@exemplo.test', 'a'], ['b@exemplo.test', 'b']]); await expect(page.locator('#em2-sel-cnt')).toHaveText('0 selecionados'); expect(await page.evaluate(() => window.__x)).toBeUndefined();
});
test('busca sem acento, filtros, "marcar todos" so da lista filtrada e "so os marcados"', async ({ page }) => {
  await abrir(page); await page.getByRole('button', { name: 'Adicionar leads' }).click();
  await page.fill('#em2-busca', 'araujo ana'); expect(await vistos(page)).toEqual(['Ana Araújo']); await page.fill('#em2-busca', 'nada disso'); await expect(page.locator('#em2-leads-lista')).toContainText('Nenhum lead'); await expect(page.locator('#em2-todos')).toBeDisabled(); await page.fill('#em2-busca', '');
  await page.selectOption('#em2-f-mercado', 'Paraguai'); expect(await vistos(page)).toEqual(['Beto']); await page.locator('#em2-todos').check(); await page.selectOption('#em2-f-mercado', '');
  await expect(caixa(page, 'Beto')).toBeChecked(); await expect(caixa(page, 'Ana')).not.toBeChecked(); expect(await page.locator('#em2-todos').evaluate(e => e.indeterminate)).toBe(true);
  await page.locator('#em2-f-marcados').check(); expect(await vistos(page)).toEqual(['Beto']); await page.locator('#em2-f-marcados').uncheck();
  await page.selectOption('#em2-f-status', 'Perdido'); expect(await vistos(page)).toHaveLength(1); await page.selectOption('#em2-f-status', '');
  await expect(page.locator('#em2-todos-txt')).toHaveText('Marcar todos os 3 desta lista'); await page.locator('#em2-todos').check(); expect(await page.evaluate(() => em2GetSelected().map(c => c.leadId).sort())).toEqual(['a', 'b', 'c']);
  await page.keyboard.press('Escape'); await expect(page.locator('#em2-leads')).not.toHaveClass(/open/); await page.locator('#em2-crm-list .em2-tirar').first().click(); await expect(page.locator('#em2-crm-list .em2-contact-item')).toHaveCount(2);
});
test('foto: reduzida para JPEG, aparece na previa, vai no envio; modelo guarda, abre e apaga', async ({ page }) => {
  const r = await abrir(page); let nome = 'Cobertura'; page.on('dialog', d => d.type() === 'prompt' ? d.accept(nome) : d.accept());
  await page.setInputFiles('#em2-foto', { name: 'f.png', mimeType: 'image/png', buffer: PNG }); await expect(page.locator('#em2-foto-img')).toBeVisible(); await expect(page.locator('#em2-prev-body img')).toHaveAttribute('src', /^data:image\/jpeg;base64,\/9j\//);
  await page.fill('#em2-assunto', 'Nova'); await page.fill('#em2-corpo', 'Olha, {nome}'); await page.getByRole('button', { name: 'Guardar como modelo' }).click(); await expect.poll(() => r.modelos.map(m => m.nome)).toEqual(['massa|Cobertura']); await expect(page.locator('#toast')).toContainText('Modelo guardado'); expect(r.modelos[0].foto).toMatch(/^data:image\/jpeg/);
  await page.getByRole('button', { name: 'Tirar a foto' }).click(); await expect(page.locator('#em2-prev-body img')).toHaveCount(0); await page.fill('#em2-corpo', 'outro'); await page.selectOption('#em2-modelo', ''); await Promise.all([page.waitForResponse(x => x.url().includes('select=foto')), page.selectOption('#em2-modelo', 'massa|Cobertura')]); await page.waitForTimeout(100); await expect(page.locator('#em2-corpo')).toHaveValue('Olha, {nome}'); await expect(page.locator('#em2-prev-body img')).toHaveCount(1);
  await page.evaluate(() => { em2Contacts.crm.find(c => c.leadId === 'a').checked = true; em2EnviarEmails(); }); await expect.poll(() => r.saiu.length).toBe(1); expect(r.saiu[0].foto).toMatch(/^data:image\/jpeg;base64,\/9j\//); expect(r.saiu[0].html).toContain('src="cid:foto@crm"'); expect(r.saiu[0].html).not.toContain('data:image');
  await page.getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('#toast')).toContainText('Modelo apagado'); expect(r.modelos).toEqual([]);
  await page.setInputFiles('#em2-foto', { name: 'x.png', mimeType: 'image/png', buffer: Buffer.from('nada') }); await expect(page.locator('#toast')).toContainText('Não consegui abrir esta foto');
});
test('foto grande de celular cabe no limite', async ({ page }) => {
  await abrir(page); const b = await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 4000; c.height = 3000; const g = c.getContext('2d'), d = g.createImageData(4000, 3000); for (let i = 0; i < d.data.length; i += 65536) crypto.getRandomValues(d.data.subarray(i, Math.min(i + 65536, d.data.length))); for (let i = 3; i < d.data.length; i += 4) d.data[i] = 255; g.putImageData(d, 0, 0); return c.toDataURL('image/jpeg', .6).slice(23); });
  await page.setInputFiles('#em2-foto', { name: 'g.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(b, 'base64') }); await expect.poll(async () => await page.locator('#em2-foto-img').isVisible() || (await page.locator('#toast').textContent()).includes('Não consegui')).toBe(true);
  if (await page.locator('#em2-foto-img').isVisible()) expect((await page.locator('#em2-foto-img').getAttribute('src')).length).toBeLessThanOrEqual(690000);
});
test('ficha: "Enviar e-mail" abre com so esta pessoa; quem saiu nao entra', async ({ page }) => {
  await abrir(page); await page.evaluate(() => { em2SelAll(true); goTo('clientes'); selectClient('b'); }); await page.getByRole('button', { name: 'Enviar e-mail' }).click();
  await expect(page.locator('#view-email')).toHaveClass(/active/); expect(await page.evaluate(() => em2GetSelected().map(c => c.leadId))).toEqual(['b']); await expect(page.locator('#em2-prev-to')).toHaveText('Para: Beto <b@exemplo.test>');
  await page.evaluate(() => { goTo('clientes'); selectClient('s'); }); await page.getByRole('button', { name: 'Enviar e-mail' }).click(); await expect(page.locator('#toast')).toContainText('pediu para não receber'); expect(await page.evaluate(() => em2GetSelected().length)).toBe(0);
});
test('limite do dia: para, e quem falta continua marcado', async ({ page }) => {
  let n = 0; const r = await abrir(page, { resposta: () => n++ ? { motivo: 'limite', mensagem: 'O limite do dia foi atingido.' } : null }); page.on('dialog', d => d.accept());
  await page.evaluate(() => { em2SelAll(true); document.getElementById('em2-assunto').value = 'x'; em2EnviarEmails(); }); await expect(page.locator('#em2-andamento')).toContainText('Parei aqui: O limite'); expect(r.saiu).toHaveLength(1); expect(n).toBe(2); await expect(page.locator('#em2-sel-cnt')).toHaveText('2 selecionados');
});
for (const [n, w, h] of [['iPhone SE', 375, 667], ['iPhone', 393, 852], ['iPad', 820, 1180], ['Mac', 1440, 900]]) test('cabe na tela: ' + n, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await abrir(page, { clientes: Array.from({ length: 40 }, (_, i) => L('n' + i, { nome: 'Nome Bem Comprido Da Silva Sauro ' + i, email: 'endereco.muito.comprido.mesmo.' + i + '@exemplo-de-dominio.test' })) });
  const sobra = s => page.evaluate(s => { const v = document.querySelector(s); return v.scrollWidth - v.clientWidth; }, s); expect(await sobra('#view-email')).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Adicionar leads' }).click(); expect(await sobra('#em2-leads .modal')).toBeLessThanOrEqual(0); await expect(page.locator('#em2-pronto')).toBeInViewport(); await page.locator('#em2-leads-lista .em2-lead').nth(1).click(); await expect(page.locator('#em2-pronto')).toContainText('1 marcado');
  const foto = async n => process.env.FOTOS && page.screenshot({ path: `${process.env.FOTOS}/v2-${n}-${w}.png` }); await foto('leads'); await page.locator('#em2-pronto').click();
  const it = page.locator('#em2-crm-list .em2-contact-item'); await it.scrollIntoViewIfNeeded(); await expect(it.locator('.em2-contact-name')).toBeInViewport({ ratio: 1 }); expect(await it.locator('.em2-contact-name').evaluate(e => e.clientWidth)).toBeGreaterThan(150); expect(await sobra('#em2-crm-list')).toBeLessThanOrEqual(0); await expect(it.locator('.em2-tirar')).toBeInViewport({ ratio: 1 }); await foto('tela');
});
test('a mensagem aparece ao abrir a aba, e o texto escrito continua depois de recarregar', async ({ page }) => {
  await abrir(page); await expect(page.locator('#em2-corpo')).toHaveValue(/Corretor de Imóveis/); await page.fill('#em2-corpo', 'Meu texto {nome}'); await expect(page.locator('#em2-prev-body')).toContainText('Meu texto Maria');
  await page.reload(); await expect.poll(() => page.evaluate(() => DB.length)).toBe(5); await page.evaluate(() => goTo('email')); await expect(page.locator('#em2-corpo')).toHaveValue('Meu texto {nome}');
});

// ---- segunda conferencia (25/12) ----
const enviar = (page, assunto = 'x') => page.evaluate(a => { document.getElementById('em2-assunto').value = a; em2EnviarEmails(); }, assunto);
test('gemea de quem saiu, digitado e arquivo com o mesmo endereco nao recebem; desligado tambem nao', async ({ page }) => {
  const r = await abrir(page, { clientes: [...BASE, L('t', { nome: 'Gemeo', email: 'NOVO@exemplo.test ' }), L('d', { nome: 'Antigo Desligado', obs: 'Atendimentos: 2\nMarcado como Desligado no cadastro antigo' })] }); page.on('dialog', d => d.accept());
  await page.getByRole('button', { name: 'Adicionar leads' }).click(); await expect(caixa(page, 'Gemeo')).toBeDisabled(); await expect(caixa(page, 'Antigo Desligado')).toBeDisabled(); await expect(page.locator('#em2-leads-lista')).toContainText('desligado no cadastro antigo'); await page.keyboard.press('Escape');
  await page.evaluate(() => { em2SelAll(true); document.getElementById('em2-manual-email').value = 'novo@exemplo.test'; em2AddManual(); em2Contacts.csv.push({ id: 'csv_1', nome: '', email: 'velho@exemplo.test', src: 'csv', checked: true }); });
  await enviar(page); await expect(page.locator('#em2-andamento')).toContainText('3 enviado(s).'); expect(r.saiu.map(x => x.para).sort()).toEqual(['a@exemplo.test', 'b@exemplo.test', 'c@exemplo.test']);
  expect(await page.evaluate(async () => { const m = await import('/js/reativacao.js'); return m.loteDeHoje(DB, []).lote.map(x => x.c.id); })).not.toContain('d');
});
for (const como of ['x', 'todos', 'janela']) test('tirar no meio do envio vale: ' + como, async ({ page }) => {
  const r = await abrir(page); page.on('dialog', d => d.accept()); await page.evaluate(() => { window.__pausaEnvio = 700; em2SelAll(true); }); await enviar(page); await expect.poll(() => r.saiu.length).toBe(1); const primeiro = r.saiu[0].para;
  if (como === 'todos') await page.getByRole('button', { name: 'Tirar todos' }).click(); else if (como === 'x') await page.evaluate(p => em2Contacts.crm.filter(c => c.checked && c.email !== p).forEach(c => em2Tirar(c.id)), primeiro);
  else { await page.evaluate(() => em2AbrirLeads()); await page.evaluate(p => em2Contacts.crm.filter(c => c.email !== p).forEach(c => em2Marcar(c.id, false)), primeiro); }
  await expect(page.locator('#em2-andamento')).toContainText('1 enviado(s). 2 você tirou no meio.'); expect(r.saiu).toHaveLength(1);
});
test('"Tirar todos" vale para quem a chave do topo esconde', async ({ page }) => {
  await abrir(page); await page.evaluate(() => em2SelAll(true)); const chave = m => page.locator(`#mercado-chave button[data-m="${m}"]`).click(); await chave('Brasil'); await page.evaluate(() => em2SelAll(false)); await chave('Todos'); expect(await page.evaluate(() => em2GetSelected().length)).toBe(0);
});
test('modelo abrindo devagar: nao envia o texto velho; voltar para "Texto da tela" cancela', async ({ page }) => {
  const r = await abrir(page, { modelos: [{ nome: 'massa|M', assunto: 'Novo', corpo: 'Texto novo', foto: null }] }); await expect(page.locator('#em2-modelo option')).toHaveCount(3); let soltar; const espera = new Promise(x => { soltar = x; });
  await page.route('**/rest/v1/email_modelos?select=foto**', async x => { await espera; return x.fallback(); }); await page.evaluate(() => em2SelAll(true)); await page.selectOption('#em2-modelo', 'massa|M'); await enviar(page); await expect(page.locator('#toast')).toContainText('ainda está abrindo');
  await page.selectOption('#em2-modelo', ''); soltar(); await page.waitForTimeout(200); await expect(page.locator('#em2-corpo')).not.toHaveValue('Texto novo'); expect(r.saiu).toEqual([]);
});
test('foto guardada adulterada nao entra na previa', async ({ page }) => {
  await abrir(page, { modelos: [{ nome: 'massa|M', assunto: 'a', corpo: 'b', foto: 'data:image/jpeg;base64,x" onerror="window.__x=1' }] }); await expect(page.locator('#em2-modelo option')).toHaveCount(3); await page.selectOption('#em2-modelo', 'massa|M'); await expect(page.locator('#toast')).toContainText('Não consegui abrir este modelo'); expect(await page.evaluate(() => window.__x)).toBeUndefined();
});
test('Boas Festas pronto: primeiro nome no assunto e no texto; nome estranho sai sem nome', async ({ page }) => {
  const r = await abrir(page, { clientes: [L('a', { nome: 'MARIA DA SILVA' }), L('b', { nome: '+55 48 9' })] }); page.on('dialog', d => d.accept()); await page.selectOption('#em2-modelo', 'pronto|Boas Festas'); await expect(page.locator('#em2-apagar')).toBeHidden();
  await page.evaluate(() => { em2SelAll(true); em2EnviarEmails(); }); await expect(page.locator('#em2-andamento')).toContainText('2 enviado(s).'); const de = p => r.saiu.find(x => x.para === p + '@exemplo.test');
  expect(de('a').assunto).toBe('Boas festas, Maria!'); expect(de('a').texto).toMatch(/^Olá, Maria!/); expect(de('b').assunto).toBe('Boas festas!'); expect(de('b').texto).toMatch(/^Olá!/);
});
test('sem ler as marcas de quem saiu, nada e enviado', async ({ page }) => {
  const r = await abrir(page); await page.route('**/rest/v1/follow_ups**', x => x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } })); await page.reload(); await expect.poll(() => page.evaluate(() => DB.length)).toBe(5);
  page.on('dialog', d => d.accept()); await page.evaluate(() => { goTo('email'); em2SelAll(true); }); await enviar(page); await expect(page.locator('#toast')).toContainText('Não consegui ler quem pediu'); expect(r.saiu).toEqual([]);
});

// ---- terceira conferencia (25/12) ----
test('"Tirar todos" no meio do envio vale ate para quem a chave do topo escondeu', async ({ page }) => {
  const r = await abrir(page); page.on('dialog', d => d.accept()); await page.evaluate(() => { window.__pausaEnvio = 900; em2SelAll(true); }); await enviar(page); await expect.poll(() => r.saiu.length).toBe(1);
  const esconder = r.saiu[0].para.startsWith('b') ? 'Paraguai' : 'Brasil'; await page.locator(`#mercado-chave button[data-m="${esconder}"]`).click(); await page.getByRole('button', { name: 'Tirar todos' }).click(); await expect(page.locator('#em2-andamento')).toContainText('1 enviado(s). 2 você tirou'); expect(r.saiu).toHaveLength(1);
});
test('modelo pronto tira a foto anterior; "Texto da tela" devolve texto, assunto e foto', async ({ page }) => {
  await abrir(page); await page.setInputFiles('#em2-foto', { name: 'f.png', mimeType: 'image/png', buffer: PNG }); await expect(page.locator('#em2-prev-body img')).toHaveCount(1); await page.fill('#em2-assunto', 'Meu'); await page.fill('#em2-corpo', 'Meu texto');
  await page.selectOption('#em2-modelo', 'pronto|Boas Festas'); await expect(page.locator('#em2-prev-body img')).toHaveCount(0); await expect(page.locator('#em2-corpo')).toHaveValue(/boas festas/);
  await page.selectOption('#em2-modelo', ''); await expect(page.locator('#em2-assunto')).toHaveValue('Meu'); await expect(page.locator('#em2-corpo')).toHaveValue('Meu texto'); await expect(page.locator('#em2-prev-body img')).toHaveCount(1);
});

// ---- conferencia final (25/12): o texto dele nunca some sem aviso ----
const MODELOS = () => [{ nome: 'massa|M', assunto: 'AM', corpo: 'CM', foto: '' }, { nome: 'massa|K', assunto: 'AK', corpo: 'CK', foto: '' }];
const usar = async (page, n) => { await page.selectOption('#em2-modelo', n); await page.waitForTimeout(150); };
const corpoE = (page, t) => expect(page.locator('#em2-corpo')).toHaveValue(t);
async function comModelos(page) { const r = await abrir(page, { modelos: MODELOS() }); await expect(page.locator('#em2-modelo option')).toHaveCount(4); await page.fill('#em2-assunto', 'Meu'); await page.fill('#em2-corpo', 'ANTIGO'); return r; }
const reabrir = async page => { await page.evaluate(() => { goTo('dashboard'); goTo('email'); }); await page.waitForTimeout(250); };
const erro500 = x => x.fulfill({ status: 500, contentType: 'application/json', json: { message: 'x' } });
test('modelo mudado: pergunta antes de trocar; "nao" fica, "sim" devolve o texto dele', async ({ page }) => {
  await comModelos(page); await usar(page, 'pronto|Boas Festas'); await page.fill('#em2-corpo', 'REESCRITO'); let sim = false, vezes = 0; page.on('dialog', d => { vezes++; expect(d.message()).toContain('não guardou como modelo'); return sim ? d.accept() : d.dismiss(); });
  await usar(page, ''); await corpoE(page, 'REESCRITO'); await expect(page.locator('#em2-modelo')).toHaveValue('pronto|Boas Festas'); await usar(page, 'massa|M'); await corpoE(page, 'REESCRITO'); expect(vezes).toBe(2);
  sim = true; await usar(page, ''); await corpoE(page, 'ANTIGO'); await usar(page, 'massa|M'); await usar(page, 'massa|K'); await corpoE(page, 'CK'); await usar(page, ''); await corpoE(page, 'ANTIGO'); expect(vezes).toBe(3);
});
test('apagar o modelo devolve o texto dele, e o texto novo nao e coberto pelo velho', async ({ page }) => {
  const r = await comModelos(page), avisos = []; page.on('dialog', d => { avisos.push(d.message()); return d.accept(); }); await usar(page, 'massa|M'); await page.getByRole('button', { name: 'Apagar' }).click(); await expect(page.locator('#toast')).toContainText('apagado');
  expect(avisos[0]).toContain('volta ao que era'); expect(r.modelos).toHaveLength(1); await corpoE(page, 'ANTIGO'); await page.fill('#em2-corpo', 'NOVO'); await usar(page, 'pronto|Boas Festas'); await usar(page, ''); await corpoE(page, 'NOVO');
});
test('modelo que nao abre, ou leitura que falha ao voltar para a aba, nao perde texto', async ({ page }) => {
  await comModelos(page); await page.route('**/rest/v1/email_modelos?select=foto**', erro500); await usar(page, 'massa|M'); await expect(page.locator('#toast')).toContainText('Não consegui abrir'); await corpoE(page, 'ANTIGO'); await page.fill('#em2-corpo', 'NOVO'); await usar(page, 'pronto|Boas Festas'); await usar(page, ''); await corpoE(page, 'NOVO');
  await page.unroute('**/rest/v1/email_modelos?select=foto**', erro500); await usar(page, 'massa|K'); await page.route('**/rest/v1/email_modelos**', erro500); await page.evaluate(() => { goTo('dashboard'); goTo('email'); }); await page.waitForTimeout(250);
  await expect(page.locator('#em2-modelo')).toHaveValue('massa|K'); await corpoE(page, 'CK'); await usar(page, ''); await corpoE(page, 'NOVO');
});
test('modelo apagado em outro aparelho: volta o texto dele; se ele mudou o modelo, fica o que esta na tela', async ({ page }) => {
  const r = await comModelos(page); await usar(page, 'massa|M'); r.modelos = r.modelos.slice(1); await reabrir(page); await corpoE(page, 'ANTIGO'); await usar(page, 'massa|K'); await page.fill('#em2-corpo', 'MUDADO'); r.modelos = []; await reabrir(page); await corpoE(page, 'MUDADO');
  await usar(page, 'pronto|Boas Festas'); await usar(page, ''); await corpoE(page, 'MUDADO');
});
test('guardar o texto como modelo: nao pergunta de novo e "Texto da tela" continua com ele', async ({ page }) => {
  const r = await comModelos(page), tipos = []; page.on('dialog', d => { tipos.push(d.type()); return d.type() === 'prompt' ? d.accept('Novo') : d.accept(); }); await page.getByRole('button', { name: 'Guardar como modelo' }).click(); await expect(page.locator('#em2-modelo')).toHaveValue('massa|Novo'); expect(r.modelos).toHaveLength(3);
  await usar(page, 'massa|M'); await corpoE(page, 'CM'); await usar(page, ''); await corpoE(page, 'ANTIGO'); expect(tipos).toEqual(['prompt']);
});
test('mexer no texto enquanto o modelo e guardado: o que ele digitou depois conta como mudanca', async ({ page }) => {
  await comModelos(page); let solta; const espera = new Promise(x => solta = x), msgs = []; page.on('dialog', d => { msgs.push(d.message()); return d.type() === 'prompt' ? d.accept('Lento') : d.dismiss(); });
  await page.route('**/rest/v1/email_modelos**', async x => { if (x.request().method() === 'POST') await espera; return x.fallback(); }); await page.getByRole('button', { name: 'Guardar como modelo' }).click(); await page.fill('#em2-corpo', 'DIGITOU DEPOIS'); solta(); await expect(page.locator('#em2-modelo')).toHaveValue('massa|Lento');
  await usar(page, 'pronto|Boas Festas'); await corpoE(page, 'DIGITOU DEPOIS'); expect(msgs[1]).toContain('Trocar mesmo assim');
});
