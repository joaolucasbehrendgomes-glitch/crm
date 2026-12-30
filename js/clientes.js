// Sala: clientes. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { SB_KEY, SB_URL } from './config.js';
import { soMudou, valorBR, avClr, bCl, bGr, bPot, bPr, bSt, buildWA, esc, escObj, calcClassif, calcGarg, calcPrio, calcScore, getDias, getRows, goTo, initials, sc2c, setLayout, showConfirm, showToast } from './utilidades.js';
import { renderDash } from './painel.js';
import { renderCliSel, renderVisitas, visFromSB } from './agenda.js';
import { renderDests } from './email.js';
import { loadImoveis, renderMatches } from './imoveis.js';
import { HIST_TYPES, renderInteractions, renderNotes } from './atendimento.js';
import { comPrazo, esquecerPergunta, guardarFicha, travarFicha } from './ficha.js';
import { tabelaClientes, tabelaVisitas } from './tabelas.js';
import { renderImoveis } from './imoveis.js';
import { renderReativacao } from './reativacao.js';
import { doMercado, mercadoDe, mercadoPadrao, mercadoPeloCanal, noMercado, pintarMercado } from './mercado.js';
import { valorDigitado } from './imoveis.js';
import { TIPOS, textoDorms, textoValor } from './perfil.js';
import { perguntarRepetido } from './repetidos.js';
import { juntarConversa, redesenharCaixa, renderCaixa, renderConversasDoCliente } from './caixa.js';
import { atualizarLembretes, carregarLembretes, formLembrete, renderLembretesDoCliente } from './lembretes.js';
import { abrirPropostas, formProposta } from './propostas.js';
import { lerNascimento, textoNascimento } from './aniversario.js';




const numero = v => v == null || v === '' ? null : Number(v);
// Converte snake_case Supabase → camelCase CRM
export const fromSB = row => ({
  id: row.id,
  userId: row.user_id||null,
  data: row.data_lead||'',
  nome: row.nome||'',
  telefone: row.telefone||'',
  email: row.email||'',
  nascimento: row.nascimento||'',
  origem: row.origem||'',
  mercado: mercadoDe(row),
  imovelOrigem: row.imovel_origem||'',
  imovelAtual: row.imovel_atual||'',
  status: row.status||'Novo Lead',
  potencial: row.potencial||'',
  momento: row.momento||'',
  motivo: row.motivo||'',
  objecao: row.objecao||'',
  decisor: row.decisor||'',
  sinais: row.sinais||[],
  contatos: row.contatos||[],
  local: row.local||'',
  obs: row.obs||'',
  procuraTipos: row.procura_tipos||[],
  procuraValorMin: numero(row.procura_valor_min),
  procuraValorMax: numero(row.procura_valor_max),
  procuraDormsMin: numero(row.procura_dorms_min),
  procuraDormsMax: numero(row.procura_dorms_max),
  procuraRegiao: row.procura_regiao||'',
  createdAt: row.created_at||new Date().toISOString(),
  lastEdit: row.updated_at||row.created_at||new Date().toISOString()
});

// Converte camelCase CRM → snake_case Supabase
export const toSB = c => ({
  id: c.id,
  user_id: S.currentUser?.id || null,
  data_lead: c.data||null,
  nome: c.nome,
  telefone: c.telefone||null,
  email: c.email||null,
  nascimento: c.nascimento||null,
  origem: c.origem||null,
  mercado: mercadoDe(c),
  imovel_origem: c.imovelOrigem||null,
  imovel_atual: c.imovelAtual||null,
  status: c.status||'Novo Lead',
  potencial: c.potencial||null,
  momento: c.momento||null,
  motivo: c.motivo||null,
  objecao: c.objecao||null,
  decisor: c.decisor||null,
  sinais: c.sinais||[],
  contatos: c.contatos||[],
  local: c.local||null,
  obs: c.obs||null,
  procura_tipos: c.procuraTipos?.length ? c.procuraTipos : null,
  procura_valor_min: c.procuraValorMin ?? null,
  procura_valor_max: c.procuraValorMax ?? null,
  procura_dorms_min: c.procuraDormsMin ?? null,
  procura_dorms_max: c.procuraDormsMax ?? null,
  procura_regiao: c.procuraRegiao||null,
  created_at: c.createdAt||new Date().toISOString()
});


// ======= SUPABASE CRUD =======
// antes = a ficha como abriu: grava so o que mudou, e o cliente continua do corretor dele
export const sbSaveClient = async (c, antes) => {
  let r;
  if(antes) {
    const muda = soMudou(toSB(antes), toSB(c), S.tentouCliente);   // nada mudou: regrava o id, para contar como ficha atualizada hoje
    r = await comPrazo(tabelaClientes().update(Object.keys(muda).length ? muda : { id: c.id }).eq('id', c.id).select('*'));
    if(r.error?.prazo) S.tentouCliente = new Set([...(S.tentouCliente||[]), ...Object.keys(muda)]);
    if(!r.error && !r.data?.length) return { message: 'este cliente já não existe. Veja na Lixeira' };
    if(!r.error && r.data[0].id === c.id) Object.assign(c, fromSB(r.data[0]));
  } else r = await comPrazo(tabelaClientes().upsert(toSB(c), { onConflict: 'id' }));
  if(r.error?.prazo) S.relerCliente = c.id;
  const { error } = r;
  if(error) { console.error('sbSaveClient:', error.message); S.sbOnline=false; if(typeof atualizarIndicador==='function') atualizarIndicador(); return error; }
  S.sbOnline=true; if(typeof atualizarIndicador==='function') atualizarIndicador();
  return null;
};

