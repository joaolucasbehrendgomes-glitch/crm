// Todas as telas em 15 aparelhos (iPhone, iPad, Android; em pe, deitado e tela dividida): nada sai da tela, letra dos campos 16px, alvo do dedo >= 36px.
// SAIDA=pasta guarda as capturas.
const { test, expect } = require('@playwright/test'); const { preparar } = require('./helpers'); const S = process.env.SAIDA;
const AP = { iphone_se: [375, 667], iphone: [393, 852], iphone_max: [440, 956], iphone_deitado: [852, 393], iphone_max_deitado: [956, 440], ipad_mini: [744, 1133], ipad: [820, 1180], ipad_deitado: [1180, 820], ipad_pro: [1024, 1366], ipad_dividido: [507, 1180], android_p: [360, 800], android: [412, 915], android_deitado: [800, 360], dobravel: [344, 882], tablet_android: [800, 1280] };
const L = (i) => ({ id: 'c' + i, user_id: '00000000-0000-4000-8000-000000000001', nome: ['Maria Aparecida dos Santos Albuquerque', 'Beto Lima', 'Ana Araújo'][i % 3] + ' ' + i, email: 'endereco.comprido.de.teste.' + i + '@exemplo-comprido.test', telefone: '48999990000', status: ['Novo Lead', 'Em Atendimento', 'Visita Agendada'][i % 3], origem: 'Google', mercado: 'Brasil', local: 'Jurerê Internacional, Florianópolis', obs: 'Observação comprida para ver como quebra a linha na tela', created_at: '2026-01-01T00:00:00Z' });
const K = (i, x = {}) => ({ id: 'k' + i, cliente: 'c' + i, destino: ['https://wa.me/5548999990000', 'https://www.portal-de-imoveis-comprido.test/imovel/123'][i % 2], cliques: 2, automaticos: 0, ultimo_em: '2026-12-29T10:0' + i + ':00Z', emails_enviados: { para: L(i).email, assunto: 'a', atualizado_em: '2026-12-28T10:00:00Z' }, ...x });
const T = { email_links: [K(1), K(2), K(3), K(4, { cliques: 0, automaticos: 1 })], interacoes: [{ id: 'i1', cliente_id: 'c3', created_at: '2026-12-29T12:00:00Z' }], clientes: Array.from({ length: 40 }, (_, i) => L(i)), follow_ups: [], imoveis: [], visitas: [], email_modelos: [{ nome: 'lista|Ano Novo, 30 leads de Jurerê', assunto: 'pronto|Ano Novo 2027', corpo: 'c1,c2' }, ...Array.from({ length: 9 }, (_, i) => ({ nome: `lista|Ano Novo, lote ${String(i + 2).padStart(2, '0')} de 10 (100 pessoas)`, assunto: 'pronto|Ano Novo 2027', corpo: 'c' + (i + 3) }))] };
const fecha = () => { document.querySelectorAll('.modal-overlay').forEach(m => { m.classList.remove('open'); if (m.id === 'modal-usuario' || m.id === 'modal-perfil') m.style.display = 'none'; }); closeSidebar(); closeDetail(); };
const TELAS = { clientes: () => goTo('clientes'), clientes_a: () => setLayout('a'), clientes_b: () => setLayout('b'), detalhe: () => { setLayout('c'); goTo('clientes'); selectClient('c1'); }, cliente_novo: () => { closeDetail(); openModal(); }, imoveis: () => goTo('imoveis'), imovel_novo: () => openImovelModal(), dashboard: () => goTo('dashboard'), visitas: () => goTo('visitas'), email: () => goTo('email'), cliques: () => { goTo('email'); document.querySelector('#em2-cliques details').open = true; document.getElementById('em2-cliques').scrollIntoView(); }, segundo: async () => { goTo('email'); await new Promise(r => setTimeout(r, 400)); document.getElementById('em2-segundo').scrollIntoView(); document.querySelector('#em2-segundo details').open = true; }, lotes: () => { goTo('email'); document.querySelector('.em2-resto').open = true; }, leads: () => em2AbrirLeads(), usuarios: () => goTo('admin'), usuario: () => editarUsuario('00000000-0000-4000-8000-000000000001'), conta: () => openModalPerfil(), menu: () => { goTo('clientes'); toggleSidebar(); }, tema: () => toggleThemeDropdown() };
const medir = () => {
  const W = innerWidth, H = innerHeight, r = new Set();
  const nome = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/)[0] : '');
  if (document.documentElement.scrollWidth > W + 1) r.add('PAGINA mais larga: ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('body *')) {
    const b = e.getBoundingClientRect(), c = getComputedStyle(e); if (!b.width || !b.height || c.visibility === 'hidden' || !e.checkVisibility({ opacityProperty: true })) continue;
    let rola = false, corta = null; for (let p = e.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX, pb = p.getBoundingClientRect(); if (/auto|scroll/.test(o)) { rola = p.scrollWidth > p.clientWidth + 5 ? nome(p) : rola; } if (o === 'hidden' && b.right > pb.right + 2 && c.position !== 'fixed') corta = nome(p); }
    if (b.right > W + 1 && b.left < W && !rola) r.add('SAI pela direita: ' + nome(e) + ' ' + Math.round(b.right - W));
    if (rola && !/tbl-scroll|board|filter-chips/.test(rola) && !e.closest('#sec-admin')) r.add('ROLA de lado: ' + rola);
    const meio = document.elementFromPoint(Math.min(W - 1, Math.max(0, b.left + b.width / 2)), b.top + b.height / 2);
    const visivel = meio && (meio === e || e.contains(meio) || meio.contains(e)) && b.top >= 0 && b.bottom <= H;
    if (visivel && /^(BUTTON|A|SELECT)$/.test(e.tagName) && !e.closest('.em2-prev-body') && (b.height < 36 || b.width < 32)) r.add('PEQUENO: ' + nome(e) + ' ' + Math.round(b.width) + 'x' + Math.round(b.height));
    if (visivel && /^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/checkbox|radio|file|color/.test(e.type) && parseFloat(c.fontSize) < 16) r.add('LETRA <16 (o iPhone da zoom): ' + nome(e) + ' ' + c.fontSize);
  }
  return [...r];
};
for (const [ap, [w, h]] of Object.entries(AP)) test(ap, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, deviceScaleFactor: 1 }); const page = await ctx.newPage(); const res = {};
  await preparar(page, { tabelas: T }); await page.goto(`http://127.0.0.1:${process.env.CRM_PORTA || 4173}/index.html`); await page.waitForFunction(() => DB.length === 40);
  for (const [t, f] of Object.entries(TELAS)) { await page.evaluate(fecha); try { await page.evaluate(f); } catch (e) { res[t] = ['ERRO ' + e.message.slice(0, 120)]; continue; } await page.waitForTimeout(330); res[t] = await page.evaluate(medir); if (S) await page.screenshot({ path: `${S}/${ap}-${t}.png` }); }
  await ctx.close(); expect(Object.fromEntries(Object.entries(res).filter(([, l]) => l.length))).toEqual({});
});
test('celular: a busca aparece na tela de clientes, filtra e some no detalhe; Minha Conta tem fundo e botoes', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, hasTouch: true }); const page = await ctx.newPage(); await preparar(page, { tabelas: T }); await page.goto(`http://127.0.0.1:${process.env.CRM_PORTA || 4173}/index.html`); await page.waitForFunction(() => DB.length === 40);
  const busca = page.locator('#global-search'); await expect(busca).toBeVisible(); await busca.fill('beto lima 1'); await expect(page.locator('.litem')).toHaveCount(5); await expect(page.locator('.litem').first()).toContainText('Beto Lima 1');
  await page.locator('.litem').first().click(); await expect(busca).toBeHidden(); await page.locator('.back-btn').click(); await expect(busca).toBeVisible(); await expect(busca).toHaveValue('beto lima 1');
  await page.evaluate(() => goTo('dashboard')); await expect(busca).toBeHidden(); await page.evaluate(() => openModalPerfil());
  const caixa = page.locator('#modal-perfil .modal-box'); await expect(caixa).toBeVisible(); expect(await caixa.evaluate(e => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)'); await ctx.close();
});
