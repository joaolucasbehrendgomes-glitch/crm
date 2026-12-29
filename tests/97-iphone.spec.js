// CRM no iPhone (atalho da Tela de Inicio), foto no lugar da marca {foto}, envio pronto e tela acesa. Envio, modelos e banco sao falsos.
const { test, expect } = require('@playwright/test');
const fs = require('fs'); const path = require('path');
const { preparar } = require('./helpers');
const RAIZ = path.join(__dirname, '..');
const L = (id, x = {}) => ({ id, user_id: '00000000-0000-4000-8000-000000000001', nome: 'Lead ' + id, email: id + '@exemplo.test', telefone: '', status: 'Novo Lead', origem: 'Google', mercado: 'Brasil', local: 'Jurerê, Florianópolis', created_at: '2026-01-01T00:00:00Z', ...x });
const LISTA = { nome: 'lista|Ano Novo, Jurerê', assunto: 'pronto|Ano Novo 2027', corpo: 'a, b,s,nao-existe' };
const BASE = [L('a', { nome: 'ana araújo' }), L('b', { nome: 'Beto' }), L('c'), L('s', { obs: 'Não enviar e-mail em massa: marcado como Desligado no cadastro antigo' })];
async function abrir(page, { clientes = BASE, modelos = [LISTA], resposta = null } = {}) {
  const rede = await preparar(page, { tabelas: { clientes, follow_ups: [] } }); rede.saiu = []; rede.modelos = modelos; rede.erros = []; page.on('pageerror', e => rede.erros.push(e.message));
  await page.addInitScript(() => { window.__pausaEnvio = 10; window.__luz = []; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: async t => { window.__luz.push('pede ' + t); return { release: async () => { window.__luz.push('solta'); } }; } } }); });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/functions/v1/enviar-email', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); const c = r.request().postDataJSON(), f = resposta && resposta(c); if (f) return r.fulfill({ status: 409, headers: cors, contentType: 'application/json', json: { ok: false, ...f } }); rede.saiu.push(c); return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', json: { ok: true, motivo: 'enviado' } }); });
  await page.route('**/rest/v1/email_modelos**', r => {
    const u = new URL(r.request().url()), m = r.request().method(), nome = u.searchParams.get('nome')?.slice(3);
    if (m === 'GET') return r.fulfill({ status: 200, contentType: 'application/json', json: nome ? rede.modelos.filter(x => x.nome === nome).map(x => ({ foto: x.foto })) : rede.modelos.map(({ foto, ...x }) => x) });
    if (m === 'DELETE') rede.modelos = rede.modelos.filter(x => x.nome !== nome); return r.fulfill({ status: 204, body: '' });
  });
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(clientes.length);
  await page.evaluate(() => goTo('email')); await expect(page.locator('#reat-corpo')).not.toBeEmpty(); return rede;
}
const pronto = page => page.getByRole('button', { name: 'Abrir e conferir' });
const marcados = page => page.evaluate(() => em2GetSelected().map(c => c.leadId).sort());

