const { test, expect } = require('@playwright/test');
const { preparar } = require('./helpers');

const EU = '00000000-0000-4000-8000-000000000001', OUTRO = '00000000-0000-4000-8000-000000000002';
const min = n => new Date(Date.now() - n * 60000).toISOString();
const msg = (conversa_id, direcao, ha) => ({ conversa_id, direcao, enviada_em: min(ha) });
const conversa = (id, extra = {}) => ({ id, user_id: EU, canal: 'whatsapp', cliente_id: null, contato_nome: `Contato ${id}`, ...extra });
const cliente = { id: 'cl1', user_id: EU, nome: 'Bruna Teste', telefone: '48 99999-1234', status: 'Novo Lead', origem: 'Instagram' };

async function abrir(page, extra = {}) {
  const tabelas = { clientes: [cliente], visitas: [], imoveis: [], interacoes: [], conversas: [], mensagens: [], conversa_resumos: [], ...extra };
  const rede = await preparar(page, { tabelas });
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => typeof DB !== 'undefined' && DB.length)).toBe(tabelas.clientes.length);
  await page.evaluate(() => goTo('dashboard'));
  return rede;
}
const numero = (page, rotulo) => page.locator('#dash-numeros .stat-card', { hasText: rotulo }).locator('.stat-val');

test('numeros: atendidas, mediana da 1a resposta e qualificados', async ({ page }) => {
  await abrir(page, {
    conversas: [conversa('a'), conversa('b'), conversa('c'), conversa('d', { user_id: OUTRO })],
    mensagens: [msg('a', 'entrada', 100), msg('a', 'saida', 98), msg('b', 'entrada', 100), msg('b', 'saida', 90), msg('c', 'entrada', 100), msg('d', 'entrada', 100)],
    conversa_resumos: [{ conversa_id: 'a', resumo: 'x', qualificado: true }, { conversa_id: 'd', resumo: 'y', qualificado: true }],
  });
  await expect(numero(page, 'Conversas')).toHaveText('3');
  await expect(numero(page, 'Atendidas')).toHaveText('67%');
  await expect(numero(page, '1ª resposta')).toHaveText('6 min');
  await expect(numero(page, 'Qualificados')).toHaveText('1');
  await expect(page.locator('#dash-origens')).toContainText('Instagram');
});

test('horario de Brasilia: domingo, antes das 8 e depois das 19 sao fora', async ({ page }) => {
  await abrir(page);
  const r = await page.evaluate(async () => {
    const { foraDoHorario } = await import('./js/numeros.js');
    return ['2026-12-21T10:59:00Z', '2026-12-21T11:00:00Z', '2026-12-21T21:59:00Z', '2026-12-21T22:00:00Z', '2026-12-20T15:00:00Z', '2026-12-19T15:00:00Z'].map(foraDoHorario);
  });
  expect(r).toEqual([true, false, false, true, true, false]);
});

test('sem a tabela de resumos o resto do painel continua', async ({ page }) => {
  await preparar(page, { tabelas: { clientes: [cliente], conversas: [conversa('a')], mensagens: [msg('a', 'entrada', 5)], visitas: [], interacoes: [] } });
  await page.route('**/rest/v1/conversa_resumos*', r => r.fulfill({ status: 404, contentType: 'application/json', json: { message: 'nao existe' } }));
  await page.goto('/index.html');
  await page.evaluate(() => goTo('dashboard'));
  await expect(numero(page, 'Conversas')).toHaveText('1');
  await expect(numero(page, 'Qualificados')).toHaveText('—');
  await expect(page.locator('#dash-conversas')).toContainText('Sem resumo ainda');
});