export const sbDeleteClient = async (id) => {
  const { data, error } = await tabelaClientes().delete().eq('id', id).select('id');
  if(error) { console.error('sbDeleteClient:', error.message); return error; }
  if(!data || data.length === 0) return { message: 'sem permissão para excluir este cliente, ou ele já não existe' };
  return null;
};

// ======= INIT: Load from Supabase =======
// O Supabase devolve no máximo 1000 linhas por consulta: lê em páginas até vir uma vazia.
// O desempate por id é obrigatório: na importação em lote muitos têm a mesma data, e sem ele
// uma página pode repetir uns e pular outros. Erro em qualquer página aborta tudo.
export async function buscarTodos(tabela) {
  const pagina = (de, ate, opcoes) => tabela().select('*', opcoes)
    .order('created_at', { ascending: true }).order('id', { ascending: true }).range(de, ate);
  // A primeira página diz o total; as outras vêm de 4 em 4 ao mesmo tempo.
  const primeira = await pagina(0, 999, { count: 'exact' });
  if(primeira.error) return { data: null, error: primeira.error };
  const todos = [...(primeira.data || [])];
  const tam = todos.length;
  for(let de = tam; tam && de < (primeira.count || 0); de += tam * 4) {
    const lote = await Promise.all([0,1,2,3].map(n => de + n * tam).filter(i => i < primeira.count).map(i => pagina(i, i + tam - 1)));
    for(const r of lote) { if(r.error) return { data: null, error: r.error }; todos.push(...r.data); }
  }
  // Garantia: continua até vir vazio (registros criados durante a carga, ou total não informado).
  for(;;) {
    const { data, error } = await pagina(todos.length, todos.length + 999);
    if(error) return { data: null, error };
    if(!data?.length) break;
    todos.push(...data);
  }
  return { data: [...new Map(todos.map(r => [r.id, r])).values()], error: null };
}
// Indicador de conexão — função global
// ======= NOTA POPUP (LAYOUT A) =======
export function showNotaPopup(clientId) {
  const c = S.DB.find(x => x.id === clientId);
  if(!c) return;
  document.getElementById('nota-popup-nome').textContent = c.nome;
  const body = document.getElementById('nota-popup-body');
  if(c.obs && c.obs.trim()) {
    body.className = 'nota-popup-body';
    body.textContent = c.obs;
  } else {
    body.className = 'nota-popup-empty';
    body.textContent = 'Nenhuma nota. Clique em Editar para adicionar.';
  }
  document.getElementById('nota-popup-edit-btn').onclick = () => { closeNotaPopup(); openModal(clientId); };
  document.getElementById('nota-popup-overlay').classList.add('open');
}
export function closeNotaPopup() {
  document.getElementById('nota-popup-overlay').classList.remove('open');
}

// Navegar para Clientes mostrando apenas ativos (excluindo Perdido e Venda Fechada)
export function irParaClientesAtivos() {
  goTo('clientes');
  setTimeout(() => {
    // Ativa chip "Todos" visualmente (não há chip próprio para "Ativos")
    document.querySelectorAll('.fchip').forEach(c => c.classList.remove('on'));
    const todosChip = document.querySelector('.fchip[data-fs=""]');
    if(todosChip) todosChip.classList.add('on');
    S.filterStatus = '__ativos__';
    const sel = document.getElementById('fa-status');
    if(sel) sel.value = '';
    renderAll();
    const lp = document.querySelector('.list-pane');
    if(lp) lp.scrollTop = 0;
  }, 150);
}

// Navegar para Clientes com filtro de status
// status='ativo' ou '__ativos__' → mostra todos exceto Perdido e Venda Fechada
export function irParaClientes(status) {
  goTo('clientes');
  setTimeout(() => {
    const isAtivo = status === 'ativo' || status === '__ativos__';
    // Atualizar chips de filtro
    document.querySelectorAll('.fchip').forEach(c => {
      const fs = c.getAttribute('data-fs') || '';
      // Para filtro ativo, nenhum chip específico ativa (mantém "Todos" ligado)
      if(isAtivo) {
        c.classList.toggle('on', fs === '');
      } else {
        c.classList.toggle('on', fs === (status||''));
      }
    });
    S.filterStatus = isAtivo ? '__ativos__' : (status || '');
    // Atualizar select layout A (só para status reais)
    const sel = document.getElementById('fa-status');
    if(sel) sel.value = isAtivo ? '' : (status || '');
    renderAll();
    // Scroll ao topo da lista
    const lp = document.querySelector('.list-pane');
    if(lp) lp.scrollTop = 0;
  }, 150);
}

export function atualizarIndicador() {
  const el = document.getElementById('sb-status');
  if(!el) return;
  if(S.sbOnline) {
    el.textContent = '🟢 Nuvem';
    el.style.color = '#4ade80';
  } else {
    el.textContent = '🔴 Offline';
    el.style.color = '#f87171';
  }
}

// computador, layout com painel ao lado: deixa aberto um lead do mercado escolhido
function abrirPrimeiro() {
  const l = doMercado(S.DB);
  if(l.length && S.curLayout==='c' && window.innerWidth>700) selectClient(l[0].id);
}
export function escolherMercado(m) {
  if(m===S.mercado) return;
  S.mercado = m; localStorage.setItem('crm_mercado', m); pintarMercado();
  renderAll(); renderDash(); renderDests(); renderImoveis(); renderReativacao();
  if(document.getElementById('view-conversas').classList.contains('active')) renderCaixa();
  const aberto = S.DB.find(c => c.id === S.activeClient);
  if(aberto && !noMercado(aberto)) { closeDetail(); abrirPrimeiro(); }
}

