// Quem clicou no e-mail: caixa na tela de e-mail, frente da fila "quem ligar hoje" e links do e-mail. Tudo falso, nada sai.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers');
const EU = '00000000-0000-4000-8000-000000000001';
const L = (id, nome, x = {}) => ({ id, user_id: EU, nome, email: id + '@exemplo.test', telefone: '48999990000', status: 'Novo Lead', origem: 'Google', mercado: 'Brasil', local: '', created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...x });
const K = (id, em, x = {}) => ({ id: 'k' + id + em, cliente: id, destino: 'https://wa.me/5548991346113', cliques: 1, automaticos: 0, ultimo_em: em, emails_enviados: { para: id + '@exemplo.test', assunto: 'a', atualizado_em: '2026-12-20T00:00:00Z' }, ...x });
const T1 = '2026-12-26T10:00:00Z', T2 = '2026-12-27T10:00:00Z', T3 = '2026-12-28T10:00:00Z';
async function abrir(page, t, aba = 'email') { const r = await preparar(page, { tabelas: { follow_ups: [], interacoes: [], email_links: [], ...t }, guardar: true }); await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(t.clientes.length); await page.evaluate(a => goTo(a), aba); return r; }
const nomes = page => page.locator('#em2-cliques > .reat-item b').allTextContents();

