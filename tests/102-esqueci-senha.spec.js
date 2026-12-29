// "Esqueci minha senha": pedir o link, chegar por ele, criar a senha nova e entrar direto. Nada sai para o Supabase real.
// SDK=arquivo usa outro SDK (o que o CDN entrega). SAIDA=pasta guarda as capturas.
const { test, expect } = require('@playwright/test'); const fs = require('fs'); const { preparar, USER, SB_HOST } = require('./helpers');
const AP = { iphone_se: [375, 667], iphone: [393, 852], iphone_deitado: [852, 393], ipad_mini: [744, 1133], ipad: [820, 1180], ipad_deitado: [1180, 820], android_p: [360, 800], mac: [1440, 900] };
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const EXP = Math.floor(Date.now() / 1000) + 3600;
const TOKEN = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: USER.id, exp: EXP, role: 'authenticated' })}.${b64('x')}`;
const LINK = `/index.html#access_token=${TOKEN}&expires_at=${EXP}&expires_in=3600&refresh_token=ref-link&token_type=bearer&type=recovery&sb=`;
const VENCIDO = '/index.html#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&sb=';
const erro = (status, code, msg) => ({ status, contentType: 'application/json', headers: { 'x-supabase-api-version': '2024-01-01', 'access-control-allow-origin': '*', 'access-control-expose-headers': 'x-supabase-api-version' }, json: { code, message: msg } });
async function abrir(page, url, { logado = false, recover, get, put, logout } = {}) {
  const rede = await preparar(page, { logado, tabelas: { clientes: [], visitas: [] } }); const auth = [];
  if (process.env.SDK) await page.route('**/npm/@supabase/**', r => r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(process.env.SDK, 'utf8') }));
  await page.route(`https://${SB_HOST}/auth/v1/**`, r => {
    const q = r.request(), u = new URL(q.url()), m = q.method(); if (m === 'OPTIONS') return r.fallback();
    const p = u.pathname.replace('/auth/v1', ''); let corpo = null; try { corpo = q.postDataJSON(); } catch (e) { /* sem corpo */ } auth.push({ m, p, corpo, para: u.searchParams.get('redirect_to'), escopo: u.searchParams.get('scope') });
    if (p === '/recover') return r.fulfill(recover || { status: 200, contentType: 'application/json', json: {} });
    if (p === '/user' && m === 'GET' && get) { const v = typeof get === 'function' ? get() : get; if (v === 'cair') return r.abort(); if (v === 'demorar') return setTimeout(() => r.fallback(), 1500); if (v) return r.fulfill(v); }
    if (p === '/logout' && logout === 'pendurar') return;
    if (p === '/user' && m === 'PUT') { const v = typeof put === 'function' ? put() : put; return v === 'cair' ? r.abort() : r.fulfill(v || { status: 200, contentType: 'application/json', json: USER }); }
    return r.fallback();
  });
  await page.goto(url); return { rede, auth, puts: () => auth.filter(a => a.m === 'PUT') };
}
const login = p => p.locator('#login-screen'), nova = p => p.locator('#lg-nova'), pedir = p => p.locator('#lg-pedir');
async function salvar(page, a, b = a) { await page.fill('#ns-senha', a); await page.fill('#ns-repete', b); await page.click('#ns-btn'); }

test('pedir o link: leva o e-mail ja digitado, manda para o endereco do CRM e nao diz se a conta existe', async ({ page }) => {
  const { auth } = await abrir(page, '/index.html'); await page.fill('#login-user', 'teste@exemplo.test'); await page.click('#lg-esqueci');
  await expect(pedir(page)).toBeVisible(); await expect(page.locator('#lg-entrar')).toBeHidden(); await expect(page.locator('#es-email')).toHaveValue('teste@exemplo.test');
  await page.click('#es-btn'); await expect(page.locator('#es-msg')).toContainText('Se este e-mail tem conta no CRM');
  const pedidos = auth.filter(a => a.p === '/recover'); expect(pedidos).toHaveLength(1); expect(pedidos[0].corpo.email).toBe('teste@exemplo.test'); expect(pedidos[0].para).toBe(new URL('./', page.url()).href);
  await page.click('#es-voltar'); await expect(page.locator('#lg-entrar')).toBeVisible();
});
test('pedir sem e-mail valido nao chama a rede', async ({ page }) => {
  const { auth } = await abrir(page, '/index.html'); await page.click('#lg-esqueci'); await page.click('#es-btn'); await expect(page.locator('#es-msg')).toContainText('Digite'); await page.fill('#es-email', 'semarroba'); await page.click('#es-btn'); await expect(page.locator('#es-msg')).toContainText('Digite'); expect(auth).toEqual([]);
});
for (const [nome, resp, texto] of [['espera curta', erro(429, 'over_email_send_rate_limit', 'For security purposes, you can only request this after 42 seconds.'), 'Espere 42 segundos'], ['limite por hora', erro(429, 'over_email_send_rate_limit', 'email rate limit exceeded'), 'daqui a uma hora'], ['e-mail fora da equipe', erro(400, 'email_address_not_authorized', 'Email address not authorized'), 'Fale com o João Lucas'], ['servidor fora', erro(500, 'unexpected_failure', 'Error sending recovery email'), 'Não consegui']])
  test('pedir o link, erro: ' + nome, async ({ page }) => { await abrir(page, '/index.html', { recover: resp }); await page.click('#lg-esqueci'); await page.fill('#es-email', 'a@b.test'); await page.click('#es-btn'); await expect(page.locator('#es-msg')).toContainText(texto); await expect(page.locator('#es-btn')).toBeEnabled(); });