test('resumo aparece como texto e a conversa sem cliente pode ser ligada', async ({ page }) => {
  const rede = await abrir(page, {
    conversas: [conversa('a', { contato_nome: '<img src=x onerror="window.furou=1">' }), conversa('d', { user_id: OUTRO })],
    conversa_resumos: [{ conversa_id: 'a', resumo: '<img src=x onerror="window.furou=1">', qualificado: false }],
  });
  await expect(page.locator('#dash-conversas .conversa-item')).toHaveCount(1);
  await expect(page.locator('#dash-conversas img')).toHaveCount(0);
  await page.locator('.conversa-busca').fill('bruna');
  await page.locator('.conversa-ligar').click();
  await expect.poll(() => rede.escritas.find(e => e.caminho === '/rest/v1/rpc/vincular_cliente')?.corpo).toEqual({ p_conversa_id: 'a', p_cliente_id: 'cl1' });
  expect(await page.evaluate(() => window.furou)).toBeUndefined();
});

test('nunca pede o texto das mensagens ao banco', async ({ page }) => {
  const rede = await abrir(page, { conversas: [conversa('a')], mensagens: [msg('a', 'entrada', 5)] });
  await expect(numero(page, 'Conversas')).toHaveText('1');
  for (const l of rede.leituras.filter(l => l.tabela === 'mensagens')) expect(decodeURIComponent(l.query)).not.toMatch(/texto|select=\*/);
});

test('visitas: so as minhas e so dos ultimos 30 dias (nem futuras)', async ({ page }) => {
  const v = (id, dias, user_id = EU) => ({ id, user_id, data: new Date(Date.now() + dias * 86400000).toISOString() });
  await abrir(page, { visitas: [v('ok', -2), v('futura', 20), v('velha', -40), v('alheia', -1, OUTRO)] });
  await expect(numero(page, 'Visitas')).toHaveText('1');
});

test('conta fora do horario e ignora mensagem com mais de 30 dias', async ({ page }) => {
  const d = new Date(); d.setUTCDate(d.getUTCDate() - 3); d.setUTCHours(5, 0, 0, 0);   // 02h em Brasilia
  await abrir(page, {
    conversas: [conversa('a'), conversa('velha')],
    mensagens: [{ conversa_id: 'a', direcao: 'entrada', enviada_em: d.toISOString() }, msg('velha', 'entrada', 45 * 1440)],
  });
  await expect(numero(page, 'Conversas')).toHaveText('1');
  await expect(numero(page, 'Fora do horário')).toHaveText('1');
});

test('le mais de 1000 mensagens e pede ao banco so as do usuario, sem data no fim', async ({ page }) => {
  const muitas = Array.from({ length: 1500 }, () => msg('a', 'entrada', 10));
  const rede = await abrir(page, { conversas: [conversa('a'), conversa('b')], mensagens: [...muitas, msg('b', 'entrada', 5)] });
  await expect(numero(page, 'Conversas')).toHaveText('2');
  const q = rede.leituras.filter(l => l.tabela === 'conversas' || l.tabela === 'mensagens').map(l => decodeURIComponent(l.query));
  expect(q.every(x => x.includes(`user_id=eq.${EU}`))).toBe(true);
  expect(q.some(x => x.includes('ultima_mensagem_em.desc.nullslast'))).toBe(true);
});

test('origens e busca so trazem os meus clientes, com a origem como texto', async ({ page }) => {
  await abrir(page, {
    clientes: [cliente, { ...cliente, id: 'cl2', user_id: OUTRO, nome: 'Bruna Alheia', origem: 'Portal alheio' }, { ...cliente, id: 'cl3', nome: 'Zeca', origem: '<img src=x onerror="window.furou=1">' }],
    conversas: [conversa('a')],
  });
  await expect(page.locator('#dash-origens')).toContainText('Instagram');
  await expect(page.locator('#dash-origens')).not.toContainText('Portal alheio');
  await expect(page.locator('#dash-origens img')).toHaveCount(0);
  await page.locator('.conversa-busca').fill('bruna');
  await expect(page.locator('.conversa-ligar')).toHaveCount(1);
});

