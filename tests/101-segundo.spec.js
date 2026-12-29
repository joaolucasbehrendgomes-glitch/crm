// Segundo e-mail automatico na tela: nasce desligado, exige prazo, liga so com confirmacao. Tudo falso, nada sai.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers'); const EU = '00000000-0000-4000-8000-000000000001';
const L = { id: 'a', user_id: EU, nome: 'Ana', email: 'a@exemplo.test', status: 'Novo Lead', created_at: '2026-01-01T00:00:00Z' }, CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function abrir(page, cfg = null, ver = { motivo: 'fim', pessoas: [] }) {
  const r = await preparar(page, { tabelas: { clientes: [L], follow_ups: [], email_segundo: [cfg || { ligado: false, dias: null, desde: null, assunto: null, corpo: null, relogio: true }] } }); r.funcoes = [];
  await page.route('**/functions/v1/**', x => { if (x.request().method() === 'OPTIONS') return x.fulfill({ status: 200, headers: CORS }); r.funcoes.push([x.request().url().split('/').pop(), x.request().postDataJSON()]); return x.fulfill({ status: 200, headers: CORS, json: ver }); });
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await page.evaluate(() => goTo('email')); await expect(page.locator('#seg-estado')).toBeVisible(); r.gravou = () => r.escritas.filter(e => e.tabela === 'email_segundo').map(e => [].concat(e.corpo)[0]); return r;
}
const CHEIA = { relogio: true, ligado: false, dias: 7, desde: '2026-12-20T03:00:00Z', assunto: 'Oi, {nome}', corpo: 'Tudo bem, {nome}?' };
test('nasce desligado, sem prazo; abrir a tela nao grava nem chama nada', async ({ page }) => { const r = await abrir(page); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO'); await expect(page.locator('#seg-dias')).toHaveValue(''); await expect(page.locator('#seg-corpo')).toHaveValue(/Quando tu procuraste a gente/); expect(r.gravou()).toEqual([]); expect(r.funcoes).toEqual([]); });
test('ligar sem prazo nao liga; cancelar a data ou a confirmacao tambem nao', async ({ page }) => {
  const r = await abrir(page); await page.click('#seg-liga'); await expect(page.locator('#toast')).toContainText('Escolha o prazo'); await page.fill('#seg-dias', '7');
  page.once('dialog', d => d.dismiss()); await page.click('#seg-liga'); page.removeAllListeners('dialog'); let n = 0; page.on('dialog', d => ++n === 1 ? d.accept('31/02/2027') : d.dismiss()); await page.click('#seg-liga'); await expect(page.locator('#toast')).toContainText('Não entendi a data');
  page.removeAllListeners('dialog'); page.on('dialog', d => d.type() === 'prompt' ? d.accept('29/12/2026') : d.dismiss()); await page.click('#seg-liga'); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO'); expect(r.gravou()).toEqual([]);
});
test('ligar com tudo certo grava prazo, dia e texto; desligar e um clique', async ({ page }) => {
  const r = await abrir(page); await page.fill('#seg-dias', '7'); const falas = []; page.on('dialog', d => { falas.push(d.message()); return d.type() === 'prompt' ? d.accept('29/12/2026') : d.accept(); }); await page.click('#seg-liga'); await expect(page.locator('#seg-estado')).toHaveText('LIGADO');
  expect(falas[1]).toContain('não respondeu em 7 dias'); const g = r.gravou()[0]; expect(g).toMatchObject({ ligado: true, dias: 7 }); expect(new Date(g.desde).toLocaleDateString('pt-BR')).toBe('29/12/2026'); expect(g.user_id).toBeUndefined();
  falas.length = 0; await page.click('#seg-liga'); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO'); expect(r.gravou()[1]).toMatchObject({ ligado: false }); expect(falas).toEqual([]); expect(r.funcoes).toEqual([]);
});
test('guardar nao liga; marca que nao existe aqui e prazo ruim sao recusados', async ({ page }) => {
  const r = await abrir(page); await page.fill('#seg-dias', '1'); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.locator('#toast')).toContainText('de 2 a 60'); await page.fill('#seg-dias', '10'); await page.fill('#seg-corpo', 'Oi {foto}'); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.locator('#toast')).toContainText('só funcionam as marcas {nome}, {como vai} e {o senhor}'); expect(r.gravou()).toEqual([]);
  await page.fill('#seg-corpo', 'Oi {nome}'); await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.locator('#toast')).toContainText('Continua desligado'); expect(r.gravou()[0]).toMatchObject({ dias: 10, corpo: 'Oi {nome}' }); expect('ligado' in r.gravou()[0]).toBe(false);
});
test('ver quem receberia: so olha, mostra cada motivo, nome nao vira codigo', async ({ page }) => {
  const r = await abrir(page, CHEIA, { motivo: 'fim', pessoas: [{ nome: 'Ana <img src=x onerror=window.x=1>', para: 'a@x.test', como: 'nao' }, { nome: 'Beto', para: 'b@x.test', como: 'respondeu' }, { nome: 'Caio', para: 'c@x.test', como: 'sem_certeza' }] });
  await page.getByRole('button', { name: 'Ver quem receberia' }).click(); await expect(page.locator('#seg-lista')).toContainText('Das 3 primeiras da fila, 1 receberia. Nada foi enviado.'); await expect(page.locator('#seg-lista')).toContainText('já respondeu'); await expect(page.locator('#seg-lista')).toContainText('sem certeza: fica fora'); expect(r.funcoes).toEqual([['segundo-email', { modo: 'ver' }]]); expect(r.gravou()).toEqual([]); expect(await page.evaluate(() => window.x)).toBeUndefined();
});
test('Gmail fora: avisa que ninguem recebe', async ({ page }) => { await abrir(page, CHEIA, { motivo: 'gmail' }); await page.getByRole('button', { name: 'Ver quem receberia' }).click(); await expect(page.locator('#seg-lista')).toContainText('Sem ler, ninguém recebe'); });
test('voltar para a aba nao apaga o que ele escreveu; a previa mostra como sai', async ({ page }) => { await abrir(page, CHEIA); await page.fill('#seg-corpo', 'Texto novo, {nome}\nWhatsApp: (48) 9 9134-6113'); await page.evaluate(() => { goTo('dashboard'); goTo('email'); }); await page.waitForTimeout(300); await expect(page.locator('#seg-corpo')).toHaveValue(/Texto novo/); expect(await page.locator('#seg-prev').innerHTML()).toContain('Texto novo, Maria<br>WhatsApp: <a href="https://wa.me/5548991346113">'); await expect(page.locator('#seg-prev')).toContainText('é só responder SAIR'); });
test('banco sem a tabela: avisa e o resto da tela funciona', async ({ page }) => { await preparar(page, { tabelas: { clientes: [L], follow_ups: [] } }); await page.route('**/rest/v1/email_segundo**', r => r.fulfill({ status: 404, headers: CORS, json: { code: 'PGRST205', message: 'x' } })); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await page.evaluate(() => goTo('email')); await expect(page.locator('#em2-segundo')).toContainText('Não consegui ler esta parte'); await expect(page.locator('#em2-enviar')).toBeEnabled(); });
test('sem o relogio instalado: guarda, mas nao liga nem promete', async ({ page }) => { const r = await abrir(page, { ...CHEIA, relogio: false }); page.on('dialog', d => d.accept()); await page.click('#seg-liga'); await expect(page.locator('#toast')).toContainText('ainda não foi instalado'); expect(r.gravou()).toEqual([]); await expect(page.locator('#em2-segundo')).not.toContainText('Sai sozinho'); });
test('Desligar vale mesmo com um Guardar preso; se falhar, avisa que continua ligado', async ({ page }) => {
  await abrir(page, { ...CHEIA, ligado: true }); const foi = []; let falha = false; await page.route('**/rest/v1/email_segundo**', async x => { const m = x.request().method(); if (m === 'OPTIONS') return x.fulfill({ status: 200, headers: CORS }); if (m === 'GET') return x.fallback(); const c = [].concat(x.request().postDataJSON())[0]; if (!('ligado' in c)) { foi.push('guardar'); await new Promise(r => setTimeout(r, 2500)); } else foi.push(c.ligado); return falha ? x.fulfill({ status: 500, headers: CORS, json: { message: 'x' } }) : x.fulfill({ status: 201, headers: CORS, body: '' }).catch(() => {}); });
  falha = true; await page.click('#seg-liga'); await expect(page.locator('#toast')).toContainText('continua LIGADO'); await expect(page.locator('#seg-estado')).toHaveText('LIGADO'); falha = false; foi.length = 0;
  await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect.poll(() => foi).toEqual(['guardar']); await page.click('#seg-liga'); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO', { timeout: 2000 }); expect(foi).toEqual(['guardar', false]); await page.waitForTimeout(2700); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO');
});
test('ao ligar, o dia proposto e sempre hoje, mesmo depois de ver a lista', async ({ page }) => { const r = await abrir(page, { ...CHEIA, desde: '2026-10-01T03:00:00Z' }); await page.getByRole('button', { name: 'Ver quem receberia' }).click(); await expect(page.locator('#seg-lista')).not.toBeEmpty(); expect(r.gravou()).toEqual([]); let d = ''; page.on('dialog', x => { d = x.defaultValue(); return x.dismiss(); }); await page.click('#seg-liga'); expect(d).toBe(new Date().toLocaleDateString('pt-BR')); });
test('quem so recebeu e-mail em massa tambem pode ser marcado: pediu para sair', async ({ page }) => { await preparar(page, { tabelas: { clientes: [L, { ...L, id: 'b', nome: 'Beto', email: 'b@exemplo.test' }], follow_ups: [], email_segundo: [CHEIA], emails_enviados: [{ id: 1, user_id: EU, chave: 'massa|1|a@exemplo.test', para: 'A@exemplo.test', status: 'enviado', atualizado_em: '2026-12-20T12:00:00Z' }] } }); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(2); await page.evaluate(() => goTo('email')); await expect(page.locator('#reat-quem option')).toHaveCount(2); await expect(page.locator('#reat-quem')).toContainText('Ana'); await page.selectOption('#reat-quem', { index: 1 }); await page.getByRole('button', { name: 'Pediu para sair' }).click(); await expect(page.locator('#reat-quem option')).toHaveCount(1); });
test('link entre aspas ou sinais nao quebra', async ({ page }) => { await abrir(page); const h = await page.evaluate(async () => (await import('./js/texto.js')).em2Html('veja "https://x.com" e <https://y.com/a?b=1&c=2>, ou www.z.com.', null)); expect(h).toContain('href="https://x.com"'); expect(await page.evaluate(async () => (await import('./js/texto.js')).em2Html('www... pois https://... e www.', null))).not.toContain('<a'); expect(h).toContain('href="https://y.com/a?b=1&amp;c=2"'); expect(h).toContain('href="https://www.z.com"'); expect(h).not.toMatch(/href="[^"]*&(quot|gt)/); });
test('Ligar usa update; banco que nao devolve a linha = continua DESLIGADO', async ({ page }) => {
  const r = await abrir(page, CHEIA); page.on('dialog', d => d.accept(d.defaultValue())); let vazio = true; await page.route('**/rest/v1/email_segundo**', x => vazio && x.request().method() === 'PATCH' ? x.fulfill({ status: 200, headers: CORS, json: [] }) : x.fallback());
  await page.click('#seg-liga'); await expect(page.locator('#toast')).toContainText('Não consegui gravar'); await expect(page.locator('#seg-estado')).toHaveText('DESLIGADO'); vazio = false;
  await page.click('#seg-liga'); await expect(page.locator('#seg-estado')).toHaveText('LIGADO'); expect(r.escritas.filter(e => e.tabela === 'email_segundo').map(e => e.metodo)).toEqual(['PATCH']);
});