export async function initData() {
  try {
    const [{ data: cls, error: clsErr }, { data: vis, error: visErr }] = await Promise.all([
      buscarTodos(tabelaClientes),
      buscarTodos(tabelaVisitas)
    ]);

    if(clsErr) throw clsErr;

    S.sbOnline = true;
    S.DB  = (cls||[]).map(fromSB);
    S.VIS = (vis||[]).map(visFromSB);
    S.clientesLidos = true;

    // Migração de status legado: "Ajustes de viabilidade" → "Em Proposta"
    const legacyClients = S.DB.filter(c => c.status === 'Ajustes de viabilidade');
    if(legacyClients.length > 0) {
      legacyClients.forEach(c => { c.status = 'Em Proposta'; });
      Promise.all(legacyClients.map(c =>
        tabelaClientes().update({ status: 'Em Proposta' }).eq('id', c.id)
      )).catch(() => {});
    }

  } catch(e) {
    S.sbOnline = false;
    console.error('initData:', e.message || e);
    showToast('Erro ao carregar dados. Verifique a conexão.', 'error');
  }
  renderAll(); renderDash(); renderVisitas(); renderDests(); renderCliSel(); redesenharCaixa();
  pintarMercado(); abrirPrimeiro();
  carregarLembretes();
  await loadImoveis();
  if(S.activeClient) renderMatches(S.activeClient);
  atualizarIndicador();
  clearInterval(window._sbStatusInterval);
  window._sbStatusInterval = setInterval(async () => {
    try {
      const r = await fetch(`${SB_URL}/rest/v1/clientes?limit=1`, {
        headers:{'apikey':SB_KEY,'Authorization':'Bearer '+(S._sbSession?.access_token||SB_KEY)}
      });
      S.sbOnline = r.ok;
    } catch(e) { S.sbOnline = false; }
    atualizarIndicador();
  }, 15000);
}

// ======= DESENHO EM PARTES =======
// Desenhar milhares de linhas de uma vez trava a tela: mostra 200 e o botão traz mais.
// Busca, filtros, painel e exportações continuam usando a lista inteira.
const PASSO = 200;
function limite() {
  const chave = JSON.stringify([S.curLayout, S.searchQ, S.filterStatus, ...['fa-status','fa-classif','fa-prio'].map(i => document.getElementById(i)?.value)]);
  if(chave !== S.chaveLista) { S.chaveLista = chave; S.limiteLista = PASSO; }
  return S.limiteLista;
}
const botaoMais = (total, lim) => total > lim ? `<button class="mais-clientes" style="margin:10px auto;display:block;padding:8px 16px;cursor:pointer" onclick="event.stopPropagation();maisClientes()">Mostrar mais (${total - lim} restantes)</button>` : '';
export function maisClientes() { S.limiteLista = limite() + PASSO; renderAll(); }

// ======= RENDER A (TABLE) =======
export function renderA(){
  const rows=getRows();
  document.getElementById('fa-count').textContent=`${rows.length} cliente(s)`;
  const lim=limite();
  document.getElementById('fa-tbody').innerHTML=rows.slice(0,lim).map(raw=>{
    const c=escObj(raw);
    const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),cl=calcClassif(c,sc),pr=calcPrio(c,d),ga=calcGarg(d);
    const scc=sc2c(sc),wl=buildWA(raw.telefone);
    return`<tr>
      <td style="font-weight:600;color:var(--text)">${c.nome}</td>
      <td><div style="font-family:monospace;font-size:11px;color:var(--text2)">${c.telefone||'—'}</div>${wl?`<a class="wa" href="${wl}" target="_blank">💬 WA</a>`:''}</td>
      <td class="td-trunc" title="${c.imovelAtual||''}">${c.imovelAtual||'—'}</td>
      <td style="font-size:11px;color:var(--text2)">${c.origem||'—'}</td>
      <td><span class="badge ${bSt(c.status)}">${c.status||'—'}</span></td>
      <td><span class="badge ${bCl(cl)}">${cl}</span></td>
      <td><span class="badge ${bPr(pr)}">${pr}</span></td>
      <td><div class="score-wrap"><span class="score-n" style="color:${scc}">${sc}</span><div class="score-bar"><div class="score-fill" style="width:${sc}%;background:${scc}"></div></div></div></td>
      <td style="text-align:center;color:${d>=15?'var(--red)':'var(--text2)'};font-weight:${d>=15?600:400}">${d}</td>
      <td><span class="badge ${bGr(ga)}">${ga}</span></td>
      <td><span class="badge ${bPot(c.potencial)}">${c.potencial||'—'}</span></td>
      <td style="font-size:11px;color:var(--text2)">${c.momento||'—'}</td>
      <td style="font-size:11px;color:var(--gold)">${c.local||'—'}</td>
      <td style="text-align:center"><button onclick="showNotaPopup('${c.id}')" style="background:none;border:none;cursor:pointer;font-size:15px;padding:2px 4px;line-height:1;border-radius:4px;transition:transform .15s" title="${(c.obs&&c.obs.trim())?'Ver nota':'Sem nota — clique para editar'}" onmouseover="this.style.transform='scale(1.3)'" onmouseout="this.style.transform=''">${(c.obs&&c.obs.trim())?'🟢':'🔴'}</button></td>
      <td><div style="display:flex;gap:4px"><button class="act-btn" onclick="abrirFicha('${c.id}')" title="Ficha e lembretes" aria-label="Abrir a ficha e os lembretes">⏰</button><button class="act-btn" onclick="openModal('${c.id}')">✏️</button><button class="del-btn" onclick="deleteClient('${c.id}')">🗑</button></div></td>
    </tr>`;
  }).join('') + (rows.length>lim?`<tr><td colspan="15">${botaoMais(rows.length,lim)}</td></tr>`:'');
}