test('o que estou digitando sobrevive a atualizacao do painel', async ({ page }) => {
  await abrir(page, { conversas: [conversa('a')] });
  await page.locator('.conversa-busca').fill('brun');
  await page.evaluate(() => { document.querySelector('.conversa-item').dataset.velho = '1'; renderDash(); });
  await expect(page.locator('.conversa-item:not([data-velho])')).toHaveCount(1);
  await expect(page.locator('.conversa-busca')).toHaveValue('brun');
  await expect(page.locator('.conversa-busca')).toBeFocused();
  await expect(page.locator('.conversa-ligar')).toHaveCount(1);
});

test('mais de 30 conversas: sem cliente primeiro e botao mostrar mais', async ({ page }) => {
  const ligadas = Array.from({ length: 20 }, (_, i) => conversa(`l${i}`, { cliente_id: 'cl1' }));
  const soltas = Array.from({ length: 36 }, (_, i) => conversa(`s${i}`));
  await abrir(page, { conversas: [...ligadas, ...soltas], conversa_resumos: ligadas.map(c => ({ conversa_id: c.id, resumo: 'r', qualificado: false })) });
  await expect(page.locator('.conversa-item')).toHaveCount(30);
  await expect(page.locator('.conversa-busca')).toHaveCount(30);
  await page.locator('.conversa-mais').click();
  await expect(page.locator('.conversa-item')).toHaveCount(56);
});

test('se ligar falhar, avisa e deixa tentar de novo', async ({ page }) => {
  await abrir(page, { conversas: [conversa('a')] });
  await page.route('**/rest/v1/rpc/vincular_cliente*', r => r.fulfill({ status: 400, contentType: 'application/json', json: { message: 'cliente_nao_encontrado' } }));
  await page.locator('.conversa-busca').fill('bruna');
  await page.locator('.conversa-ligar').click();
  await expect(page.locator('body')).toContainText('Não consegui ligar a conversa');
  await expect(page.locator('.conversa-ligar')).toBeEnabled();
});

test('o que estou digitando sobrevive mesmo se a conversa sair das 30 visiveis', async ({ page }) => {
  const conversas = [conversa('minha')];
  await abrir(page, { conversas });
  await page.locator('.conversa-busca').fill('brun');
  conversas.unshift(...Array.from({ length: 40 }, (_, i) => conversa(`n${i}`)));
  await page.evaluate(() => renderDash());
  await expect(page.locator('.conversa-item')).toHaveCount(31);
  await expect(page.locator('.conversa-item[data-id="minha"] .conversa-busca')).toHaveValue('brun');
  await expect(page.locator('.conversa-item[data-id="minha"] .conversa-busca')).toBeFocused();
  await expect(page.locator('.conversa-mais')).toContainText('(10)');
});

test('resposta atrasada de um desenho antigo nao apaga o novo', async ({ page }) => {
  await abrir(page, { conversas: [conversa('inicio')] });
  await expect(page.locator('.conversa-item[data-id="inicio"]')).toHaveCount(1);
  let n = 0, soltar; const presa = new Promise(r => { soltar = r; });
  await page.route('**/rest/v1/conversas?**', async rota => {
    const primeira = ++n === 1; if (primeira) await presa;
    const vazia = new URL(rota.request().url()).searchParams.get('offset') > 0;
    await rota.fulfill({ status: 200, contentType: 'application/json', json: vazia ? [] : [conversa(primeira ? 'velha' : 'nova')] });
  });
  await page.evaluate(() => { window.__p1 = import('/js/conversas.js').then(m => m.renderConversas()); });
  await expect.poll(() => n).toBe(1);
  await page.evaluate(() => import('/js/conversas.js').then(m => m.renderConversas()));
  await expect(page.locator('.conversa-item[data-id="nova"]')).toHaveCount(1);
  soltar(); await page.evaluate(() => window.__p1);
  await expect(page.locator('.conversa-item[data-id="nova"]')).toHaveCount(1);
  await expect(page.locator('.conversa-item[data-id="velha"]')).toHaveCount(0);
});
