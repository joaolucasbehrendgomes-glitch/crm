// Cinco defeitos corrigidos em 29/12: apagar que o banco recusou, ficha que fechava sozinha, WhatsApp de fora, valor do imovel e hora da visita.
const { test, expect } = require('@playwright/test');
const { preparar, USER } = require('./helpers');
test.use({ timezoneId: 'America/Sao_Paulo', locale: 'pt-BR' });

const C = (id, nome, telefone) => ({ id, user_id: USER.id, nome, telefone, email: id + '@exemplo.test', status: 'Novo Lead', mercado: 'Brasil', created_at: '2026-12-01T10:00:00Z' });
const CLIENTES = [C('c1', 'Maria Teste', '+595 981 000 001'), C('c2', 'Beto Teste', '48999990000')];
const VISITAS = [{ id: 'v1', user_id: USER.id, cliente_id: 'c1', cliente_nome: 'Maria Teste', imovel: 'Casa A', data: '2027-01-10T18:00:00+00:00', endereco: 'Centro', obs: '' }];
const IMOVEIS = [{ id: 'i1', user_id: USER.id, nome: 'Casa Um', valor: 1400000, mercado: 'Brasil', created_at: '2026-12-01T10:00:00Z' }];

// apagar: 'ok' devolve a linha apagada, como o banco; 'recusa' devolve vazio (regra de acesso); 'erro' devolve 500
async function abrir(page, apagar = 'ok') {
  const rede = await preparar(page, { tabelas: { clientes: CLIENTES.map(x => ({ ...x })), visitas: VISITAS.map(x => ({ ...x })), imoveis: IMOVEIS.map(x => ({ ...x })) } });
  await page.route('**/rest/v1/*', r => {
    if (r.request().method() !== 'DELETE') return r.fallback();
    const u = new URL(r.request().url()), id = (u.searchParams.get('id') || '').replace('eq.', '');
    rede.escritas.push({ metodo: 'DELETE', tabela: u.pathname.split('/').pop(), query: u.search });
    if (apagar === 'erro') return r.fulfill({ status: 500, contentType: 'application/json', json: { message: 'banco fora do ar' } });
    return r.fulfill({ status: 200, contentType: 'application/json', json: apagar === 'ok' ? [{ id }] : [] });
  });
  await page.goto('/index.html');
  await expect.poll(() => page.evaluate(() => DB.length + VIS.length + IMOVEIS.length)).toBe(4);
  return rede;
}
const confirmar = async page => { await page.fill('#confirm-input', 'EXCLUIR'); await page.click('#confirm-ok-btn'); };
const aviso = page => page.locator('#toast, .toast').first();

for (const [modo, texto] of [['recusa', 'sem permiss'], ['erro', 'banco fora do ar']]) {
  test(`apagar cliente: ${modo} do banco nao tira da tela nem diz que apagou`, async ({ page }) => {
    await abrir(page, modo);
    await page.evaluate(() => { goTo('clientes'); selectClient('c1'); deleteClient('c1'); });
    await confirmar(page);
    await expect(aviso(page)).toContainText(texto); await expect(aviso(page)).toContainText('Não foi excluído');
    expect(await page.evaluate(() => DB.map(c => c.id))).toEqual(['c1', 'c2']);
    await expect(page.locator('#detail-content')).toContainText('Maria Teste');
  });
  test(`apagar visita: ${modo} do banco nao tira da tela nem diz que apagou`, async ({ page }) => {
    await abrir(page, modo);
    await page.evaluate(() => { goTo('visitas'); deleteVis('v1'); });
    await confirmar(page);
    await expect(aviso(page)).toContainText(texto); await expect(aviso(page)).toContainText('Não foi excluída');
    await expect(page.locator('#visitas-list')).toContainText('Casa A');
  });
}
test('apagar cliente e visita quando o banco aceita', async ({ page }) => {
  const rede = await abrir(page);
  await page.evaluate(() => { goTo('visitas'); deleteVis('v1'); }); await confirmar(page);
  await expect(aviso(page)).toContainText('Visita removida'); await expect(page.locator('#visitas-list')).toContainText('Nenhuma visita');
  await page.evaluate(() => deleteClient('c1')); await confirmar(page);
  await expect(aviso(page)).toContainText('Cliente deletado'); expect(await page.evaluate(() => DB.map(c => c.id))).toEqual(['c2']);
  expect(rede.escritas.filter(e => e.metodo === 'DELETE').map(e => e.tabela)).toEqual(['visitas', 'clientes']);
});