// ======= RENDER B (KANBAN) =======
export function renderB(){
  const COLS=[
    {key:'Novo Lead',label:'NOVO LEAD',cls:'col-nl'},
    {key:'Em Atendimento',label:'ATENDIMENTO',cls:'col-ea'},
    {key:'Em Proposta',label:'EM PROPOSTA',cls:'col-ep'},
    {key:'Venda Fechada',label:'FECHADO',cls:'col-vf'},
  ];
  const rows=getRows();
  const lim=limite();
  document.getElementById('fb-board').innerHTML=COLS.map(col=>{
    const cards=rows.filter(c=>c.status===col.key);
    return`<div class="col ${col.cls}">
      <div class="col-hd"><div class="col-title">${col.label}</div><div class="col-cnt">${cards.length}</div></div>
      <div class="col-body">${cards.slice(0,lim).map(raw=>{
        const c=escObj(raw);
        const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),cl=calcClassif(c,sc),pr=calcPrio(c,d);
        const scc=sc2c(sc),wl=buildWA(raw.telefone);
        const clCls={'🔥 Muito quente':'b-mquente','🔥 Quente':'b-quente','🟡 Morno':'b-morno','❄️ Frio':'b-frio'}[cl]||'';
        const prCls={'🔥 Atacar agora':'b-atacar','🟡 Acompanhar':'b-acomp'}[pr]||'';
        return`<div class="kcard" onclick="openModal('${c.id}')">
          <div class="kcard-name">${c.nome}</div>
          <div class="kcard-imovel">🏠 ${c.imovelAtual||'—'} · 📍${c.local||'—'}</div>
          <div class="kcard-tags">
            ${clCls?`<span class="badge ${clCls}" style="font-size:10px">${cl}</span>`:''}
            ${prCls?`<span class="badge ${prCls}" style="font-size:10px">${pr}</span>`:''}
          </div>
          <div class="kcard-footer">
            <div class="kcard-score"><div class="kdot" style="background:${scc}"></div><span class="kscore" style="color:${scc}">${sc}</span><span class="kdays" style="background:${d>=15?'#7f1d1d20':'#064e3b20'};color:${d>=15?'var(--red)':'var(--green)'}">${d}d</span></div>
            <div style="display:flex;align-items:center;gap:4px">
              ${wl?`<a class="wa-pill" href="${wl}" target="_blank" style="font-size:10px;padding:3px 7px" onclick="event.stopPropagation()">💬 WA</a>`:''}
              <button class="kcard-del" onclick="event.stopPropagation();abrirFicha('${c.id}')" title="Ficha e lembretes" aria-label="Abrir a ficha e os lembretes">⏰</button>
              <button class="kcard-del" onclick="event.stopPropagation();deleteClient('${c.id}')" title="Deletar cliente">🗑️</button>
            </div>
          </div>
        </div>`;
      }).join('')}${botaoMais(cards.length,lim)}</div>
    </div>`;
  }).join('');
}

// ======= RENDER C (LISTA+PAINEL) =======
export function renderC(){
  const rows=getRows();
  document.getElementById('fc-count').textContent=rows.length;
  const body=document.getElementById('fc-list');
  if(!rows.length){body.innerHTML='<div style="padding:30px;text-align:center;color:var(--text3);font-size:13px">Nenhum cliente</div>';return;}
  const lim=limite();
  body.innerHTML=rows.slice(0,lim).map(raw=>{
    const c=escObj(raw);
    const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),cl=calcClassif(c,sc),pr=calcPrio(c,d);
    const scc=sc2c(sc),av=avClr(raw.nome);
    const clMap={'🔥 Muito quente':'ltag b-mquente','🔥 Quente':'ltag b-quente','🟡 Morno':'ltag b-morno','❄️ Frio':'ltag b-frio','🟢 Fechado':'ltag b-fechado','⚫ Perdido':'ltag b-perdido'};
    return`<div class="litem${S.activeClient===c.id?' sel':''}" onclick="selectClient('${c.id}')">
      <div class="lav" style="background:${av}20;color:${av}">${esc(initials(raw.nome))}</div>
      <div class="litem-main">
        <div class="litem-name">${c.nome}</div>
        <div class="litem-sub">🏠 ${c.imovelAtual||'—'} · 📍${c.local||'—'}</div>
        <div class="litem-tags">
          <span class="${clMap[cl]||'ltag b-frio'}">${cl}</span>
          ${pr.includes('Atacar')?'<span class="ltag b-atacar">⚡ Atacar</span>':''}
        </div>
      </div>
      <div class="litem-right">
        <div class="score-circle" style="color:${scc};border-color:${scc}50;background:${scc}12">${sc}</div>
        <div class="days-lbl" style="color:${d>=15?'var(--red)':'var(--text3)'}">${d}d</div>
        <button class="litem-del" onclick="event.stopPropagation();deleteClient('${c.id}')" title="Deletar cliente">🗑️</button>
      </div>
    </div>`;
  }).join('') + botaoMais(rows.length,lim);
}

