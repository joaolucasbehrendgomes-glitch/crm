// Interceptacao total de rede: o SDK do Supabase vem de node_modules (versao fixa), todo o resto externo e bloqueado,
// e as chamadas ao Supabase sao respondidas com dados falsos. Qualquer escrita (POST/PATCH/PUT/DELETE) e REGISTRADA, nunca enviada.
const path = require('path');
const fs = require('fs');
const SDK = fs.readFileSync(path.join(__dirname, '..', 'node_modules', '@supabase', 'supabase-js', 'dist', 'umd', 'supabase.js'), 'utf8');
const SB_HOST = 'acxkubuwfwdxmkrykbds.supabase.co';
const USER = { id: '00000000-0000-4000-8000-000000000001', email: 'teste@exemplo.test', aud: 'authenticated', role: 'authenticated' };
const PROFILE = { id: USER.id, nome: 'Corretor Teste', nivel: 'admin', permissoes: { deletar: true, exportar: true, email_massa: true, imoveis: true }, creci: '00000', telefone: '', telegram_chat_id: null, gerente_id: null };

function sessaoFalsa() {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return { access_token: 'tok-falso', refresh_token: 'ref-falso', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: USER };
}

// id curto dos testes -> uuid de verdade: o banco recusa foto com caminho fora de uuid/uuid/uuid.jpg
const uid = s => /^[0-9a-f-]{36}$/.test(s) ? s : '00000000-0000-4000-9000-' + Buffer.from(String(s)).toString('hex').slice(-12).padStart(12, '0');
const fotoDe = (imovel, n, dono = USER.id) => `${dono}/${uid(imovel)}/${uid('f' + n)}.jpg`;
// as linhas de imovel_fotos de um imovel
const linhasDeFotos = (imovel, caminhos) => caminhos.map((caminho, i) => ({ id: `${uid(imovel)}-f${String(i + 1).padStart(3, '0')}`, imovel_id: uid(imovel), ordem: i + 1, caminho }));
const nao = (message, code = 'P0001') => [400, { code, message }];
// a mesma conta e as mesmas recusas de public.gravar_fotos_imovel (banco/castel.sql), sobre as linhas falsas. -> [status, resposta]
function gravarFotosFalso(tabelas, { p_imovel, p_quero, p_eram }, quem = { id: USER.id, nivel: 'admin' }) {
  if (![p_quero, p_eram].every(l => Array.isArray(l) && !l.includes(null))) return nao('parametro_invalido: lista de fotos vazia ou com buraco');
  const im = (tabelas.imoveis || []).find(i => i.id === p_imovel); if (!im || !(im.user_id === quem.id || quem.nivel === 'admin')) return nao('imovel_nao_encontrado');
  const todas = tabelas.imovel_fotos || [], ha = todas.filter(f => f.imovel_id === p_imovel).sort((a, b) => a.ordem - b.ordem).map(f => f.caminho);
  const fim = [...new Set(p_quero.filter(c => !p_eram.includes(c) || ha.includes(c)).concat(ha.filter(c => !p_eram.includes(c) && !p_quero.includes(c))))];
  if (fim.length > 300) return nao('fotos_demais: no maximo 300');
  if (!fim.every(c => /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/.test(c))) return nao('violates check constraint "imovel_fotos_caminho_check"', '23514');
  if (!fim.every(c => c.split('/')[1] === p_imovel)) return nao('violates check constraint "imovel_fotos_pasta_check"', '23514');
  tabelas.imovel_fotos = [...todas.filter(f => f.imovel_id !== p_imovel), ...linhasDeFotos(p_imovel, fim)];
  return [200, fim];
}
// colunas e limites de banco/castel.sql e banco/essenciais.sql: o que o banco de verdade recusaria, o falso recusa
const COLUNAS = {
  imoveis: 'id user_id nome tipo unidade torre codigo bairro valor dorms banheiros suites vagas mobiliado permuta parcelamento origem_prop obs created_at updated_at mercado area_m2 situacao link fotos publicado sites destaque titulo etiqueta descricao textos estado cidade condominio area_total_m2 moeda valor_anterior estagio caracteristicas videos tour seo_titulo seo_descricao ref_antiga'.split(' '),
  imovel_proprietarios: 'id imovel_id user_id nome telefone updated_at email endereco condominio_mensal iptu_anual anotacoes'.split(' '),
  imovel_fotos: 'id imovel_id ordem caminho created_at'.split(' '),
};
const MAX = { imoveis: { titulo: 200, etiqueta: 60, descricao: 20000, cidade: 120, estado: 60, condominio: 200, seo_titulo: 200, seo_descricao: 500, ref_antiga: 40, tour: 1000, link: 1000 }, imovel_proprietarios: { nome: 200, telefone: 60, email: 200, endereco: 400, anotacoes: 8000 } };
const positivo = v => v == null || v > 0, um = (v, l) => v == null || l.includes(v), sonao = (o, l) => Object.keys(o).every(k => l.includes(k));
const REGRAS = {
  imoveis: { sites: l => Array.isArray(l.sites ?? []) && (l.sites ?? []).every(s => ['br', 'py'].includes(s)), destaque: l => l.destaque == null || (Number.isInteger(l.destaque) && l.destaque >= 1 && l.destaque <= 999), moeda: l => um(l.moeda, ['BRL', 'USD', 'PYG']), estagio: l => um(l.estagio, ['Pronto', 'Em construção', 'Lançamento']), area_total: l => positivo(l.area_total_m2), valor_anterior: l => positivo(l.valor_anterior), tour: l => l.tour == null || /^https:\/\//i.test(l.tour),
    publicos: l => l.videos == null || (Array.isArray(l.videos) && l.videos.length <= 20 && l.videos.every(v => sonao(v, ['id', 'titulo']) && /^[\w-]{11}$/.test(v.id) && (v.titulo == null || (typeof v.titulo === 'string' && v.titulo.length <= 300)))), publicado: l => !l.publicado || !!((l.titulo || '').trim() && (l.cidade || '').trim()) },
  imovel_proprietarios: { custos: l => (l.condominio_mensal ?? 0) >= 0 && (l.iptu_anual ?? 0) >= 0 },
};
// -> null, ou [status, erro]. mudou = o que veio no pedido; linha = como a linha ficaria
function recusaFalsa(tabela, mudou, linha) {
  if (!COLUNAS[tabela]) return null;
  const fora = Object.keys(mudou).find(k => !COLUNAS[tabela].includes(k)); if (fora) return nao(`Could not find the '${fora}' column of '${tabela}' in the schema cache`, 'PGRST204');
  if (tabela === 'imovel_fotos') return [403, { code: '42501', message: 'permission denied for table imovel_fotos' }];
  const longo = Object.entries(MAX[tabela]).find(([k, n]) => [...String(linha[k] ?? '')].length > n), regra = Object.entries(REGRAS[tabela]).find(([, f]) => !f(linha));
  return longo || regra ? nao(`new row for relation "${tabela}" violates check constraint "${tabela}_${longo ? 'textos_tamanho' : regra[0]}_check"`, '23514') : null;
}

