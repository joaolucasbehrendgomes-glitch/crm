// Sala: caixa de conversas do WhatsApp e do Instagram. Mostra as mensagens e o corretor decide: vira cliente, junta a um que ja existe, ou recusa.
// O agente nunca cria cliente: o banco recusa. Texto de mensagem so aparece na tela, nunca em registro nem em erro.
import { S } from './estado.js';
import { _sb } from './config.js';
import { dataHoraBR, esc, semAcento, showToast } from './utilidades.js';
import { tabelaConversas, tabelaMensagens, tabelaResumos } from './tabelas.js';
import { doMercado, mercadoPeloCanal } from './mercado.js';
import { abrirFicha, openModal } from './clientes.js';
import { avisarRepetido, repetidos } from './repetidos.js';
import { guardarFicha } from './ficha.js';

const PAGINA = 50, MOSTRAR = 30, el = id => document.getElementById(id);
const CAMPOS = 'id,user_id,canal,cliente_id,contato_nome,contato_telefone,ultima_mensagem_em,mercado,recusada_em,created_at';
const CANAIS = { whatsapp: '💬 WhatsApp', instagram: '📸 Instagram', site: '🌐 Site', email: '✉️ E-mail', telegram: 'Telegram' };
const vazio = t => `<div class="cx-vazio">${t}</div>`;
let conversas = [], resumos = new Map(), aba = 'decidir', mostrando = MOSTRAR, pedido = 0;

export const nomeDaConversa = c => c.contato_nome || (c.canal === 'instagram' ? 'Contato do Instagram' : c.contato_telefone || 'Sem nome');
const canal = c => (CANAIS[c.canal] || 'Outro canal') + (c.mercado === 'Paraguai' ? ' · Paraguai' : '');
// canal de origem da ficha: o mesmo nome da lista de origens
export const origemDaConversa = c => c.canal === 'whatsapp' ? (c.mercado === 'Paraguai' ? 'WhatsApp +595' : 'WhatsApp 47') : c.canal === 'instagram' ? (c.mercado === 'Paraguai' ? 'Instagram @joaolucasparaguay' : 'Instagram @joaolucasjurere') : '';
const escreveuDepois = c => !c.cliente_id && c.recusada_em && new Date(c.ultima_mensagem_em) > new Date(c.recusada_em);
const estado = c => c.cliente_id ? 'clientes' : c.recusada_em ? 'recusadas' : 'decidir';

async function lerPaginas(montar) {
  let linhas = [];
  for (;;) {
    const { data, error } = await montar().range(linhas.length, linhas.length + 999);
    if (error) throw error;
    if (!data?.length) return linhas;
    linhas = linhas.concat(data);
  }
}