export function renderAll(){
  if(S.curLayout==='a')renderA();
  else if(S.curLayout==='b')renderB();
  else renderC();
}

// ======= DETAIL =======
export function selectClient(id){
  S.activeClient=id; renderC();
  const raw=S.DB.find(x=>x.id===id); if(!raw)return;
  const c=escObj(raw);
  const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),cl=calcClassif(c,sc),pr=calcPrio(c,d),ga=calcGarg(d);
  const scc=sc2c(sc),av=avClr(raw.nome),wl=buildWA(raw.telefone);
  const chipH=(arr,col)=>arr.length?arr.map(v=>`<span class="ichip" style="background:${col}18;color:${col};border:1px solid ${col}30">${v}</span>`).join(''):'<span style="color:var(--text3);font-size:11px">Nenhum</span>';
  document.getElementById('detail-content').innerHTML=`
    <div class="detail-wrap">
      <div class="detail-hero">
        <div class="detail-av" style="background:${av}20;color:${av}">${esc(initials(raw.nome))}</div>
        <div style="flex:1;min-width:0">
          <div class="detail-name">${c.nome}</div>
          <div class="detail-meta">
            <span class="dmeta">📞 ${c.telefone||'—'}</span>
            ${c.email?`<span class="dmeta">✉️ ${c.email}</span>`:''}
            ${c.nascimento?`<span class="dmeta">🎂 ${textoNascimento(c.nascimento)}</span>`:''}
            <span class="dmeta">📍 ${c.local||'—'}</span>
            <span class="dmeta">🕐 ${d}d sem atualizar</span>
            ${c.origem?`<span class="dmeta">🔗 ${c.origem}</span>`:''}
            <span class="dmeta">🌎 ${mercadoDe(raw)}</span>
          </div>
          <div class="detail-badges">
            <span class="dbadge ${bSt(c.status)}">${c.status||'—'}</span>
            <span class="dbadge ${bCl(cl)}">${cl}</span>
            <span class="dbadge ${bPr(pr)}">${pr}</span>
          </div>
          <div class="detail-btns">
            ${S.layoutAntes&&window.innerWidth>700?`<button class="dbt" onclick="goTo('clientes')">← Voltar para a lista</button>`:''}
            ${wl?`<a href="${wl}" target="_blank" class="dbt dbt-wa">💬 WhatsApp</a>`:''}
            ${c.email?`<button class="dbt" style="color:var(--blue);border-color:#1e3a5f" onclick="em2Para('${c.id}')">✉️ Enviar e-mail</button>`:''}
            <button class="dbt" onclick="openModal('${c.id}')">✏️ Editar</button>
            <button class="dbt dbt-del" onclick="deleteClient('${c.id}')">🗑️ Deletar Cliente</button>
          </div>
        </div>
      </div>
      <div class="score-block">
        <div><div style="font-size:10px;color:var(--text3);text-transform:uppercase;letter-spacing:.5px;margin-bottom:3px">Score</div><div class="score-big" style="color:${scc}">${sc}</div></div>
        <div class="score-right">
          <div class="score-lbl">${cl} · ${pr}</div>
          <div class="score-track"><div class="score-fill-big" style="width:${sc}%;background:${scc}"></div></div>
          <div class="score-sub">Gargalo: <span style="color:${d>=15?'var(--red)':'var(--green)'}">${ga}</span> · Potencial: ${c.potencial||'—'}</div>
        </div>
      </div>
      <div class="info-grid">
        <div class="icard"><div class="ilbl">Imóvel Origem</div><div class="ival">${c.imovelOrigem||'—'}</div></div>
        <div class="icard"><div class="ilbl">Imóvel Atual</div><div class="ival accent">${c.imovelAtual||'—'}</div></div>
        <div class="icard"><div class="ilbl">Momento de Compra</div><div class="ival">${c.momento||'—'}</div></div>
        <div class="icard"><div class="ilbl">Decisor Real</div><div class="ival">${c.decisor||'—'}</div></div>
        <div class="icard"><div class="ilbl">Motivo</div><div class="ival">${c.motivo||'—'}</div></div>
        <div class="icard"><div class="ilbl">Objeção</div><div class="ival">${c.objecao||'—'}</div></div>
        <div class="icard"><div class="ilbl">Sinais de Interesse</div><div class="chips-row">${chipH(c.sinais||[],'#60a5fa')}</div></div>
        <div class="icard"><div class="ilbl">Nível de Contato</div><div class="chips-row">${chipH(c.contatos||[],'#34d399')}</div></div>
      </div>
      <div class="nota-section-title procura-tit">🔎 O que procura</div>
      <div class="info-grid" id="procura-${c.id}">
        <div class="icard"><div class="ilbl">Tipo</div><div class="ival">${(c.procuraTipos||[]).join(', ')||'—'}</div></div>
        <div class="icard"><div class="ilbl">Valor</div><div class="ival accent">${textoValor(raw)||'—'}</div></div>
        <div class="icard"><div class="ilbl">Dormitórios</div><div class="ival">${textoDorms(raw)||'—'}</div></div>
        <div class="icard"><div class="ilbl">Região</div><div class="ival">${c.procuraRegiao||c.local||'—'}</div></div>
      </div>
      ${c.obs?`<div class="obs-card"><div class="obs-lbl">💡 Observação Estratégica</div><div class="obs-txt">"${c.obs}"</div></div>`:''}
      ${!raw.userId||raw.userId===S.currentUser?.id?`<div class="nota-section"><div class="nota-section-title">🤝 Propostas</div>${formProposta(c.id)}</div>
      <div class="nota-section"><div class="nota-section-title">⏰ Lembretes</div>${formLembrete(c.id)}</div>
      <div class="nota-section"><div class="nota-section-title">💬 Conversas</div><div id="conversas-${c.id}"></div></div>`:''}
      <div class="nota-section">
        <div class="nota-section-title">📝 Notas Rápidas</div>
        <div class="nota-input-wrap">
          <textarea class="nota-textarea" id="nota-input-${c.id}" data-client-id="${c.id}" placeholder="Anotação rápida... (Ctrl+Enter para salvar)"></textarea>
          <button class="nota-save-btn" onclick="addNote('${c.id}')">Salvar</button>
        </div>
        <div id="nota-list-${c.id}"></div>
      </div>
      <div class="match-section">
        <div class="match-header">
          <div class="match-title">🎯 Imóveis Compatíveis</div>
          <span class="match-badge" id="match-badge-${c.id}">0</span>
        </div>
        <div class="match-list" id="match-list-${c.id}"></div>
      </div>
      <div class="hist-section">
        <div class="hist-header">
          <div class="hist-title">📋 Histórico de Interações</div>
          <button class="hist-add-btn" onclick="toggleHistForm('${c.id}')">＋ Registrar</button>
        </div>
        <div class="hist-form" id="hist-form-${c.id}">
          <div class="hist-type-row">
            ${HIST_TYPES.map(t=>`<button class="hist-type-btn${t.key==='ligacao'?' sel':''}" data-type="${t.key}" onclick="selectHistType('${t.key}')">${t.label}</button>`).join('')}
          </div>
          <textarea class="hist-note-input" id="hist-note-${c.id}" placeholder="Observação (opcional)..." rows="2"></textarea>
          <div class="hist-form-btns">
            <button class="hist-form-cancel" onclick="toggleHistForm('${c.id}')">Cancelar</button>
            <button class="hist-form-save" onclick="addInteraction('${c.id}')">✓ Salvar</button>
          </div>
        </div>
        <div class="hist-timeline" id="hist-list-${c.id}"></div>
      </div>
    </div>`;
  abrirPropostas(c.id);renderLembretesDoCliente(c.id);atualizarLembretes();
  renderConversasDoCliente(c.id);
  renderNotes(c.id);
  renderInteractions(c.id);
  renderMatches(c.id);
  if(window.innerWidth<=700) document.getElementById('detail-pane').classList.add('open');
}