/** tabelas: { clientes: [...], visitas: [...], ... }. logado: define a sessao no localStorage antes da pagina carregar. */
async function preparar(page, { tabelas = {}, logado = true, loginOk = true, maxLinhas = 1000, falharNoOffset = null, guardar = false, nivel = PROFILE.nivel, miniaturas = false } = {}) {
  const escritas = [];      // { metodo, tabela, corpo }
  const leituras = [];      // { tabela, query }
  const externas = [];      // pedidos bloqueados
  const subidos = new Set(), apagados = new Set();   // arquivos da pasta de fotos. As fotos do teste ja existem; a pequena (-p) delas, so com miniaturas: true
  const existe = c => !apagados.has(c) && (subidos.has(c) || miniaturas || !/-p\.jpg$/.test(c));
  const editadas = {};      // id -> o que ja foi editado neste teste
  if (logado) {
    await page.addInitScript(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), ['sb-acxkubuwfwdxmkrykbds-auth-token', sessaoFalsa()]);
  }
  await page.route('**/*', async route => {
    if (route.request().url().startsWith('blob:')) return route.continue();   // arquivo da propria pagina (a foto escolhida); so o motor do Safari passa por aqui
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('supabase-js')) {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: SDK });
    }
    if (url.hostname === SB_HOST) {
      const m = route.request().method();
      if (url.pathname.startsWith('/auth/v1/token')) {
        return loginOk
          ? route.fulfill({ status: 200, contentType: 'application/json', json: sessaoFalsa() })
          : route.fulfill({ status: 400, contentType: 'application/json', json: { error: 'invalid_grant', error_description: 'Invalid login credentials' } });
      }
      if (url.pathname.startsWith('/auth/v1/user')) return route.fulfill({ status: 200, contentType: 'application/json', json: USER });
      if (url.pathname.startsWith('/auth/v1/logout')) return route.fulfill({ status: 204, body: '' });
      const mt = url.pathname.match(/^\/rest\/v1\/([a-z_]+)/);
      if (mt) {
        const tabela = mt[1];
        if (m === 'GET' || m === 'HEAD') {
          leituras.push({ tabela, query: url.search });
          let linhas = tabela === 'profiles' ? [{ ...PROFILE, nivel }] : (tabelas[tabela] || []);
          const pede = [...(url.searchParams.get('select') || '*').split(','), ...(url.searchParams.get('order') || '').split(',').map(o => o.split('.')[0])].find(c => c && c !== '*' && COLUNAS[tabela] && !COLUNAS[tabela].includes(c));
          if (pede) return route.fulfill({ status: 400, contentType: 'application/json', json: { code: '42703', message: `column ${tabela}.${pede} does not exist` } });
          const unico = (route.request().headers()['accept'] || '').includes('vnd.pgrst.object');
          // como o Supabase: respeita offset/limit e nunca devolve mais que maxLinhas
          const ini = Number(url.searchParams.get('offset') || 0);
          if (tabela === 'clientes' && ini === falharNoOffset) return route.fulfill({ status: 500, contentType: 'application/json', json: { message: 'falhou' } });
          const total = linhas.length;
          if (!unico) linhas = linhas.slice(ini, ini + Math.min(Number(url.searchParams.get('limit') || maxLinhas), maxLinhas));
          if (unico) return route.fulfill({ status: linhas.length ? 200 : 406, contentType: 'application/json', json: linhas.length ? linhas[0] : { message: 'sem linhas' } });
          const contar = (route.request().headers()['prefer'] || '').includes('count=');
          return route.fulfill({ status: 200, contentType: 'application/json', json: linhas, headers: contar ? { 'content-range': `${ini}-${ini + linhas.length - 1}/${total}`, 'access-control-allow-origin': '*', 'access-control-expose-headers': 'content-range' } : {} });
        }
        if (m === 'OPTIONS') return route.fulfill({ status: 204, body: '' });
        let corpo = null; try { corpo = route.request().postDataJSON(); } catch (e) { corpo = route.request().postData(); }
        escritas.push({ metodo: m, tabela, corpo, query: url.search, caminho: url.pathname });
        if (url.pathname.endsWith('/rpc/gravar_fotos_imovel')) { const [status, json] = gravarFotosFalso(tabelas, corpo, { id: USER.id, nivel }); return route.fulfill({ status, contentType: 'application/json', json }); }
        if (['POST', 'PATCH'].includes(m) && corpo) for (const l of [].concat(corpo)) {
          const id = m === 'PATCH' ? (url.searchParams.get('id') || '').slice(3) : l.id, era = (tabelas[tabela] || []).find(x => id && x.id === id), nega = recusaFalsa(tabela, l, { ...era, ...editadas[id], ...l });
          if (nega) return route.fulfill({ status: nega[0], contentType: 'application/json', json: nega[1] });
          if (tabela === 'imoveis' && m === 'POST' && !guardar) tabelas.imoveis = [...(tabelas.imoveis || []).filter(x => x !== era), { ...era, ...l }];   // as fotos so entram em imovel que existe
        }
        // guardar: o que for inserido passa a ser lido depois, como num banco
        if (guardar && m === 'POST' && corpo) (tabelas[tabela] = tabelas[tabela] || []).push(...[].concat(corpo));
        // editar devolve a linha inteira ja mudada, como o banco
        const alvo = m === 'PATCH' && (tabelas[tabela] || []).find(l => 'eq.' + l.id === url.searchParams.get('id'));
        if (alvo) return route.fulfill({ status: 200, contentType: 'application/json', json: [{ ...alvo, ...Object.assign(editadas[alvo.id] = editadas[alvo.id] || {}, corpo) }] });
        return route.fulfill({ status: m === 'DELETE' ? 204 : 201, contentType: 'application/json', json: Array.isArray(corpo) ? corpo : (corpo ? [corpo] : []) });
      }
      if (url.pathname.startsWith('/storage/v1/object/')) {   // pasta de fotos falsa
        const c = url.pathname.replace('/storage/v1/object/', '');
        if (m === 'GET') return route.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="teal"/></svg>' });
        const json = (route.request().headers()['content-type'] || '').includes('application/json') ? route.request().postDataJSON() : null;
        if (c.startsWith('sign/')) return route.fulfill({ status: 200, contentType: 'application/json', json: json.paths.map(p => c !== 'sign/imoveis-fotos' || existe(p) ? { path: p, error: null, signedURL: `/object/sign/${c.slice(5)}/${p}?token=x` } : { path: p, error: 'Either the object does not exist or you do not have access to it', signedURL: null }) });
        escritas.push({ metodo: m, tabela: 'storage', corpo: json, caminho: c });
        if (c.startsWith('imoveis-fotos')) {
          const l = m === 'DELETE' ? json.prefixes : [c.replace('imoveis-fotos/', '')];
          if (nivel !== 'admin' && !l.every(p => p.startsWith(USER.id + '/'))) return route.fulfill({ status: 403, contentType: 'application/json', json: { statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' } });
          for (const p of l) { (m === 'DELETE' ? apagados : subidos).add(p); if (m === 'DELETE') subidos.delete(p); }
        }
        return route.fulfill({ status: 200, contentType: 'application/json', json: m === 'DELETE' ? [] : { Id: 'x', Key: c } });
      }
      externas.push('supabase-nao-previsto ' + m + ' ' + url.pathname);
      return route.fulfill({ status: 404, contentType: 'application/json', json: {} });
    }
    externas.push(url.hostname);
    return route.abort('blockedbyclient');
  });
  return { escritas, leituras, externas, subidos, apagados };
}
module.exports = { preparar, uid, fotoDe, linhasDeFotos, gravarFotosFalso, USER, PROFILE, SB_HOST };