// ---- mensagens ----
const quem = m => m.direcao === 'entrada' ? 'Cliente' : m.autor === 'agente' ? 'Atendimento (IA)' : 'Você';
const balao = m => `<div class="cx-msg ${m.direcao === 'entrada' ? 'dele' : 'meu'}"><div class="cx-quem">${quem(m)} · ${dataHoraBR(m.enviada_em)}</div><div class="cx-texto">${m.texto ? esc(m.texto) : '<i>(sem texto: áudio, foto ou arquivo)</i>'}</div></div>`;
// abre as ultimas mensagens dentro da caixa dada; "anteriores" traz as mais antigas
export async function abrirMensagens(alvo, conversaId) {
  if (alvo.dataset.aberta === conversaId) { alvo.dataset.aberta = ''; alvo.innerHTML = ''; return; }
  alvo.dataset.aberta = conversaId; alvo.innerHTML = vazio('Abrindo...');
  let msgs = [], acabou = false;
  const mais = async () => {
    const { data, error } = await tabelaMensagens().select('id,direcao,autor,texto,enviada_em').eq('conversa_id', conversaId).eq('user_id', S.currentUser?.id)
      .order('enviada_em', { ascending: false }).order('id', { ascending: false }).range(msgs.length, msgs.length + PAGINA - 1);
    if (alvo.dataset.aberta !== conversaId) return;
    if (error) { console.error('mensagens:', error.code || ''); if (msgs.length) { showToast('Não consegui trazer as anteriores.', 'error'); return; } alvo.dataset.aberta = ''; alvo.innerHTML = vazio('Não consegui abrir as mensagens. Tente de novo.'); return; }
    const primeira = !msgs.length, vistos = new Set(msgs.map(m => m.id));
    msgs = msgs.concat(data.filter(m => !vistos.has(m.id))); acabou = data.length < PAGINA;
    alvo.innerHTML = msgs.length ? `<div class="cx-msgs" tabindex="0" role="log" aria-label="Mensagens">${acabou ? '' : '<button class="exp-btn cx-antes">Mensagens anteriores</button>'}${[...msgs].reverse().map(balao).join('')}</div>` : vazio('Nenhuma mensagem guardada.');
    const caixa = alvo.querySelector('.cx-msgs'), antes = alvo.querySelector('.cx-antes');
    if (antes) antes.onclick = () => { antes.disabled = true; mais(); };
    if (caixa && primeira) caixa.scrollTop = caixa.scrollHeight;
  };
  await mais();
}

// ---- decisoes ----
async function decidir(id, acao, feito) {
  const { error } = await _sb.rpc('decidir_conversa', { p_conversa_id: id, p_acao: acao });
  if (error) { console.error('decidir_conversa:', error.code || ''); showToast('❌ Não consegui. Tente de novo.', 'error'); return false; }
  showToast(feito, 'success'); return true;
}
export async function juntarConversa(conversaId, clienteId) {
  const { error } = await _sb.rpc('vincular_cliente', { p_conversa_id: conversaId, p_cliente_id: clienteId });
  if (error) { console.error('vincular_cliente:', error.code || ''); showToast('❌ Não consegui juntar a conversa. Tente de novo.', 'error', 5000); return false; }
  showToast('Conversa junto ao cliente ✅', 'success');
  if (S.activeClient === clienteId && el('conversas-' + clienteId)) renderConversasDoCliente(clienteId);
  if (el('view-conversas').classList.contains('active')) renderCaixa();
  return true;
}
// abre a ficha nova ja preenchida; so vira cliente quando o corretor salva (saveClient liga a conversa)
export function aceitarConversa(c) {
  openModal();
  el('f-nome').value = c.contato_nome || ''; el('f-tel').value = c.contato_telefone || '';
  el('f-origem').value = origemDaConversa(c); mercadoPeloCanal(el('f-origem').value);
  el('f-status').value = 'Novo Lead';
  const d = new Date(c.created_at || Date.now()), z = n => String(n).padStart(2, '0'); el('f-data').value = `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
  const r = resumos.get(c.id); if (r) el('f-obs').value = 'Resumo da conversa: ' + r;
  const chip = document.querySelector(`#g-contato [data-v="${c.canal === 'instagram' ? 'Instagram / Direct' : c.canal === 'whatsapp' ? 'WhatsApp / Mensagem' : '-'}"]`); if (chip) { chip.classList.add('on'); chip.classList.remove('off'); }
  el('modal-title').textContent = 'Conversa vira cliente';
  S.conversaPendente = c.id; window.waPreview(); window.computeAll(); avisarRepetido(); guardarFicha('modal-overlay');
}