const FICHAS = [
  { nome: 'cliente novo', abre: () => openModal(), caixa: '#modal-overlay', campo: '#f-nome' },
  { nome: 'cliente editado', abre: () => openModal('c2'), caixa: '#modal-overlay', campo: '#f-obs' },
  { nome: 'imovel novo', abre: () => openImovelModal(), caixa: '#imovel-modal-overlay', campo: '#im-nome' },
  { nome: 'imovel editado', abre: () => openImovelModal('i1'), caixa: '#imovel-modal-overlay', campo: '#im-obs' },
];
const SAIDAS = { Esc: page => page.keyboard.press('Escape'), 'clique fora': (page, f) => page.locator(f.caixa).click({ position: { x: 4, y: 4 } }) };
for (const f of FICHAS) for (const [como, sair] of Object.entries(SAIDAS)) {
  test(`${f.nome}, ${como}: pergunta antes de perder o digitado`, async ({ page }) => {
    await abrir(page); await page.evaluate(f.abre); const caixa = page.locator(f.caixa), pergunta = page.locator('#sair-overlay');
    await page.fill(f.campo, 'texto digitado'); await sair(page, f);
    await expect(pergunta).toBeVisible(); await expect(caixa).toHaveClass(/open/); await expect(page.locator('#sair-ficar')).toBeFocused();
    await page.click('#sair-ficar'); await expect(pergunta).toBeHidden(); await expect(page.locator(f.campo)).toHaveValue('texto digitado');
    await sair(page, f); await page.keyboard.press('Escape'); await expect(pergunta).toBeHidden(); await expect(caixa).toHaveClass(/open/);   // Esc na pergunta = continuar editando
    await sair(page, f); await page.click('#sair-sim'); await expect(pergunta).toBeHidden(); await expect(caixa).not.toHaveClass(/open/);
    await page.evaluate(f.abre); await expect(page.locator(f.campo)).not.toHaveValue('texto digitado');
    await sair(page, f); await expect(caixa).not.toHaveClass(/open/); await expect(pergunta).toBeHidden();   // nada mudou: fecha direto
  });
}
test('mudar so uma opcao de tocar (sinal de interesse) tambem conta como mudanca', async ({ page }) => {
  await abrir(page); await page.evaluate(() => openModal('c2')); await page.locator('#g-sinal .chip').first().click();
  await page.keyboard.press('Escape'); await expect(page.locator('#sair-overlay')).toBeVisible();
});

test('WhatsApp: numeros de fora ganham link, os do Brasil ficam como antes', async ({ page }) => {
  await abrir(page);
  const casos = {
    '+595 981 000 001': '595981000001', '+595 0981 000 001': '595981000001', '595981000001': '595981000001', '00595 981 000 001': '595981000001',
    '+1 (415) 555-0100': '14155550100', '+44 (0)20 7946 0000': '442079460000', '+41 79 000 00 00': '41790000000', '+34 600 000 000': '34600000000', '+39 320 000 0000': '393200000000',
    '(47) 99999-0000': '5547999990000', '47 3333-0000': '554733330000', '+55 47 99999-0000': '5547999990000', '5547999990000': '5547999990000', '0055 47 99999-0000': '5547999990000',
    '+47 99999-0000': null, '+51 99999-0000': null, '+53 99999-0000': null, '+11 99999-0000': null, '+47 3333-0000': null, '0047 99999-0000': null, '+56 9 0000 0001': '56900000001', '0981 000 001': null, '+123': null, '000': null, '+55 999': null, '': null, '+1234567890123456': null,
  };
  const r = await page.evaluate(l => l.map(t => buildWA(t)), Object.keys(casos));
  expect(Object.fromEntries(Object.keys(casos).map((k, i) => [k, r[i]]))).toEqual(Object.fromEntries(Object.entries(casos).map(([k, v]) => [k, v && 'https://wa.me/' + v])));
  await page.evaluate(() => { setLayout('c'); goTo('clientes'); selectClient('c1'); });
  await expect(page.locator('#detail-content a.dbt-wa')).toHaveAttribute('href', 'https://wa.me/595981000001');
});