test('atalho: manifesto e icones sao arquivos de verdade, no tamanho certo', async ({ page, request }) => {
  await preparar(page, { logado: false }); await page.goto('/index.html');
  const alvo = await page.evaluate(() => ({ m: document.querySelector('link[rel=manifest]').href, i: document.querySelector('link[rel=apple-touch-icon]').href, t: document.querySelector('meta[name=apple-mobile-web-app-title]').content, c: document.querySelector('meta[name=apple-mobile-web-app-capable]').content, v: document.querySelector('meta[name=viewport]').content }));
  expect(alvo.t).toBe('Realtor Pro'); expect(alvo.c).toBe('yes'); expect(alvo.v).toContain('viewport-fit=cover');
  const m = await (await request.get(alvo.m)).json(); expect(m).toMatchObject({ short_name: 'Realtor Pro', display: 'standalone', start_url: './', scope: './' });
  const lado = b => { expect(b.subarray(1, 4).toString()).toBe('PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  expect(lado(await (await request.get(alvo.i)).body())).toEqual([180, 180]);
  for (const i of m.icons) { const r = await request.get(new URL(i.src, alvo.m).href); expect(r.status()).toBe(200); expect(lado(await r.body()).join('x')).toBe(i.sizes); }
});
test('envio pronto: abre com o texto, a foto e so as pessoas da lista; nada sai antes do clique', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#em2-prontos')).toContainText('E-mail pronto para 4 pessoas'); expect(await marcados(page)).toEqual([]);
  await page.evaluate(() => { em2Contacts.crm.find(c => c.leadId === 'c').checked = true; });                      // quem estava marcado antes sai
  await pronto(page).click(); await expect(page.locator('#toast')).toContainText('2 de 4 pessoas marcadas'); expect(await marcados(page)).toEqual(['a', 'b']);
  await expect(page.locator('#em2-prev-subj')).toHaveText('Ana, um 2027 de grandes conquistas!'); await expect(page.locator('#em2-prev-body')).not.toContainText('{foto}');
  const ordem = await page.locator('#em2-prev-body').innerHTML(); expect(ordem.indexOf('podes contar comigo.')).toBeGreaterThan(0); expect(ordem.indexOf('<img')).toBeGreaterThan(ordem.indexOf('podes contar comigo.')); expect(ordem.indexOf('Um grande abraço')).toBeGreaterThan(ordem.indexOf('<img'));
  await expect(page.locator('#em2-prev-body img')).toHaveCount(1); expect(await page.locator('#em2-prev-body img').evaluate(i => i.decode().then(() => i.naturalWidth))).toBe(1200);
  expect(r.saiu).toEqual([]);
  page.once('dialog', d => d.dismiss()); await page.locator('#em2-enviar').click(); await expect(page.locator('#em2-enviar')).toBeEnabled(); await page.waitForTimeout(150); expect(r.saiu).toEqual([]); expect(await page.evaluate(() => window.__luz)).toEqual([]);
  page.once('dialog', d => { expect(d.message()).toContain('Enviar agora 2 e-mail(s) (2 do CRM)'); d.accept(); }); await page.locator('#em2-enviar').click(); await expect(page.locator('#em2-andamento')).toContainText('2 enviado(s).');
  expect(r.saiu.map(x => x.para).sort()).toEqual(['a@exemplo.test', 'b@exemplo.test']);
  for (const x of r.saiu) { expect(x.texto + x.html + x.assunto).not.toContain('{'); expect(x.texto).toContain('podes contar comigo.\n\nUm grande abraço'); expect(x.html.match(/cid:foto@crm/g)).toHaveLength(1); expect(x.foto).toMatch(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+={0,2}$/); expect(x.foto.length).toBeLessThanOrEqual(700000); expect(x.html.length).toBeLessThan(60000); expect(JSON.stringify(x).length).toBeLessThan(900000); }
  expect(await page.evaluate(() => window.__luz)).toEqual(['pede screen', 'solta']); expect(r.erros).toEqual([]);
});
test('envio pronto: tirar o aviso nao mexe em lead; modelo que sumiu avisa; sem lista nao aparece nada', async ({ page }) => {
  const r = await abrir(page, { modelos: [LISTA, { nome: 'lista|<img src=x onerror=window.__x=1>', assunto: 'massa|sumiu', corpo: 'a' }] });
  await page.locator('.em2-resto summary').click(); await pronto(page).nth(1).click(); await expect(page.locator('#toast')).toContainText('não existe mais'); expect(await marcados(page)).toEqual([]); expect(await page.evaluate(() => window.__x)).toBeUndefined();
  page.on('dialog', d => d.accept()); await page.getByRole('button', { name: 'Tirar este aviso' }).first().click(); await expect(pronto(page)).toHaveCount(1); await page.getByRole('button', { name: 'Tirar este aviso' }).click(); await expect(page.locator('#em2-prontos')).toBeHidden();
  expect(r.modelos).toEqual([]); expect(r.escritas.filter(e => e.tabela === 'clientes')).toEqual([]);
});
test('envio pronto: texto mudado e nao guardado pergunta antes; foto que nao abre nao marca ninguem', async ({ page }) => {
  await abrir(page); await page.selectOption('#em2-modelo', 'pronto|Boas Festas'); await page.fill('#em2-corpo', 'texto dele'); page.once('dialog', d => d.dismiss()); await pronto(page).click(); await page.waitForTimeout(150);
  await expect(page.locator('#em2-corpo')).toHaveValue('texto dele'); expect(await marcados(page)).toEqual([]);
  await page.route('**/img/ano-novo-2027.jpg', x => x.abort()); page.once('dialog', d => d.accept()); await pronto(page).click(); await expect(page.locator('#toast')).toContainText('Não consegui abrir este modelo'); expect(await marcados(page)).toEqual([]);
});
test('marca {foto}: sem foto ela some; duas marcas usam so a primeira; sem marca a foto abre o e-mail', async ({ page }) => {
  await abrir(page); const f = (t, c) => page.evaluate(async ([t, c]) => { const m = await import('/js/email.js'); return [m.em2Html(t, c), m.semMarca(t)]; }, [t, c]);
  let [h, t] = await f('um\n\n{foto}\n\ndois', false); expect(h).toContain('um<br><br>dois'); expect(h).not.toContain('<img'); expect(t).toBe('um\n\ndois');
  [h, t] = await f('um {foto} dois\n{foto}\ntres', true); expect(h.match(/<img/g)).toHaveLength(1); expect(h.indexOf('um')).toBeLessThan(h.indexOf('<img')); expect(h + t).not.toContain('{foto}'); expect(t).toBe('um\n\ndois\n\ntres');
  [h] = await f('um dois', true); expect(h.indexOf('<img')).toBeLessThan(h.indexOf('um dois')); [h, t] = await f('{foto}\num', true); expect(h).toMatch(/max-width:600px"><img/); expect(t).toBe('um');
});
test('tela acesa: solta mesmo quando o envio para por erro', async ({ page }) => {
  const r = await abrir(page, { resposta: () => ({ motivo: 'senha', mensagem: 'O Gmail recusou a senha.' }) }); await pronto(page).click(); await expect.poll(() => marcados(page)).toEqual(['a', 'b']); page.on('dialog', d => d.accept());
  await page.locator('#em2-enviar').click(); await expect(page.locator('#em2-andamento')).toContainText('Parei aqui: O Gmail recusou'); expect(r.saiu).toEqual([]); expect(await page.evaluate(() => window.__luz)).toEqual(['pede screen', 'solta']); expect(await marcados(page)).toEqual(['a', 'b']);
});
for (const [n, w, h] of [['SE', 375, 667], ['15', 393, 852], ['16 Pro Max', 440, 956], ['deitado', 852, 393]]) test('iPhone ' + n + ': cabe e da para tocar', async ({ page }) => {
  await page.setViewportSize({ width: w, height: h }); await abrir(page, { clientes: Array.from({ length: 30 }, (_, i) => L('n' + i, { nome: 'Nome Bem Comprido Da Silva ' + i, email: 'endereco.muito.comprido.mesmo.' + i + '@exemplo-de-dominio.test' })), modelos: [{ ...LISTA, corpo: Array.from({ length: 30 }, (_, i) => 'n' + i).join(',') }] });
  const foto = async x => process.env.FOTOS && page.screenshot({ path: `${process.env.FOTOS}/${x}-${n.replace(/ /g, '')}.png` });
  const b = await pronto(page).boundingBox(); expect(b.height).toBeGreaterThanOrEqual(w < 900 ? 40 : 24); await foto('1-aviso');
  await pronto(page).click(); await expect(page.locator('#toast')).toContainText('30 pessoas marcadas'); await expect(page.locator('#em2-sel-cnt')).toHaveText('30 selecionados');
  expect(await page.evaluate(() => { const v = document.querySelector('#view-email'); return [v.scrollWidth - v.clientWidth, document.documentElement.scrollWidth - innerWidth]; })).toEqual([0, 0]);
  await expect(page.locator('#em2-conferir')).toBeInViewport(); await page.waitForTimeout(300); await foto('2-conferir'); await page.locator('#em2-enviar').scrollIntoViewIfNeeded(); await expect(page.locator('#em2-enviar')).toBeInViewport({ ratio: 1 }); expect((await page.locator('#em2-enviar').boundingBox()).height).toBeGreaterThanOrEqual(40); await foto('3-enviar');
});
test('tela cheia: topo abaixo do relogio, menu inteiro e barra de baixo na largura toda', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'so o Chromium deixa simular as margens do iPhone');
  await page.setViewportSize({ width: 393, height: 852 }); const c = await page.context().newCDPSession(page); await c.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, topMax: 59, bottom: 34, bottomMax: 34 } }); await abrir(page);
  const cx = s => page.locator(s).evaluate(e => { const r = e.getBoundingClientRect(); return { t: r.top, b: r.bottom, w: r.width }; });
  for (const s of ['.menu-toggle', '#mercado-chave', '.topbar .btn-add']) expect((await cx(s)).t).toBeGreaterThanOrEqual(59);
  const bar = await cx('.topbar'); expect((await cx('.bnav-inner')).w).toBe(393); expect((await cx('#bnav-email')).b).toBeLessThanOrEqual(852 - 34); await expect(page.locator('#toast')).toBeHidden();
  await page.locator('.menu-toggle').click(); await page.waitForTimeout(400); expect((await cx('#nav-clientes')).t).toBeGreaterThanOrEqual(bar.b);
});
test('assunto com {foto}: a marca nao sai escrita', async ({ page }) => {
  const r = await abrir(page); await page.fill('#em2-corpo', 'corpo'); await page.fill('#em2-assunto', 'Oi {foto} {nome}{foto}'); await expect(page.locator('#em2-prev-subj')).toHaveText('Oi Maria');
  await page.evaluate(() => { em2Contacts.crm.find(c => c.leadId === 'a').checked = true; }); page.on('dialog', d => d.accept()); await page.locator('#em2-enviar').click(); await expect.poll(() => r.saiu.length).toBe(1); expect(r.saiu[0].assunto).toBe('Oi Ana');
});
test('abrir um modelo e recarregar devolve o texto dele; se ele mexeu no modelo, fica o que ele escreveu', async ({ page }) => {
  await abrir(page); const guardado = () => page.evaluate(() => localStorage.getItem('crm_em2_template')); await page.fill('#em2-corpo', 'TEXTO DELE'); await pronto(page).click(); await expect(page.locator('#em2-corpo')).toHaveValue(/Estava lembrando/); expect(await guardado()).toBe('TEXTO DELE');
  await page.selectOption('#em2-modelo', 'pronto|Boas Festas'); await expect(page.locator('#em2-corpo')).toHaveValue(/boas festas/); expect(await guardado()).toBe('TEXTO DELE');
  await page.reload(); await expect.poll(() => page.evaluate(() => DB.length)).toBe(4); await page.evaluate(() => goTo('email')); await expect(page.locator('#em2-corpo')).toHaveValue('TEXTO DELE');
  await pronto(page).click(); await expect(page.locator('#em2-corpo')).toHaveValue(/Estava lembrando/); await page.fill('#em2-corpo', 'modelo mexido'); expect(await guardado()).toBe('modelo mexido');
  page.once('dialog', d => d.accept()); await page.selectOption('#em2-modelo', ''); await expect(page.locator('#em2-corpo')).toHaveValue('TEXTO DELE'); expect(await guardado()).toBe('TEXTO DELE');
});
test('envio pronto ja aberto e mexido: "nao" nao marca ninguem, "sim" traz o original com a foto', async ({ page }) => {
  await abrir(page); await pronto(page).click(); await expect.poll(() => marcados(page)).toEqual(['a', 'b']); await page.fill('#em2-corpo', 'mexido'); await page.getByRole('button', { name: 'Tirar a foto' }).click(); await page.evaluate(() => em2SelAll(false));
  page.once('dialog', d => d.dismiss()); await pronto(page).click(); await page.waitForTimeout(200); await expect(page.locator('#em2-corpo')).toHaveValue('mexido'); expect(await marcados(page)).toEqual([]);
  page.once('dialog', d => d.accept()); await pronto(page).click(); await expect.poll(() => marcados(page)).toEqual(['a', 'b']); await expect(page.locator('#em2-corpo')).toHaveValue(/Estava lembrando/); await expect(page.locator('#em2-prev-body img')).toHaveCount(1); await expect(page.locator('#em2-modelo')).toHaveValue('pronto|Ano Novo 2027');
});
test('tela acesa: dois pedidos pendentes, solta os dois; sem suporte ou com recusa nao quebra', async ({ page }) => {
  await abrir(page); const r = await page.evaluate(async () => {
    const m = await import('/js/envio.js'), espera = () => new Promise(r => setTimeout(r, 30)), por = v => Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: v }); let abertas = 0, soltar = []; const t = { release: async () => { abertas--; } };
    por({ request: () => new Promise(ok => soltar.push(() => { abertas++; ok(t); })) }); let fim = m.telaAcesa(); document.dispatchEvent(new Event('visibilitychange')); soltar.forEach(f => f()); await espera(); const nomeio = abertas; fim(); await espera(); const depois = abertas;
    soltar = []; fim = m.telaAcesa(); fim(); soltar.forEach(f => f()); await espera(); const tarde = abertas; por(undefined); m.telaAcesa()(); por({ request: async () => { throw new Error('nao'); } }); m.telaAcesa()(); await espera(); return [nomeio, depois, tarde];
  }); expect(r).toEqual([2, 0, 0]);
});
test('assunto so com {foto} avisa e nao tenta enviar; modelo apagado em outro aparelho nao troca a mensagem sozinho', async ({ page }) => {
  const r = await abrir(page, { modelos: [{ nome: 'massa|M', assunto: 'AM', corpo: 'CM', foto: null }] }); await page.fill('#em2-corpo', 'ANTIGO'); await page.fill('#em2-assunto', ' {foto} '); await page.evaluate(() => em2SelAll(true)); await page.locator('#em2-enviar').click(); await expect(page.locator('#toast')).toContainText('Preencha o assunto'); expect(r.saiu).toEqual([]);
  await page.selectOption('#em2-modelo', 'massa|M'); await expect(page.locator('#em2-corpo')).toHaveValue('CM'); await page.fill('#em2-assunto', 'outro'); r.modelos = [];
  for (let i = 0; i < 2; i++) { await page.evaluate(() => { goTo('dashboard'); goTo('email'); }); await page.waitForTimeout(250); await expect(page.locator('#em2-corpo')).toHaveValue('CM'); await expect(page.locator('#em2-assunto')).toHaveValue('outro'); }
});