// ---- tela ----
export async function renderCaixa() {
  const meu = ++pedido, eu = S.currentUser?.id, lista = el('cx-lista');
  if (!conversas.length) lista.innerHTML = vazio('Lendo as conversas...');
  try { const l = await lerPaginas(() => tabelaConversas().select(CAMPOS).eq('user_id', eu).order('ultima_mensagem_em', { ascending: false, nullsFirst: false }).order('id')); if (meu !== pedido) return; conversas = l.filter(c => !c.user_id || c.user_id === eu); }
  catch (e) { console.error('conversas:', e.code || ''); if (meu === pedido) lista.innerHTML = vazio('Não consegui ler as conversas. Abra esta tela de novo.'); return; }
  try { const r = await lerPaginas(() => tabelaResumos().select('conversa_id,resumo').order('conversa_id')); if (meu !== pedido) return; resumos = new Map(r.map(x => [x.conversa_id, x.resumo])); } catch (e) { console.error('resumos:', e.code || ''); }
  if (meu === pedido) desenhar();
}
export function abaConversas(a) { aba = a; mostrando = MOSTRAR; desenhar(); }

function desenhar() {
  const minhas = doMercado(conversas), da = a => minhas.filter(c => estado(c) === a);
  el('cx-abas').innerHTML = [['decidir', 'Para decidir'], ['clientes', 'Já são clientes'], ['recusadas', 'Recusadas']].map(([a, t]) => `<button class="fchip${a === aba ? ' on' : ''}" aria-pressed="${a === aba}" data-aba="${a}">${t} (${da(a).length})${a === 'recusadas' && da(a).some(escreveuDepois) ? ' 🔔' : ''}</button>`).join('');
  el('cx-abas').querySelectorAll('button').forEach(b => b.onclick = () => abaConversas(b.dataset.aba));
  const todas = da(aba), lista = todas.slice(0, mostrando), porId = new Map(S.DB.map(c => [c.id, c]));
  const alvo = el('cx-lista');
  if (!lista.length) { alvo.innerHTML = vazio(aba === 'decidir' ? 'Nenhuma conversa para decidir 🎉' : 'Nada aqui.'); return; }
  alvo.innerHTML = lista.map(c => {
    const cli = porId.get(c.cliente_id), r = resumos.get(c.id), parecido = aba === 'decidir' ? repetidos({ nome: '', telefone: c.contato_telefone, email: '' })[0]?.c : null;
    return `<div class="ait cx-item" data-id="${esc(c.id)}"><div class="ait-info">
      <div class="ait-name">${esc(cli?.nome || nomeDaConversa(c))}</div>
      <div class="ait-sub">${[canal(c), esc(c.contato_telefone), dataHoraBR(c.ultima_mensagem_em)].filter(Boolean).join(' · ')}</div>
      ${r ? `<div class="ait-sub cx-resumo">${esc(r)}</div>` : ''}
      ${escreveuDepois(c) ? '<div class="cx-parecido">🔔 Tem mensagem depois da recusa</div>' : ''}
      ${parecido ? `<div class="cx-parecido">Mesmo telefone de <b>${esc(parecido.nome)}</b> <button class="btn-secondary" data-faz="junta" data-cliente="${esc(parecido.id)}">Juntar a este</button></div>` : ''}
      <div class="cx-bts"><button class="btn-secondary" data-faz="ver">Ver mensagens</button>${aba === 'decidir' ? '<button class="btn-primary" data-faz="aceita">Virar cliente</button><button class="btn-secondary" data-faz="busca">Juntar a um cliente</button><button class="btn-secondary" data-faz="recusa">Recusar</button>'
        : aba === 'recusadas' ? '<button class="btn-secondary" data-faz="reabre">Voltar para decidir</button>' : `${cli ? '<button class="btn-secondary" data-faz="ficha">Abrir ficha</button>' : ''}<button class="btn-secondary" data-faz="desliga">Separar do cliente</button>`}</div>
      <div class="cx-busca" hidden><input class="fi" aria-label="Nome ou telefone do cliente" placeholder="Nome ou telefone do cliente"><div class="cx-achados"></div></div>
      <div class="cx-aberta"></div></div></div>`;
  }).join('') + (todas.length > lista.length ? `<button class="exp-btn cx-mais">Mostrar mais (${todas.length - lista.length})</button>` : '');
  const mais = alvo.querySelector('.cx-mais'); if (mais) mais.onclick = () => { mostrando += MOSTRAR; desenhar(); };
}