// de qualquer tela para a ficha do cliente
export function abrirFicha(id){
  if(!S.DB.some(c=>c.id===id)){showToast('Não achei este cliente.','error');return;}
  goTo('clientes');
  if(S.curLayout!=='c'){const era=S.curLayout;setLayout('c',false);S.layoutAntes=era;}
  selectClient(id);
}

export function closeDetail(){document.getElementById('detail-pane').classList.remove('open');S.activeClient=null;if(S.layoutAntes)setLayout(S.layoutAntes);}

export async function deleteClient(id){
  const c = S.DB.find(x=>x.id===id);
  showConfirm(
    'Excluir cliente?',
    `Tem certeza que deseja excluir "${c?c.nome:'este cliente'}"? Vai para a Lixeira, onde dá para restaurar por 30 dias.`,
    '👤',
    async () => {
      const delErr = await sbDeleteClient(id);
      if(delErr) { showToast('❌ Não foi excluído: '+delErr.message,'error',5000); return; }
      S.DB=S.DB.filter(c=>c.id!==id); S.LEMBRETES=S.LEMBRETES.filter(l=>l.cliente_id!==id); S.activeClient=null;
      document.getElementById('detail-content').innerHTML='<div class="empty-detail"><div style="font-size:36px">🗑</div><div>Removido</div></div>';
      if(window.innerWidth<=700) closeDetail();
      renderAll(); renderDash(); renderDests(); renderCliSel();
      showToast('Cliente deletado ✅','success');
    }
  );
}

// ======= FILTERS =======
export function setChipFilter(el,val){document.querySelectorAll('.fchip').forEach(c=>c.classList.remove('on'));el.classList.add('on');S.filterStatus=val;renderAll();}
export function onSearch(){S.searchQ=(document.getElementById('global-search').value||'').toLowerCase();renderAll();}
export function clearFilters(){['fa-status','fa-classif','fa-prio'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='';});renderAll();}