test('valor do imovel: o que se escreve vira o numero certo, e o duvidoso e recusado', async ({ page }) => {
  await abrir(page);
  const casos = {
    '850.000': 850000, '6.500.000': 6500000, 'R$ 1.400.000,00': 1400000, '1 500 000': 1500000, '850000': 850000, '850000,50': 850000.5, 'US$ 250,000': 250000, '1,250,000.50': 1250000.5, 'Gs. 2.500.000.000': 2500000000,
    '850 mil': 850000, '800k': 800000, '1,5 milhão': 1500000, '1.2 milhões': 1200000, '1,5M': 1500000, '1 milhão e meio': 1500000, '1 milhão e 200 mil': 1200000, '4500': 4500, '2,5 milhões de reais': 2500000, '850.000 USD': 850000, '1 milhão 200 mil': 1200000, '1,5 m': 1500000, '': null, '   ': null,
    'a combinar': 'x', '10.00.000': 'x', '850.0000': 'x', 'entre 800 e 900 mil': 'x', '1.200.000 + 50.000': 'x', '-5': 'x', '1.500 milhão': 'x', '2 mil e meio': 'x', '1,5': 'x', '6.5': 'x', '0': 'x', '500 m': 'x', ['1' + ' '.repeat(5000) + 'x']: 'x',
  };
  const r = await page.evaluate(l => l.map(t => { const v = valorDigitado(t); return v === undefined ? 'x' : v; }), Object.keys(casos));
  expect(Object.fromEntries(Object.keys(casos).map((k, i) => [k, r[i]]))).toEqual(casos);
});
test('salvar imovel com "850.000" grava 850000, mostra 850.000 e abre de novo igual', async ({ page }) => {
  const rede = await abrir(page); await page.evaluate(() => { goTo('imoveis'); openImovelModal(); });
  await page.fill('#im-nome', 'Casa Dois'); await page.fill('#im-valor', '850.000'); await page.evaluate(() => saveImovel());
  await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/);
  const w = [].concat(rede.escritas.find(e => e.tabela === 'imoveis').corpo)[0]; expect(w.valor).toBe(850000);
  await expect(page.locator('#im-list')).toContainText('R$ 850.000'); await expect(page.locator('#im-list')).toContainText('R$ 1.400.000');
  await page.evaluate(() => openImovelModal('i1')); await expect(page.locator('#im-valor')).toHaveValue('1.400.000'); await page.evaluate(() => saveImovel());
  await expect(page.locator('#imovel-modal-overlay')).not.toHaveClass(/open/); expect(rede.escritas.filter(e => e.tabela === 'imoveis').length).toBe(1); expect(await page.evaluate(() => IMOVEIS.find(i => i.id === 'i1').valor)).toBe(1400000);
});
test('valor que nao se entende: avisa, nao grava e a ficha fica aberta', async ({ page }) => {
  const rede = await abrir(page); await page.evaluate(() => openImovelModal()); await page.fill('#im-valor', 'a combinar'); await page.evaluate(() => saveImovel());
  await expect(aviso(page)).toContainText('Não entendi o valor'); await expect(page.locator('#imovel-modal-overlay')).toHaveClass(/open/); expect(rede.escritas.filter(e => e.tabela === 'imoveis')).toEqual([]);
});

test('visita das 10h vai para o banco como 13h UTC e volta como 10h', async ({ page }) => {
  const rede = await abrir(page); await page.evaluate(() => goTo('visitas')); await expect(page.locator('#visitas-list')).toContainText('15:00');   // 18h UTC
  await page.selectOption('#v-cliente', 'c2'); await page.fill('#v-data', '2027-02-01T10:00'); await page.fill('#v-imovel', 'Casa X'); await page.evaluate(() => salvarVisita(true));
  await expect.poll(() => rede.escritas.filter(e => e.tabela === 'visitas').length).toBe(1);
  const w = [].concat(rede.escritas.find(e => e.tabela === 'visitas').corpo)[0]; expect(w.data).toBe('2027-02-01T13:00:00.000Z');
  await expect(page.locator('#visitas-list')).toContainText('Beto Teste · 10:00');
  const planilha = async () => { const espera = page.waitForEvent('download'); await page.evaluate(() => exportExcel('visitas')); return require('fs').readFileSync(await (await espera).path(), 'utf8'); };
  const antes = await planilha(); expect(antes).toContain('"01/02/2027 10:00"'); expect(antes).toContain('"10/01/2027 15:00"');
  // como depois de recarregar: o banco devolve em UTC
  await page.evaluate(d => { VIS = VIS.map(v => v.imovel === 'Casa X' ? visFromSB({ id: v.id, cliente_id: 'c2', cliente_nome: 'Beto Teste', imovel: 'Casa X', data: d }) : v); renderVisitas(); }, '2027-02-01T13:00:00+00:00');
  await expect(page.locator('#visitas-list')).toContainText('Beto Teste · 10:00');
  expect(await planilha()).toBe(antes);   // a planilha sai igual antes e depois de recarregar
});

for (const [nome, abre, campo, salva, caixa, tabela] of [['cliente', () => openModal('c2'), '#f-obs', () => { saveClient(); }, '#modal-overlay', 'clientes'], ['imovel', () => openImovelModal('i1'), '#im-obs', () => { saveImovel(); }, '#imovel-modal-overlay', 'imoveis']]) {
  test(`${nome}: Esc durante a gravacao nao deixa a pergunta na tela depois de salvo`, async ({ page }) => {
    await abrir(page); let soltar; const espera = new Promise(r => { soltar = r; });
    await page.route(`**/rest/v1/${tabela}*`, async r => { if (r.request().method() === 'PATCH') await espera; return r.fallback(); });
    await page.evaluate(abre); await page.fill(campo, 'mudou'); await page.evaluate(salva); await page.keyboard.press('Escape'); await expect(page.locator('#sair-overlay')).toBeHidden(); await expect(page.locator(caixa)).toHaveClass(/open/);
    soltar(); await expect(page.locator(caixa)).not.toHaveClass(/open/); await expect(page.locator('#sair-overlay')).toBeHidden();
  });
}
test('Tab fica entre os dois botoes da pergunta', async ({ page }) => {
  await abrir(page); await page.evaluate(() => openModal()); await page.fill('#f-nome', 'x'); await page.keyboard.press('Escape');
  await page.keyboard.press('Tab'); await expect(page.locator('#sair-sim')).toBeFocused(); await page.keyboard.press('Tab'); await expect(page.locator('#sair-ficar')).toBeFocused();
});
