// Sala: conversas do 47 e do Instagram no painel (numeros, resumos e ligacao com o cliente). Nao le o texto das mensagens.
import { S } from './estado.js';
import { _sb } from './config.js';
import { esc, semAcento, showToast } from './utilidades.js';
import { tabelaConversas, tabelaMensagens, tabelaPareceres, tabelaResumos } from './tabelas.js';
import { doMercado, noMercado } from './mercado.js';
import { numeros, porOrigem, duracao, PERIODO_DIAS } from './numeros.js';

const MOSTRAR = 30;
const vazio = t => `<div style="color:var(--text3);font-size:13px;padding:20px;text-align:center">${t}</div>`;

// em paginas: o Supabase devolve no maximo 1000 linhas por vez
async function lerTudo(montar) {
  let linhas = [];
  for (;;) {
    const { data, error } = await montar().range(linhas.length, linhas.length + 999);
    if (error) throw error;
    if (!data || !data.length) return linhas;
    linhas = linhas.concat(data);
  }
}

let pedido = 0;
let mostrando = MOSTRAR;
export async function renderConversas() {
  const elNum = document.getElementById('dash-numeros'), elLista = document.getElementById('dash-conversas');
  if (!elNum || !elLista) return;
  const meu = ++pedido, eu = S.currentUser?.id;
  const desde = new Date(Date.now() - PERIODO_DIAS * 86400000).toISOString();
  let conversas, mensagens, resumos = [], semResumos = false;
  try {
    [conversas, mensagens] = await Promise.all([
      lerTudo(() => tabelaConversas().select('id,user_id,canal,cliente_id,contato_nome,ultima_mensagem_em,mercado,recusada_em').eq('user_id', eu).order('ultima_mensagem_em', { ascending: false, nullsFirst: false }).order('id')),
      lerTudo(() => tabelaMensagens().select('conversa_id,user_id,direcao,enviada_em').eq('user_id', eu).gte('enviada_em', desde).order('enviada_em').order('id')),
    ]);
  } catch (e) {
    console.error('renderConversas:', e.message);
    if (meu === pedido) { elNum.innerHTML = ''; elLista.innerHTML = vazio('Não consegui ler as conversas. Reabra o painel.'); }
    return;
  }
  // os resumos dependem da migracao no banco; sem ela o resto do painel continua
  try { resumos = await lerTudo(() => tabelaResumos().select('conversa_id,resumo,qualificado').order('conversa_id')); }
  catch (e) { console.error('resumos:', e.message); semResumos = true; }
  let pareceres = [];
  try { pareceres = await lerTudo(() => tabelaPareceres().select('conversa_id,resumo,cara_de_cliente').order('conversa_id')); } catch (e) { console.error('pareceres:', e.message); }
  if (meu !== pedido) return;

  // o admin le tudo; o painel e do proprio usuario
  const minhas = doMercado(conversas.filter(c => !eu || !c.user_id || c.user_id === eu));
  const porCliente = new Map(S.DB.map(c => [c.id, c]));
  const ids = new Set(minhas.map(c => c.id));
  const n = numeros({ mensagens: mensagens.filter(m => ids.has(m.conversa_id)), resumos, visitas: S.VIS.filter(v => (!eu || !v.userId || v.userId === eu) && noMercado(porCliente.get(v.clienteId))) });
  elNum.innerHTML = [
    ['Conversas', n.conversas],
    ['Atendidas', n.taxa == null ? '—' : n.taxa + '%'],
    ['1ª resposta (mediana)', duracao(n.primeiraResposta)],
    ['Fora do horário', n.fora],
    ['Qualificados', semResumos ? '—' : n.qualificados],
    ['Visitas', n.visitas],
  ].map(([l, v]) => `<div class="stat-card stat-gold"><div class="stat-val">${esc(String(v))}</div><div class="stat-lbl">${l}</div></div>`).join('');
  document.getElementById('dash-origens').innerHTML = porOrigem(doMercado(S.DB).filter(c => !eu || !c.userId || c.userId === eu))
    .map(([o, q]) => `<div class="conv-item"><div class="conv-val">${q}</div><div class="conv-lbl">${esc(o)}</div></div>`).join('');

  const porId = new Map(resumos.map(r => [r.conversa_id, r])), opiniao = new Map(pareceres.map(p => [p.conversa_id, p]));
  const todas = minhas.filter(c => !c.recusada_em && (porId.has(c.id) || !c.cliente_id)).sort((a, b) => !!a.cliente_id - !!b.cliente_id);   // sem cliente primeiro
  // o painel se redesenha sozinho: guarda o que o corretor estava digitando
  const digitado = new Map([...elLista.querySelectorAll('.conversa-busca')].filter(i => i.value || i === document.activeElement)
    .map(i => [i.closest('.conversa-item').dataset.id, { texto: i.value, foco: i === document.activeElement, ini: i.selectionStart, fim: i.selectionEnd }]));
  // quem esta com texto digitado fica na tela mesmo que conversas novas o empurrem para fora das visiveis
  const lista = todas.filter((c, k) => k < mostrando || digitado.has(c.id));
  if (!lista.length) { elLista.innerHTML = vazio('Nenhuma conversa esperando'); return; }
  elLista.innerHTML = lista.map(c => {
    const r = porId.get(c.id), cli = porCliente.get(c.cliente_id);
    return `<div class="ait conversa-item" data-id="${esc(c.id)}"><div class="ait-info"><div class="ait-name">${esc(cli?.nome || c.contato_nome || 'Sem nome')} · ${esc(c.canal)}${r?.qualificado ? ' · ✅ qualificado' : ''}${!c.cliente_id && opiniao.get(c.id)?.cara_de_cliente ? ' · tem cara de cliente' : ''}</div>
      <div class="ait-sub" style="white-space:pre-wrap">${esc((c.cliente_id ? r?.resumo || opiniao.get(c.id)?.resumo : opiniao.get(c.id)?.resumo || r?.resumo) || 'Sem resumo ainda')}</div>
      ${c.cliente_id ? '' : '<input class="conversa-busca" placeholder="Ligar a um cliente: nome ou telefone" style="width:100%;margin-top:6px"><div class="conversa-achados"></div>'}</div></div>`;
  }).join('') + (todas.length > lista.length ? `<button class="exp-btn blue conversa-mais">Mostrar mais (${todas.length - lista.length})</button>` : '');
  const mais = elLista.querySelector('.conversa-mais');
  if (mais) mais.onclick = () => { mostrando += MOSTRAR; renderConversas(); };
  elLista.querySelectorAll('.conversa-busca').forEach(campo => campo.oninput = () => {
    const item = campo.closest('.conversa-item'), alvo = item.querySelector('.conversa-achados');
    const q = semAcento(campo.value.trim()), dig = campo.value.replace(/\D/g, '');
    const achados = q.length < 3 ? [] : S.DB.filter(c => (!eu || !c.userId || c.userId === eu) &&
      (semAcento(c.nome).includes(q) || (dig.length >= 4 && String(c.telefone || '').replace(/\D/g, '').includes(dig)))).slice(0, 5);
    alvo.innerHTML = achados.map(c => `<button class="exp-btn blue conversa-ligar" data-cliente="${esc(c.id)}">${esc(c.nome)} · ${esc(c.telefone || '')}</button>`).join('');
    alvo.querySelectorAll('.conversa-ligar').forEach(b => b.onclick = async () => {
      alvo.querySelectorAll('button').forEach(x => x.disabled = true);
      const { error } = await _sb.rpc('vincular_cliente', { p_conversa_id: item.dataset.id, p_cliente_id: b.dataset.cliente });
      if (error) { console.error('vincular_cliente:', error.message); alvo.querySelectorAll('button').forEach(x => x.disabled = false); showToast('❌ Não consegui ligar a conversa.', 'error'); return; }
      showToast('Conversa ligada ao cliente ✅', 'success'); renderConversas();
    });
  });
  elLista.querySelectorAll('.conversa-busca').forEach(campo => {
    const antes = digitado.get(campo.closest('.conversa-item').dataset.id);
    if (!antes) return;
    campo.value = antes.texto; campo.oninput();
    if (antes.foco) { campo.focus(); campo.setSelectionRange(antes.ini, antes.fim); }
  });
}