// ======= MODAL =======
// origem gravada por um agente pode nao estar na lista: entra como opcao, para nao se perder ao salvar
function porOrigemNoCampo(o){const s=document.getElementById('f-origem');s.querySelectorAll('[data-extra]').forEach(x=>x.remove());s.value=o;if(o&&s.value!==o){const x=new Option(o,o);x.dataset.extra='1';s.add(x);s.value=o;}}
export function openModal(id){
  S.editId=id||null; S.idClienteNovo=crypto.randomUUID(); S.tentouCliente=S.relerCliente=null; S.conversaPendente=null; document.getElementById('f-repetido').hidden=true;
  document.getElementById('modal-title').textContent=id?'Editar Cliente':'Novo Cliente';
  ['f-data','f-nome','f-tel','f-email','f-nasc','f-imorig','f-imatual','f-obs','f-pvmin','f-pvmax','f-pdmin','f-pdmax','f-pregiao'].forEach(i=>{const el=document.getElementById(i);if(el)el.value='';});
  ['f-origem','f-status','f-pot','f-momento','f-motivo','f-objecao','f-decisor'].forEach(i=>document.getElementById(i).value='');
  porOrigemNoCampo('');document.getElementById('f-mercado').value=mercadoPadrao();mercadoPeloCanal('');
  document.querySelectorAll('#g-sinal .chip,#g-contato .chip,#g-procura .chip').forEach(ch=>{ch.classList.remove('on');ch.classList.add('off');});
  document.querySelectorAll('.lchip').forEach(ch=>ch.classList.remove('on'));
  document.getElementById('local-outro').value='';document.getElementById('local-outro').classList.remove('show');
  document.getElementById('wa-prev').innerHTML='';
  ['cv-score','cv-class','cv-prio','cv-garg'].forEach(i=>document.getElementById(i).textContent='—');
  if(id){
    const c=S.antesCliente=S.DB.find(x=>x.id===id);
    if(c){
      document.getElementById('f-data').value=c.data||'';document.getElementById('f-nome').value=c.nome||'';
      document.getElementById('f-tel').value=c.telefone||'';document.getElementById('f-email').value=c.email||'';document.getElementById('f-nasc').value=textoNascimento(c.nascimento);
      document.getElementById('f-imorig').value=c.imovelOrigem||'';document.getElementById('f-imatual').value=c.imovelAtual||'';
      document.getElementById('f-obs').value=c.obs||'';porOrigemNoCampo(c.origem||'');document.getElementById('f-mercado').value=mercadoDe(c);mercadoPeloCanal(c.origem);
      document.getElementById('f-status').value=c.status||'';document.getElementById('f-pot').value=c.potencial||'';
      document.getElementById('f-momento').value=c.momento||'';document.getElementById('f-motivo').value=c.motivo||'';
      document.getElementById('f-objecao').value=c.objecao||'';document.getElementById('f-decisor').value=c.decisor||'';
      (c.sinais||[]).forEach(v=>{const ch=document.querySelector(`#g-sinal [data-v="${CSS.escape(v)}"]`);if(ch){ch.classList.add('on');ch.classList.remove('off');}});
      (c.contatos||[]).forEach(v=>{const ch=document.querySelector(`#g-contato [data-v="${CSS.escape(v)}"]`);if(ch){ch.classList.add('on');ch.classList.remove('off');}});
      (c.procuraTipos||[]).forEach(v=>{const ch=document.querySelector(`#g-procura [data-v="${CSS.escape(v)}"]`);if(ch){ch.classList.add('on');ch.classList.remove('off');}});
      document.getElementById('f-pvmin').value=c.procuraValorMin==null?'':valorBR(c.procuraValorMin);document.getElementById('f-pvmax').value=c.procuraValorMax==null?'':valorBR(c.procuraValorMax);
      document.getElementById('f-pdmin').value=c.procuraDormsMin??'';document.getElementById('f-pdmax').value=c.procuraDormsMax??'';document.getElementById('f-pregiao').value=c.procuraRegiao||'';
      const lc=document.querySelector(`.lchip[data-v="${CSS.escape(c.local||'')}"]`);
      if(lc)lc.classList.add('on');
      else if(c.local){document.querySelector('.lchip[data-v="__outro__"]').classList.add('on');document.getElementById('local-outro').value=c.local;document.getElementById('local-outro').classList.add('show');}
      waPreview();computeAll();
    }
  }
  document.getElementById('modal-overlay').classList.add('open');
  guardarFicha('modal-overlay');
}

// desistiu depois de uma tentativa sem resposta: le como ficou no banco
async function relerCliente(id){
  const {data,error}=await tabelaClientes().select('*').eq('id',id),l=(data||[]).find(x=>x.id===id); if(error||!l) return;
  const c=fromSB(l); S.DB=S.DB.some(x=>x.id===id)?S.DB.map(x=>x.id===id?c:x):[...S.DB,c]; renderAll();renderDash();renderDests();renderCliSel();
}
export function closeModal(){if(S.relerCliente)relerCliente(S.relerCliente);S.relerCliente=null;esquecerPergunta();document.getElementById('modal-overlay').classList.remove('open');S.editId=null;S.conversaPendente=null;}
export function togChip(el){el.classList.toggle('on');el.classList.toggle('off');computeAll();}
export function togLocal(el){document.querySelectorAll('.lchip').forEach(c=>c.classList.remove('on'));el.classList.add('on');el.dataset.v==='__outro__'?document.getElementById('local-outro').classList.add('show'):document.getElementById('local-outro').classList.remove('show');computeAll();}
export function getChips(gid){return Array.from(document.querySelectorAll(`#${gid} .chip.on`)).map(c=>c.dataset.v);}
export function getLocal(){const s=document.querySelector('.lchip.on');return s?(s.dataset.v==='__outro__'?document.getElementById('local-outro').value:s.dataset.v):'';}
export function waPreview(){const t=document.getElementById('f-tel').value,wl=buildWA(t),el=document.getElementById('wa-prev');if(wl)el.innerHTML=`<a href="${wl}" target="_blank" style="color:#22c55e">💬 ${wl}</a>`;else if(t&&t.replace(/[^0-9]/g,'').length>3)el.textContent='⚠️ Número inválido';else el.textContent='';}
export function computeAll(){
  const si=getChips('g-sinal'),ct=getChips('g-contato');
  let d=0;if(S.editId){const o=S.DB.find(x=>x.id===S.editId);if(o)d=getDias(o);}
  const c={status:document.getElementById('f-status').value,potencial:document.getElementById('f-pot').value,momento:document.getElementById('f-momento').value,motivo:document.getElementById('f-motivo').value,objecao:document.getElementById('f-objecao').value,decisor:document.getElementById('f-decisor').value,sinais:si,contatos:ct,diasSemAtualiz:d};
  const sc=calcScore(c),cl=calcClassif(c,sc),pr=calcPrio(c,d),ga=calcGarg(d);
  document.getElementById('cv-score').textContent=sc;document.getElementById('cv-class').textContent=cl;document.getElementById('cv-prio').textContent=pr;document.getElementById('cv-garg').textContent=ga;
}

