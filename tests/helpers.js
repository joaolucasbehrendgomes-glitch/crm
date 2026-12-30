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
module.exports = { preparar, USER, PROFILE, SB_HOST };