async function tocar(b) {
  const item = b.closest('.cx-item'), c = conversas.find(x => x.id === item.dataset.id), faz = b.dataset.faz; if (!c) return;
  if (faz === 'ver') { await abrirMensagens(item.querySelector('.cx-aberta'), c.id); if (b.isConnected) b.textContent = item.querySelector('.cx-aberta').dataset.aberta ? 'Fechar mensagens' : 'Ver mensagens'; return; }
  if (faz === 'aceita') { aceitarConversa(c); return; }
  if (faz === 'busca') { const d = item.querySelector('.cx-busca'); d.hidden = !d.hidden; if (!d.hidden) d.querySelector('input').focus(); return; }
  if (faz === 'ficha') { abrirFicha(c.cliente_id); return; }
  b.disabled = true;
  const certo = faz === 'junta' ? await juntarConversa(c.id, b.dataset.cliente)
    : await decidir(c.id, { recusa: 'recusar', reabre: 'reabrir', desliga: 'desligar' }[faz], { recusa: 'Recusada. Está na aba Recusadas.', reabre: 'Voltou para decidir.', desliga: 'Conversa separada do cliente.' }[faz]);
  if (!certo) { if (b.isConnected) b.disabled = false; return; }
  if (faz !== 'junta') renderCaixa();   // juntarConversa ja redesenha
}
el('cx-lista').addEventListener('click', e => { const b = e.target.closest('button[data-faz]'); if (b) tocar(b); });
el('cx-lista').addEventListener('input', e => {
  const d = e.target.closest('.cx-busca'); if (!d) return;
  const q = semAcento(e.target.value.trim()), dig = e.target.value.replace(/\D/g, ''), eu = S.currentUser?.id;
  const achados = q.length < 3 ? [] : S.DB.filter(c => (!eu || !c.userId || c.userId === eu) && (semAcento(c.nome).includes(q) || (dig.length >= 4 && String(c.telefone || '').replace(/\D/g, '').includes(dig)))).slice(0, 6);
  d.querySelector('.cx-achados').innerHTML = achados.map(c => `<button class="exp-btn blue" data-faz="junta" data-cliente="${esc(c.id)}">${esc([c.nome, c.telefone].filter(Boolean).join(' · '))}</button>`).join('') || (q.length < 3 ? '' : '<div class="ait-sub">Ninguém com esse nome ou telefone.</div>');
});

// ---- na ficha do cliente ----
export async function renderConversasDoCliente(clienteId) {
  const alvo = el('conversas-' + clienteId); if (!alvo) return;
  const { data, error } = await tabelaConversas().select(CAMPOS).eq('cliente_id', clienteId).eq('user_id', S.currentUser?.id).order('ultima_mensagem_em', { ascending: false, nullsFirst: false });
  if (!alvo.isConnected) return;
  const minhas = (data || []).filter(c => c.cliente_id === clienteId);
  alvo.innerHTML = error ? '<div class="nota-empty">Não consegui ler as conversas.</div>' : minhas.length ? minhas.map(c => `<div class="cx-item"><div class="cx-bts"><span class="ait-sub">${canal(c)} · ${dataHoraBR(c.ultima_mensagem_em)}</span><button class="btn-secondary" data-ver="${esc(c.id)}">Ver mensagens</button></div><div class="cx-aberta"></div></div>`).join('') : '<div class="nota-empty">Nenhuma conversa ligada a este cliente.</div>';
  alvo.querySelectorAll('[data-ver]').forEach(b => b.onclick = async () => { const d = b.closest('.cx-item').querySelector('.cx-aberta'); await abrirMensagens(d, b.dataset.ver); b.textContent = d.dataset.aberta ? 'Fechar mensagens' : 'Ver mensagens'; });
}
