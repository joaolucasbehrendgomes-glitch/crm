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

// as linhas de imovel_fotos de um imovel
const linhasDeFotos = (imovel_id, caminhos) => caminhos.map((caminho, i) => ({ id: `${imovel_id}-f${String(i + 1).padStart(3, '0')}`, imovel_id, ordem: i + 1, caminho }));
// a mesma conta de public.gravar_fotos_imovel (banco/castel.sql), sobre as linhas falsas. -> [status, resposta]
function gravarFotosFalso(tabelas, { p_imovel, p_quero, p_eram }) {
  if (![p_quero, p_eram].every(l => Array.isArray(l) && !l.includes(null))) return [400, { code: 'P0001', message: 'parametro_invalido: lista de fotos vazia ou com buraco' }];
  const todas = tabelas.imovel_fotos || [], ha = todas.filter(f => f.imovel_id === p_imovel).sort((a, b) => a.ordem - b.ordem).map(f => f.caminho);
  const fim = [...new Set(p_quero.filter(c => !p_eram.includes(c) || ha.includes(c)).concat(ha.filter(c => !p_eram.includes(c) && !p_quero.includes(c))))];
  if (fim.length > 300) return [400, { code: 'P0001', message: 'fotos_demais: no maximo 300' }];
  tabelas.imovel_fotos = [...todas.filter(f => f.imovel_id !== p_imovel), ...linhasDeFotos(p_imovel, fim)];
  return [200, fim];
}

/** tabelas: { clientes: [...], visitas: [...], ... }. logado: define a sessao no localStorage antes da pagina carregar. */
async function preparar(page, { tabelas = {}, logado = true, loginOk = true, maxLinhas = 1000, falharNoOffset = null, guardar = false } = {}) {
  const escritas = [];      // { metodo, tabela, corpo }
  const leituras = [];      // { tabela, query }
  const externas = [];      // pedidos bloqueados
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
          let linhas = tabela === 'profiles' ? [PROFILE] : (tabelas[tabela] || []);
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
        if (url.pathname.endsWith('/rpc/gravar_fotos_imovel')) { const [status, json] = gravarFotosFalso(tabelas, corpo); return route.fulfill({ status, contentType: 'application/json', json }); }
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
        if (c.startsWith('sign/')) return route.fulfill({ status: 200, contentType: 'application/json', json: json.paths.map(p => ({ path: p, error: null, signedURL: `/object/sign/${c.slice(5)}/${p}?token=x` })) });
        escritas.push({ metodo: m, tabela: 'storage', corpo: json, caminho: c });
        return route.fulfill({ status: 200, contentType: 'application/json', json: m === 'DELETE' ? [] : { Id: 'x', Key: c } });
      }
      externas.push('supabase-nao-previsto ' + m + ' ' + url.pathname);
      return route.fulfill({ status: 404, contentType: 'application/json', json: {} });
    }
    externas.push(url.hostname);
    return route.abort('blockedbyclient');
  });
  return { escritas, leituras, externas };
}
module.exports = { preparar, linhasDeFotos, gravarFotosFalso, USER, PROFILE, SB_HOST };