const CORPO = (oi, para) => `Oi, ${oi}

Escrevi faz uns dias e fiquei lembrando de ti.

Quando tu procuraste a gente, a ideia era sobre um imóvel, né? Fiquei curioso para saber como ficou: se já compraste, se ainda procuras algo, se hoje pensas em vender algo. Como é que está tudo? Conseguiste resolver essa questão?

Então, fica à vontade para me responder, tanto por aqui quanto pelo WhatsApp. Tem o meu contato aí embaixo, com o link do WhatsApp, tudo bem?

E para qualquer coisa a mais que esteja ao meu alcance, se quiseres tirar alguma dúvida ou me sugerir algo, enfim, me dá um alô, pode contar comigo.

Feliz 2027 e um grande abraço para ${para} e toda a família.

João Lucas
Especialista em imóveis de alto padrão
WhatsApp: (48) 9 9134-6113
CRECI-SC 49088`;
test('texto do segundo e-mail, palavra por palavra, em cada tipo de nome; a tela aceita guardar', async ({ page }) => {
  const r = await abrir(page); await expect(page.locator('#seg-assunto')).toHaveValue('Feliz Ano Novo, espero que esteja tudo bem contigo e a família'); await expect(page.locator('#em2-segundo')).toContainText('Só ficam de fora quem já respondeu e quem pediu para sair. Quem clicou no e-mail também recebe.'); const corpo = await page.locator('#seg-corpo').inputValue();
  const saiu = await page.evaluate(async c => { const n = await import('./js/nomes.js'), t = await import('./js/texto.js'); return ['Márcio Teste', 'PATRÍCIA teste', 'Dra. Camila Teste', 'Darci Teste', 'Ana e Beto Teste', 'abc0256', ''].map(x => { const k = n.nomeCerto(x); return n.porTrato(t.porNome(c, k), k); }); }, corpo);
  const ELE = 'tudo bem? Como está o amigo? Como vai o senhor e a família?', ELA = 'tudo bem? Como está a amiga? Como vai a senhora e a família?', SEM = 'tudo bem? Como estás? E a família, todo mundo bem?';
  expect(saiu).toEqual([CORPO('Márcio, ' + ELE, 'o senhor'), CORPO('Patrícia, ' + ELA, 'a senhora'), CORPO('Camila, ' + ELA, 'a senhora'), CORPO('Darci, ' + SEM, 'ti'), CORPO('Ana, ' + SEM, 'ti'), CORPO(SEM, 'ti'), CORPO(SEM, 'ti')]);
  await expect(page.locator('#seg-prev')).toContainText('Como está a amiga?'); await expect(page.locator('#seg-prev')).not.toContainText(/[{}]/); expect(await page.locator('#seg-prev').innerHTML()).toContain('WhatsApp: <a href="https://wa.me/5548991346113">(48) 9 9134-6113</a>');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click(); await expect(page.locator('#toast')).toContainText('Continua desligado'); expect(r.gravou()[0].corpo).toBe(corpo);
});