// aniversario e perfil do que procura, como estao na ficha. null = algum campo nao deu para entender (ja avisou)
function lerProcura(){
  const v=i=>document.getElementById(i).value.trim(),erro=(i,m)=>{showToast(m,'error',5000);document.getElementById(i).focus();return null;},r={};
  r.nascimento=lerNascimento(v('f-nasc'));if(r.nascimento===undefined)return erro('f-nasc','Não entendi o aniversário. Escreva dia e mês, com ou sem o ano: 15/03 ou 15/03/1980');
  for(const [i,k] of [['f-pvmin','procuraValorMin'],['f-pvmax','procuraValorMax']]){const n=valorDigitado(v(i));if(n===undefined)return erro(i,'Não entendi o valor. Escreva só o número, por exemplo 850.000 ou 1,5 milhão');r[k]=n;}
  for(const [i,k] of [['f-pdmin','procuraDormsMin'],['f-pdmax','procuraDormsMax']]){if(!/^\d{0,2}$/.test(v(i)))return erro(i,'Dormitórios: escreva só o número, por exemplo 3');r[k]=v(i)?Number(v(i)):null;}
  for(const [a,b] of [['procuraValorMin','procuraValorMax'],['procuraDormsMin','procuraDormsMax']])if(r[a]!=null&&r[b]!=null&&r[a]>r[b])[r[a],r[b]]=[r[b],r[a]];
  // tipo que esta no banco e nao na lista da tela nao se perde ao salvar
  const antigos=((S.DB.find(x=>x.id===S.editId)||{}).procuraTipos||[]).filter(t=>!TIPOS.includes(t));
  return {...r,procuraTipos:[...getChips('g-procura'),...antigos],procuraRegiao:v('f-pregiao')};
}

export async function saveClient(mesmoRepetido){
  if(S.salvandoCliente) return;   // dois toques no Salvar nao criam dois clientes
  const procura=lerProcura(); if(!procura) return;
  if(mesmoRepetido!==true&&perguntarRepetido()) return;
  S.salvandoCliente=true;
  travarFicha('modal-overlay',true);
  let depois;
  try { depois=await gravarFicha(procura); } finally { S.salvandoCliente=false; travarFicha('modal-overlay',false); }
  if(depois) await depois();
}
async function gravarFicha(procura){
  const conversa=S.conversaPendente,antes=S.editId?S.antesCliente:null;
  let nome=document.getElementById('f-nome').value.trim();
  if(!nome) nome = 'Lead sem nome';
  const now=new Date().toISOString();
  const data={id:S.editId||S.idClienteNovo,userId:antes?.userId||S.currentUser?.id||null,data:document.getElementById('f-data').value,nome,telefone:document.getElementById('f-tel').value.trim(),email:document.getElementById('f-email').value.trim(),origem:document.getElementById('f-origem').value,mercado:document.getElementById('f-mercado').value,imovelOrigem:document.getElementById('f-imorig').value.trim(),imovelAtual:document.getElementById('f-imatual').value.trim(),status:document.getElementById('f-status').value,potencial:document.getElementById('f-pot').value,momento:document.getElementById('f-momento').value,motivo:document.getElementById('f-motivo').value,objecao:document.getElementById('f-objecao').value,decisor:document.getElementById('f-decisor').value,sinais:getChips('g-sinal'),contatos:getChips('g-contato'),local:getLocal(),obs:document.getElementById('f-obs').value.trim(),...procura,lastEdit:now,createdAt:S.editId?(S.DB.find(x=>x.id===S.editId)||{}).createdAt||now:now};
  const saveErr=await sbSaveClient(data,antes);
  if(!saveErr) S.relerCliente=null;
  if(saveErr){ showToast('❌ Erro ao salvar: '+saveErr.message,'error'); return; }
  S.DB=S.DB.some(c=>c.id===data.id)?S.DB.map(c=>c.id===data.id?data:c):[...S.DB,data];
  closeModal();renderAll();renderDash();renderDests();renderCliSel();redesenharCaixa();
  if(S.curLayout==='c') selectClient(data.id);
  if(conversa) return async()=>{   // ja com a ficha destravada
    if(!await juntarConversa(conversa,data.id)) showToast('Cliente salvo, mas a conversa não foi junta. Em Conversas, use "Juntar a um cliente".','error',7000);
  };
  showToast((antes?'Atualizado!':'Cliente salvo!')+(noMercado(data)?'':` Está em ${data.mercado}: mude a chave do topo para ver.`),'success');
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { escolherMercado, maisClientes, buscarTodos, fromSB, toSB, sbSaveClient, sbDeleteClient, showNotaPopup, closeNotaPopup, irParaClientesAtivos, irParaClientes, atualizarIndicador, initData, renderA, renderB, renderC, renderAll, selectClient, closeDetail, deleteClient, setChipFilter, onSearch, clearFilters, openModal, closeModal, togChip, togLocal, getChips, getLocal, waPreview, computeAll, saveClient, abrirFicha });