test('link bom: pede a senha nova, nao abre o CRM antes, salva e entra direto', async ({ page }) => {
  const { rede, puts } = await abrir(page, LINK); await expect(nova(page)).toBeVisible(); await expect(page.locator('#ns-email')).toHaveValue(USER.email); await expect(login(page)).not.toHaveClass(/hidden/);
  expect(rede.leituras.filter(l => l.tabela === 'clientes')).toEqual([]); expect(page.url()).not.toContain('access_token');
  await salvar(page, '123'); await expect(page.locator('#ns-msg')).toContainText('6 caracteres'); await salvar(page, 'nova-senha-1', 'nova-senha-2'); await expect(page.locator('#ns-msg')).toContainText('não são iguais'); expect(puts()).toEqual([]);
  await salvar(page, 'nova-senha-1'); await expect(login(page)).toHaveClass(/hidden/); await expect.poll(() => rede.leituras.map(l => l.tabela)).toEqual(expect.arrayContaining(['clientes', 'visitas']));
  expect(puts()).toHaveLength(1); expect(puts()[0].corpo.password).toBe('nova-senha-1'); await expect(page.locator('#user-badge')).toBeVisible(); await expect(page.locator('#ns-senha')).toHaveValue('');
  await page.reload(); await expect(login(page)).toHaveClass(/hidden/);
});
test('recarregar antes de salvar continua pedindo a senha nova', async ({ page }) => { await abrir(page, LINK); await expect(nova(page)).toBeVisible(); await page.reload(); await expect(nova(page)).toBeVisible(); await expect(login(page)).not.toHaveClass(/hidden/); });
test('desistir sai so deste aparelho e volta ao login', async ({ page }) => { const { auth, puts } = await abrir(page, LINK); await expect(nova(page)).toBeVisible(); await page.click('#ns-voltar'); await expect(page.locator('#lg-entrar')).toBeVisible(); expect(auth.find(a => a.p === '/logout').escopo).toBe('local'); await page.reload(); await expect(page.locator('#lg-entrar')).toBeVisible(); await expect(login(page)).not.toHaveClass(/hidden/); expect(puts()).toEqual([]); });
test('link vencido: avisa e deixa pedir outro', async ({ page }) => { await abrir(page, VENCIDO); await expect(pedir(page)).toBeVisible(); await expect(page.locator('#es-msg')).toContainText('venceu ou já foi usado'); expect(page.url()).not.toContain('error'); await page.click('#es-voltar'); await expect(page.locator('#lg-entrar')).toBeVisible(); });
test('link vencido com o CRM ja aberto: Voltar entra no CRM', async ({ page }) => { await abrir(page, VENCIDO, { logado: true }); await expect(pedir(page)).toBeVisible(); await page.click('#es-voltar'); await expect(login(page)).toHaveClass(/hidden/); });
test('link recusado com outra conta aberta: nunca oferece trocar a senha da outra', async ({ page }) => { const { puts } = await abrir(page, LINK, { logado: true, get: erro(403, 'bad_jwt', 'invalid JWT') }); await expect(pedir(page)).toBeVisible(); await expect(nova(page)).toBeHidden(); expect(puts()).toEqual([]); });
test('senha igual a atual entra; fraca avisa; internet caida deixa repetir', async ({ page }) => {
  const fila = [erro(422, 'weak_password', 'Password is too weak'), 'cair', erro(422, 'same_password', 'New password should be different')];
  await abrir(page, LINK, { put: () => fila.shift() }); await salvar(page, 'abcdef'); await expect(page.locator('#ns-msg')).toContainText('fraca');
  await salvar(page, 'abcdef1'); await expect(page.locator('#ns-msg')).toContainText('conexão', { timeout: 25000 }); await expect(page.locator('#ns-btn')).toBeEnabled(); await salvar(page, 'abcdef1'); await expect(login(page)).toHaveClass(/hidden/);
});
test('sessao do link encerrada antes de salvar: pede outro link', async ({ page }) => { await abrir(page, LINK, { put: erro(403, 'session_not_found', 'Session not found') }); await salvar(page, 'abcdef1'); await expect(pedir(page)).toBeVisible(); await expect(page.locator('#es-msg')).toContainText('Peça outro'); });
test('Voltar do navegador nao mostra o link nem reabre a troca de senha', async ({ page }) => { await page.goto('about:blank'); await abrir(page, LINK); await salvar(page, 'abcdef1'); await expect(login(page)).toHaveClass(/hidden/); await page.goBack(); expect(page.url()).toBe('about:blank'); await page.goForward(); await expect(login(page)).toHaveClass(/hidden/); expect(page.url()).not.toContain('access_token'); });
test('internet cai ao abrir o link: tenta de novo com o mesmo link', async ({ page }) => { let vez = 0; await abrir(page, LINK, { get: () => (vez++ ? null : 'cair') }); await expect(page.locator('#al-msg')).toContainText('internet'); await page.click('#al-btn'); await expect(nova(page)).toBeVisible(); await salvar(page, 'abcdef1'); await expect(login(page)).toHaveClass(/hidden/); });
test('internet lenta ao abrir o link: avisa em vez de mostrar o login', async ({ page }) => { await abrir(page, LINK, { get: () => 'demorar' }); await expect(page.locator('#al-msg')).toContainText('Abrindo o link'); await expect(page.locator('#lg-entrar')).toBeHidden(); await expect(nova(page)).toBeVisible(); });
test('sessao do link encerrada: Voltar vai ao login, nao abre o CRM', async ({ page }) => { await abrir(page, LINK, { put: erro(401, 'insufficient_aal', 'x') }); await salvar(page, 'abcdef1'); await expect(pedir(page)).toBeVisible(); await page.click('#es-voltar'); await expect(page.locator('#lg-entrar')).toBeVisible(); await expect(login(page)).not.toHaveClass(/hidden/); });
test('cancelar com a rede parada volta ao login', async ({ page }) => { await abrir(page, LINK, { logout: 'pendurar' }); await expect(nova(page)).toBeVisible(); await page.click('#ns-voltar'); await expect(page.locator('#lg-entrar')).toBeVisible({ timeout: 4000 }); await page.reload(); await expect(page.locator('#lg-entrar')).toBeVisible(); await page.waitForTimeout(300); await expect(login(page)).not.toHaveClass(/hidden/); });
test('mostrar senha', async ({ page }) => { await abrir(page, LINK); await page.fill('#ns-senha', 'abc'); await page.click('#ns-ver'); await expect(page.locator('#ns-senha')).toHaveAttribute('type', 'text'); await page.click('#ns-ver'); await expect(page.locator('#ns-senha')).toHaveAttribute('type', 'password'); });