test('mais recente primeiro; robo a parte; quem pediu para sair, desligado, perdido e fechado ficam fora', async ({ page }) => {
  const clientes = [L('a', 'Ana Um'), L('b', 'Beto Dois'), L('r', 'Robo So'), L('s', 'Saiu'), L('d', 'Desligado', { obs: 'marcado como Desligado no cadastro antigo' }), L('p', 'Perdido', { status: 'Perdido' }), L('v', 'Vendido', { status: 'Venda Fechada' })];
  await abrir(page, { clientes, follow_ups: [{ id: 'f', user_id: EU, chave_externa: 'reativacao|saiu|s|s@exemplo.test', status: 'concluido', concluido_em: T1 }], email_links: [K('a', T1), K('a', T2, { destino: 'https://www.joaolucasjurere.com.br/', cliques: 2 }), K('b', T3, { destino: 'https://portal.test/x' }), K('r', null, { cliques: 0, automaticos: 3 }), ...['s', 'd', 'p', 'v'].map(i => K(i, T3))] });
  await expect(page.locator('#em2-cliques > .reat-item')).toHaveCount(2); expect(await nomes(page)).toEqual(['Beto Dois', 'Ana Um']);
  await expect(page.locator('#em2-cliques')).toContainText('2 para ligar'); await expect(page.locator('#em2-cliques > .reat-item').nth(1)).toContainText('Abriu: WhatsApp, site'); await expect(page.locator('#em2-cliques > .reat-item').nth(1)).toContainText('3 vezes'); await expect(page.locator('#em2-cliques > .reat-item').first()).toContainText('portal.test');
  await expect(page.locator('#em2-cliques')).toContainText('1 e-mail teve o link aberto só por programa automático'); await expect(page.locator('#em2-cliques a.wa-pill')).toHaveCount(2);
});
test('"Liguei" anota a ligacao e a pessoa desce para "Ja falei"; se clicar de novo, volta', async ({ page }) => {
  const r = await abrir(page, { clientes: [L('a', 'Ana Um'), L('b', 'Beto Dois')], email_links: [K('a', T3), K('b', T2)], interacoes: [{ id: 'i', cliente_id: 'b', created_at: T1 }] });
  await expect(page.locator('#em2-cliques > .reat-item')).toHaveCount(2); await page.locator('#em2-cliques').getByRole('button', { name: 'Liguei' }).first().click();
  await expect(page.locator('#em2-cliques summary')).toHaveText('Já falei com 1 pessoa'); expect(await nomes(page)).toEqual(['Beto Dois']);
  const e = r.escritas.filter(x => x.tabela === 'interacoes'); expect(e.length).toBe(1); expect([].concat(e[0].corpo)[0]).toMatchObject({ cliente_id: 'a', tipo: 'ligacao' });
});
test('ficha com e-mail corrigido continua ligada ao clique; e-mail digitado sem ficha aparece pelo endereco; nome nao vira codigo', async ({ page }) => {
  await abrir(page, { clientes: [L('a', '<img src=x onerror=window.x=1>', { email: 'novo@exemplo.test' })], email_links: [K('a', T3), K('z', T2, { cliente: null })] });
  await expect(page.locator('#em2-cliques > .reat-item')).toHaveCount(2); expect(await nomes(page)).toEqual(['<img src=x onerror=window.x=1>', 'z@exemplo.test']); await expect(page.locator('#em2-cliques > .reat-item').nth(1)).toContainText('sem ficha no CRM'); expect(await page.evaluate(() => window.x)).toBeUndefined();
});
test('chave do mercado: esconde o lead do outro mercado, sem trata-lo como "sem ficha"', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('crm_mercado', 'Paraguai')); await abrir(page, { clientes: [L('a', 'Ana Brasil'), L('g', 'Gil Paraguai', { mercado: 'Paraguai' })], email_links: [K('a', T3), K('g', T2)] });
  await expect(page.locator('#em2-cliques > .reat-item')).toHaveCount(1); expect(await nomes(page)).toEqual(['Gil Paraguai']);
});
test('ninguem clicou; e banco sem a tabela nao derruba a tela', async ({ page }) => {
  await abrir(page, { clientes: [L('a', 'Ana Um')] }); await expect(page.locator('#em2-cliques')).toContainText('Ninguém clicou ainda');
  await page.route('**/rest/v1/email_links**', r => r.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, json: { code: 'PGRST205', message: 'x' } })); await page.evaluate(() => goTo('email')); await expect(page.locator('#em2-cliques')).toContainText('Não consegui ler os cliques'); await expect(page.locator('#em2-enviar')).toBeEnabled();
});
test('painel: quem clicou passa na frente da fila, mesmo com contato recente antes do clique', async ({ page }) => {
  const ontem = new Date(Date.now() - 86400000).toISOString(), agora = new Date(Date.now() - 3600000).toISOString(), forte = { imovel_atual: 'Casa', potencial: 'Alto', local: 'Jurerê', data_lead: '2026-12-01' };
  await abrir(page, { clientes: [L('f', 'Forte', forte), L('q', 'Quem Clicou'), L('x', 'Ja Liguei')], email_links: [K('q', agora), K('x', ontem)], interacoes: [{ id: '1', cliente_id: 'q', created_at: ontem }, { id: '2', cliente_id: 'x', created_at: agora }] }, 'dashboard');
  await expect(page.locator('#dash-fila .ait-name')).toHaveText(['Quem Clicou', 'Forte']); await expect(page.locator('#dash-fila .fila-item').first()).toContainText('👆 clicou no seu e-mail'); await expect(page.locator('#dash-fila .fila-item').nth(1)).not.toContainText('clicou');
});
test('painel: sem conseguir ler os cliques, a fila sai como sempre', async ({ page }) => {
  await page.route('**/rest/v1/email_links**', r => r.fulfill({ status: 500, json: { message: 'x' } })); await preparar(page, { tabelas: { clientes: [L('a', 'Ana Um')], follow_ups: [] } }); await page.route('**/rest/v1/email_links**', r => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, json: { message: 'x' } }));
  await page.goto('/index.html'); await expect.poll(() => page.evaluate(() => DB.length)).toBe(1); await page.evaluate(() => goTo('dashboard')); await expect(page.locator('#dash-fila .ait-name')).toHaveText(['Ana Um']);
});
test('links do e-mail: em palavras, numero do WhatsApp abre a conversa, pontuacao fica fora', async ({ page }) => {
  await abrir(page, { clientes: [L('a', 'Ana Um')] }); const html = t => page.evaluate(async x => (await import('/js/email.js')).em2Html(x, null), t);
  const h = await html('Veja https://portal.test/a?b=1&c=2. Ou (www.joaolucasjurere.com.br)!\nWhatsApp: (48) 9 9134-6113\nCRECI-SC 49088 e 48 9 9134-6113');
  expect(h).toContain('Veja <a href="https://portal.test/a?b=1&amp;c=2">Abrir o link</a>. Ou (<a href="https://www.joaolucasjurere.com.br">Ver o meu site</a>)!'); expect(h).toContain('WhatsApp: <a href="https://wa.me/5548991346113">(48) 9 9134-6113</a><br>CRECI-SC 49088 e 48 9 9134-6113');
  expect(await html('https://wa.me/5548991346113')).toContain('>Me chama no WhatsApp</a>'); expect((await html('me chama no WhatsApp. Fica à vontade')).includes('<a')).toBe(false); expect(await html('"><script>x</script> www.a.test/"><b>')).not.toContain('<script>');
});
