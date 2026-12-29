// Texto de Ano Novo por nome (homem, mulher, serve aos dois, nao e nome) e lotes de um por dia. Envio e banco sao falsos.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const L = (id, nome, x = {}) => ({ id, user_id: '00000000-0000-4000-8000-000000000001', nome, email: id + '@exemplo.test', telefone: '', status: 'Novo Lead', origem: 'Google', mercado: 'Brasil', local: '', created_at: '2026-01-01T00:00:00Z', ...x });
const GENTE = [L('h', 'Márcio Teste'), L('m', 'PATRÍCIA teste'), L('d', 'Darci Teste'), L('x', 'Empresa Teste Ltda'), L('c', 'abc0256'), L('t', 'Dra. Camila Teste'), L('p', 'Ana e Beto Teste'), L('s', 'Carlos', { obs: 'marcado como Desligado no cadastro antigo' })];
const LOTE = (n, corpo) => ({ nome: 'lista|Ano Novo, ' + n, assunto: 'pronto|Ano Novo 2027', corpo, atualizado_em: '2026-12-29T00:00:00+00:00' });
async function abrir(page, { modelos = [LOTE('30 leads', 'h,m,d,x,c,t,p,s')], enviados = [], clientes = GENTE } = {}) {
  const t = { clientes, follow_ups: [], email_modelos: modelos, emails_enviados: enviados }, rede = await preparar(page, { tabelas: t }); rede.saiu = []; await page.addInitScript(() => { window.__pausaEnvio = 5; });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
  await page.route('**/functions/v1/enviar-email', r => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors }); const c = r.request().postDataJSON(); rede.saiu.push(c); enviados.push({ id: enviados.length + 1, para: c.para, assunto: c.assunto, criado_em: '2026-12-30T10:00:00+00:00' }); return r.fulfill({ status: 200, headers: cors, contentType: 'application/json', json: { ok: true, motivo: 'enviado' } }); });
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(clientes.length); await page.evaluate(() => goTo('email')); await expect(page.locator('#reat-corpo')).not.toBeEmpty(); return rede;
}
const pronto = page => page.getByRole('button', { name: 'Abrir e conferir' }); const marcados = page => page.evaluate(() => em2GetSelected().map(c => c.leadId).sort());
const TEXTO = (oi, a) => `${oi} Estava lembrando de ti. Como tu estás? Tudo bem contigo e com a família?

Espero que o teu Natal tenha sido maravilhoso. Quero te desejar um 2027 cheio de saúde, boas conquistas, boas energias, muito amor, paz e união.

${a} e falando de imóveis: se quiseres, te mantenho atualizado sobre o mercado imobiliário em 2027. Pode ser uma boa oportunidade de compra, para alavancar ou alugar. Ou, se pensas em vender, a melhor forma de vender mais rápido, com um material à altura do teu imóvel.

É só responder este e-mail com um alô, dizendo o que gostarias de saber. Vou ser cirúrgico: te mando só o que pedires, sem encher a tua caixa de mensagens.

Se preferires, me chama no WhatsApp. Fica à vontade, podes contar comigo.

Um grande abraço para ti e para a família, e um feliz e próspero Ano Novo!

João Lucas
Especialista em imóveis de alto padrão
WhatsApp: (48) 9 9134-6113
CRECI-SC 49088

Se preferir não receber mais meus e-mails, é só responder SAIR.`;
test('texto inteiro, palavra por palavra, em cada tipo de nome; quem saiu nao recebe', async ({ page }) => {
  const r = await abrir(page); await pronto(page).click(); await expect.poll(() => marcados(page)).toEqual(['c', 'd', 'h', 'm', 'p', 't', 'x']); page.on('dialog', d => d.accept()); await page.locator('#em2-enviar').click(); await expect(page.locator('#em2-andamento')).toContainText('7 enviado(s).');
  const e = Object.fromEntries(r.saiu.map(x => [x.para[0], x])), sem = 'Um 2027 de grandes conquistas!', com = n => n + ', um 2027 de grandes conquistas!';
  for (const [id, oi, a, assunto] of [['h', 'Oi, Márcio, tudo bem?', 'Meu amigo, aproveitando', com('Márcio')], ['m', 'Oi, Patrícia, tudo bem?', 'Minha amiga, aproveitando', com('Patrícia')], ['d', 'Oi, Darci, tudo bem?', 'Aproveitando', com('Darci')], ['x', 'Oi, tudo bem?', 'Aproveitando', sem], ['c', 'Oi, tudo bem?', 'Aproveitando', sem], ['t', 'Oi, Camila, tudo bem?', 'Minha amiga, aproveitando', com('Camila')], ['p', 'Oi, Ana, tudo bem?', 'Aproveitando', com('Ana')]]) { expect(e[id].texto).toBe(TEXTO(oi, a)); expect(e[id].assunto).toBe(assunto); expect(e[id].html).not.toContain('{'); expect(e[id].html.indexOf('podes contar comigo.')).toBeLessThan(e[id].html.indexOf('<img')); expect(e[id].html.indexOf('<img')).toBeLessThan(e[id].html.indexOf('Um grande abraço')); }
  await expect(page.locator('#em2-prontos')).toContainText('Enviado: 7 de 8 pessoas.'); await expect(pronto(page)).toHaveCount(0);
});
test('a previa mostra o mesmo que sai; texto sem a marca continua usando o nome como antes', async ({ page }) => {
  await abrir(page); await pronto(page).click(); await expect.poll(() => marcados(page).then(m => m.length)).toBe(7); await page.selectOption('#em2-prev-sel', 'crm_x'); await expect(page.locator('#em2-prev-body')).toContainText('Oi, tudo bem?'); await expect(page.locator('#em2-prev-subj')).toHaveText('Um 2027 de grandes conquistas!'); await expect(page.locator('#em2-prev-to')).toContainText('Empresa Teste');
  await page.fill('#em2-corpo', 'Oi, {nome}!'); await expect(page.locator('#em2-prev-body')).toContainText('Oi, Empresa!');
});
test('lotes: so o proximo a vista, os outros dobrados; quem ja recebeu nao volta; outro e-mail nao conta', async ({ page }) => {
  const sai = (id, assunto, em = '2026-12-30T10:00:00+00:00') => ({ id: 1, para: id + '@exemplo.test', assunto, criado_em: em }), ANO = 'Fulano, um 2027 de grandes conquistas!';
  await abrir(page, { modelos: [LOTE('30 leads', 'h,m'), LOTE('lote 02', 'd,x,c'), LOTE('lote 03', 't')], enviados: [sai('h', ANO), sai('m', ANO), sai('d', ANO), sai('x', 'Boas festas!'), sai('c', ANO, '2026-12-01T00:00:00+00:00')] });
  await expect(pronto(page).first()).toHaveAttribute('data-n', 'lista|Ano Novo, lote 02'); await expect(page.locator('#em2-prontos > .em2-pronta')).toContainText('Já foram 1.'); await expect(page.locator('.em2-resto summary')).toHaveText('Ver os outros 2 lotes (um por dia)'); await expect(page.locator('.em2-resto .em2-pronta').first()).toBeHidden();
  await pronto(page).first().click(); await expect.poll(() => marcados(page)).toEqual(['c', 'x']); await expect(page.locator('#toast')).toContainText('2 pessoas marcadas. 1 já receberam.');
  await page.locator('.em2-resto summary').click(); await expect(page.locator('.em2-resto .em2-pronta').last()).toContainText('Enviado: 2 de 2 pessoas.');
});
test('sem conseguir ler os enviados, os lotes aparecem e abrem inteiros', async ({ page }) => {
  await page.route('**/rest/v1/emails_enviados**', r => r.fulfill({ status: 500, json: { message: 'x' } })); await abrir(page); await page.route('**/rest/v1/emails_enviados**', r => r.fulfill({ status: 500, json: { message: 'x' } })); await expect(page.locator('#em2-prontos')).toContainText('E-mail pronto para 8 pessoas. Nada sai'); await pronto(page).click(); await expect.poll(() => marcados(page).then(m => m.length)).toBe(7);
});
test('nome raro vem do banco (o repositorio e publico); sem ele, o e-mail sai sem nome', async ({ page }) => {
  const g = [L('r', 'Zuleikson Teste'), L('q', 'Ykarina Teste'), L('z', 'Ubirata Teste')], ver = async id => { await page.selectOption('#em2-prev-sel', 'crm_' + id); return page.locator('#em2-prev-body').innerText(); };
  await abrir(page, { clientes: g, modelos: [LOTE('30 leads', 'r,q,z'), { nome: 'nomes|raros', assunto: '-', corpo: 'h: zuleikson\nm: ykarina\nd: nada', atualizado_em: '2026-12-29T00:00:00+00:00' }] }); await expect(pronto(page)).toHaveCount(1); await expect(page.locator('#em2-modelo')).not.toContainText('raros');
  await pronto(page).click(); await expect.poll(() => marcados(page).then(m => m.length)).toBe(3); expect(await ver('r')).toContain('Oi, Zuleikson, tudo bem?'); expect(await ver('r')).toContain('Meu amigo, aproveitando'); expect(await ver('q')).toContain('Minha amiga, aproveitando'); const z = await ver('z'); expect(z).toContain('Oi, tudo bem?'); expect(z).toContain('Aproveitando e falando');
});
