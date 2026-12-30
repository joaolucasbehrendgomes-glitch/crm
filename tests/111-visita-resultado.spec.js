// Resultado da visita na agenda. Dados inventados, rede falsa.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers'); const fs = require('fs');
const EU = '00000000-0000-4000-8000-000000000001', XSS = '<img src=x onerror="window.furou=1">', H = 3600000;
const vis = (id, horas, x = {}) => ({ id, user_id: EU, cliente_id: 'c1', cliente_nome: 'Bruna', imovel: 'Casa ' + id, data: new Date(Date.now() + horas * H).toISOString(), endereco: '', obs: '', resultado: null, resultado_obs: null, ...x });
async function abrir(page, visitas) {
  await page.addInitScript(() => localStorage.setItem('pwa_dismissed', '1'));
  const r = await preparar(page, { tabelas: { clientes: [{ id: 'c1', user_id: EU, nome: 'Bruna', status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-01-01T10:00:00Z' }], imoveis: [], visitas } });
  await page.goto('/index.html'); await expect(page.locator('#login-screen')).toHaveClass(/hidden/); await expect.poll(() => page.evaluate(() => VIS.length)).toBe(visitas.length); await page.evaluate(() => goTo('visitas')); return r;
}
const it = (page, id) => page.locator('#visitas-list .vit').filter({ hasText: 'Casa ' + id }), bt = (l, nome) => l.getByRole('button', { name: nome }), aviso = page => page.locator('#toast');
const muda = r => r.escritas.filter(e => e.tabela === 'visitas' && e.metodo === 'PATCH'), so = (page, fn) => page.route('**/rest/v1/visitas*', x => x.request().method() === 'PATCH' ? fn(x) : x.fallback());
test('so a visita que ja passou pede resultado; anotar grava so as duas colunas', async ({ page }) => {
  const r = await abrir(page, [vis('A', -2), vis('B', 2)]); await expect(bt(it(page, 'B'), 'Anotar resultado')).toHaveCount(0);
  await bt(it(page, 'A'), 'Anotar resultado').click(); await expect(it(page, 'A').getByLabel('Resultado da visita')).toBeFocused(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Gostou'); await it(page, 'A').getByLabel('Observação do resultado').fill('  quer voltar  '); await bt(it(page, 'A'), 'Guardar').click();
  await expect(aviso(page)).toContainText('Resultado guardado'); await expect(it(page, 'A')).toContainText('Gostou'); await expect(it(page, 'A')).toContainText('quer voltar'); await expect(bt(it(page, 'A'), 'Guardar')).toHaveCount(0);
  expect(muda(r).length).toBe(1); expect(muda(r)[0].corpo).toEqual({ resultado: 'Gostou', resultado_obs: 'quer voltar' }); expect(muda(r)[0].query).toContain('id=eq.A'); expect(muda(r)[0].query).toContain('data=lte.'); expect(r.escritas.length).toBe(1);
});
test('mudar vem preenchido; vazio limpa os dois; sem escolher avisa', async ({ page }) => {
  const r = await abrir(page, [vis('A', -2, { resultado: 'Ficou em dúvida', resultado_obs: XSS }), vis('B', -3)]); await expect(it(page, 'A')).toContainText(XSS); expect(await page.evaluate(() => window.furou)).toBeUndefined();
  await bt(it(page, 'A'), 'Mudar resultado').click(); await expect(it(page, 'A').getByLabel('Resultado da visita')).toHaveValue('Ficou em dúvida'); await expect(it(page, 'A').getByLabel('Observação do resultado')).toHaveValue(XSS);
  await it(page, 'A').getByLabel('Resultado da visita').selectOption(''); await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText('Resultado apagado'); await expect(bt(it(page, 'A'), 'Anotar resultado')).toBeVisible(); expect(muda(r)[0].corpo).toEqual({ resultado: null, resultado_obs: null });
  await bt(it(page, 'B'), 'Anotar resultado').click(); await it(page, 'B').getByLabel('Observação do resultado').fill('algo'); await bt(it(page, 'B'), 'Guardar').click(); await expect(aviso(page)).toContainText('Escolha o resultado'); await expect(it(page, 'B').getByLabel('Observação do resultado')).toHaveValue('algo'); expect(muda(r).length).toBe(1);
  await bt(it(page, 'B'), 'Cancelar').click(); await expect(bt(it(page, 'B'), 'Anotar resultado')).toBeFocused(); expect(muda(r).length).toBe(1);
});
test('so diz que guardou se guardou; o digitado fica', async ({ page }) => {
  await abrir(page, [vis('A', -2)]); let resp = { status: 200, json: [] }; await so(page, x => x.fulfill({ contentType: 'application/json', ...resp }));
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Não gostou'); await it(page, 'A').getByLabel('Observação do resultado').fill('achou longe');
  for (resp of [{ status: 200, json: [] }, { status: 400, json: { message: 'ruim' } }, { status: 503, json: {} }]) { await page.evaluate(() => { document.getElementById('toast').textContent = ''; }); await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText(resp.status === 503 ? 'internet não respondeu' : 'Não consegui', { timeout: 15000 }); await expect(it(page, 'A').getByLabel('Observação do resultado')).toHaveValue('achou longe'); await expect(it(page, 'A').getByLabel('Resultado da visita')).toHaveValue('Não gostou'); expect(await page.evaluate(() => VIS[0].resultado)).toBe(''); }
  resp = { status: 200, json: [{ id: 'A' }] }; await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText('Resultado guardado'); await expect(it(page, 'A')).toContainText('achou longe');
});
test('enquanto guarda, dois toques nao gravam duas vezes e o formulario trava', async ({ page }) => {
  await abrir(page, [vis('A', -2), vis('B', -3)]); let n = 0, solta; const espera = new Promise(r => { solta = r; }); await so(page, async x => { n++; await espera; await x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: 'A' }] }); });
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Gostou'); await page.evaluate(() => { guardarResultado(); guardarResultado(); }); await expect.poll(() => n).toBe(1);
  await expect(it(page, 'A').getByLabel('Resultado da visita')).toBeDisabled(); await expect(bt(it(page, 'A'), 'Cancelar')).toBeDisabled(); await page.evaluate(() => { cancelarResultado(); abrirResultado('B'); renderVisitas(); }); await expect(it(page, 'A').getByLabel('Resultado da visita')).toBeDisabled(); await expect(it(page, 'A').getByLabel('Resultado da visita')).toHaveValue('Gostou');
  solta(); await expect(aviso(page)).toContainText('Resultado guardado'); await expect(bt(it(page, 'B'), 'Anotar resultado')).toBeVisible(); expect(n).toBe(1);
});
test('lista refeita no meio nao perde o que foi digitado', async ({ page }) => {
  await abrir(page, [vis('A', -2), vis('B', 5)]); await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Não compareceu'); await it(page, 'A').getByLabel('Observação do resultado').fill('ligar de novo');
  await page.route('**/rest/v1/visitas*', x => x.request().method() === 'DELETE' ? x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: 'B' }] }) : x.fallback());
  await page.evaluate(() => deleteVis('B')); await page.fill('#confirm-input', 'EXCLUIR'); await page.click('#confirm-ok-btn'); await expect.poll(() => page.evaluate(() => VIS.length)).toBe(1); await page.evaluate(() => renderVisitas());
  await expect(it(page, 'A').getByLabel('Observação do resultado')).toHaveValue('ligar de novo'); await expect(it(page, 'A').getByLabel('Resultado da visita')).toHaveValue('Não compareceu');
});
test('abrir outra visita nao joga fora o que foi digitado', async ({ page }) => {
  await abrir(page, [vis('A', -2), vis('B', -3)]); await bt(it(page, 'A'), 'Anotar resultado').click(); await bt(it(page, 'B'), 'Anotar resultado').click(); await expect(it(page, 'B').getByLabel('Resultado da visita')).toBeFocused(); await expect(bt(it(page, 'A'), 'Anotar resultado')).toBeVisible();
  await it(page, 'B').getByLabel('Observação do resultado').fill('meio escrito'); await bt(it(page, 'A'), 'Anotar resultado').click(); await expect(aviso(page)).toContainText('Guarde ou cancele'); await expect(it(page, 'B').getByLabel('Observação do resultado')).toHaveValue('meio escrito'); await expect(it(page, 'A').getByLabel('Resultado da visita')).toHaveCount(0);
});
test('sem resposta e a pessoa cancela: a tela mostra o que o banco tem', async ({ page }) => {
  await abrir(page, [vis('A', -2)]); await so(page, x => x.fulfill({ status: 503, contentType: 'application/json', json: {} }));
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Gostou'); await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText('internet não respondeu');
  await page.route('**/rest/v1/visitas*', x => x.request().method() === 'GET' ? x.fulfill({ status: 200, contentType: 'application/json', json: [{ resultado: 'Gostou', resultado_obs: null }] }) : x.fallback());
  await bt(it(page, 'A'), 'Cancelar').click(); await expect(it(page, 'A').locator('.vr-linha b')).toHaveText('Gostou');
});
test('conferencia atrasada nao passa por cima do que foi guardado depois', async ({ page }) => {
  await abrir(page, [vis('A', -2)]); let ok = false, solta, voltou = false; const espera = new Promise(r => { solta = r; });
  await so(page, x => x.fulfill(ok ? { status: 200, contentType: 'application/json', json: [{ id: 'A' }] } : { status: 503, contentType: 'application/json', json: {} }));
  await page.route('**/rest/v1/visitas*', async x => { if (x.request().method() !== 'GET') return x.fallback(); await espera; await x.fulfill({ status: 200, contentType: 'application/json', json: [{ resultado: null, resultado_obs: null }] }); voltou = true; });
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Gostou'); await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText('internet não respondeu'); await bt(it(page, 'A'), 'Cancelar').click(); ok = true;
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Não gostou'); await bt(it(page, 'A'), 'Guardar').click(); await expect(aviso(page)).toContainText('Resultado guardado'); solta(); await expect.poll(() => voltou).toBe(true); await page.waitForTimeout(300);
  await expect(it(page, 'A').locator('.vr-linha b')).toHaveText('Não gostou');
});
test('resposta de uma visita ja excluida nao fecha o formulario de outra', async ({ page }) => {
  await abrir(page, [vis('A', -2), vis('B', -3)]); let solta, n = 0, voltou = false; const espera = new Promise(r => { solta = r; }); await so(page, async x => { n++; await espera; await x.fulfill({ status: 200, contentType: 'application/json', json: [{ id: 'A' }] }); voltou = true; });
  await bt(it(page, 'A'), 'Anotar resultado').click(); await it(page, 'A').getByLabel('Resultado da visita').selectOption('Gostou'); await bt(it(page, 'A'), 'Guardar').click(); await expect.poll(() => n).toBe(1); await page.evaluate(() => { VIS = VIS.filter(v => v.id !== 'A'); renderVisitas(); });
  await bt(it(page, 'B'), 'Anotar resultado').click(); await it(page, 'B').getByLabel('Observação do resultado').fill('fica aqui'); solta(); await expect.poll(() => voltou).toBe(true); await page.waitForTimeout(300); await expect(it(page, 'B').getByLabel('Observação do resultado')).toHaveValue('fica aqui');
});
test('visita que passa com o CRM aberto pede resultado ao entrar na tela', async ({ page }) => {
  await abrir(page, [vis('A', 1)]); await expect(bt(it(page, 'A'), 'Anotar resultado')).toHaveCount(0);
  await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 2 * 3600000; goTo('clientes'); goTo('visitas'); }); await expect(bt(it(page, 'A'), 'Anotar resultado')).toBeVisible();
});
test('planilha leva o resultado; visita nova nao manda esses campos', async ({ page }) => {
  const r = await abrir(page, [vis('A', -2, { resultado: 'Gostou', resultado_obs: '=1+1' }), vis('B', 2)]); const d = page.waitForEvent('download'); await page.evaluate(() => exportExcel('visitas')); const t = fs.readFileSync(await (await d).path(), 'utf8').split('\n');
  expect(t[0]).toContain('"Observação";"Resultado";"Observação do resultado"'); expect(t[1]).toContain('"Gostou";"\'=1+1"'); expect(t[2].endsWith('"";"";""')).toBe(true);
  await page.selectOption('#v-cliente', 'c1'); await page.fill('#v-data', '2026-12-01T10:00'); await page.fill('#v-imovel', 'Casa Z'); await page.evaluate(() => salvarVisita(true)); await expect.poll(() => r.escritas.length).toBe(1); expect(Object.keys([].concat(r.escritas[0].corpo)[0]).filter(k => k.startsWith('resultado'))).toEqual([]);
  await expect(bt(it(page, 'Z'), 'Anotar resultado')).toBeVisible();
});
test('no iPhone o formulario cabe na tela', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 700 }); await abrir(page, [vis('A', -2)]); await bt(it(page, 'A'), 'Anotar resultado').click();
  const c = await it(page, 'A').boundingBox(); for (const k of ['Resultado da visita', 'Observação do resultado']) { const b = await it(page, 'A').getByLabel(k).boundingBox(); expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width); expect(b.height).toBeGreaterThanOrEqual(36); expect(await it(page, 'A').getByLabel(k).evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(16); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