for (const [ap, [w, h]] of Object.entries(AP)) test('cabe na tela: ' + ap, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: ap !== 'mac', baseURL: `http://127.0.0.1:${process.env.CRM_PORTA || 4173}` }); const page = await ctx.newPage(); await abrir(page, LINK); await expect(nova(page)).toBeVisible();
  for (const [tela, botao] of [['lg-nova', '#ns-btn'], ['lg-pedir', '#es-btn'], ['lg-entrar', '#lg-esqueci']]) for (const tema of ['dark', 'light']) {
    await page.evaluate(([t, c]) => { mostrarPainelLogin(t); document.body.classList.remove('dark', 'light'); document.body.classList.add(c); }, [tela, tema]);
    const ruim = await page.evaluate(([t, toque]) => { const r = []; if (document.documentElement.scrollWidth > innerWidth) r.push('larga'); for (const e of document.querySelectorAll(`#${t} button,#${t} input`)) { const b = e.getBoundingClientRect(); if (!b.width || e.classList.contains('lg-so-leitor')) continue; if (b.left < 0 || b.right > innerWidth) r.push('sai ' + e.id); if (toque && b.height < 40) r.push('pequeno ' + e.id + ' ' + b.height); if (toque && e.tagName === 'INPUT' && parseFloat(getComputedStyle(e).fontSize) < 16) r.push('letra ' + e.id); } return r; }, [tela, ap !== 'mac']); expect(ruim, tela + ' ' + tema).toEqual([]);
    await page.locator(botao).scrollIntoViewIfNeeded(); await expect(page.locator(botao)).toBeInViewport({ ratio: 1 }); if (process.env.SAIDA) await page.screenshot({ path: `${process.env.SAIDA}/${ap}-${tela}-${tema}.png` });
  }
  await ctx.close();
});
