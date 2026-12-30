// Sala: lembretes com data e hora por cliente. O aviso toca no Calendario da Apple ("Trabalho"): um programa do Mac le daqui e cria o evento.
import { S } from './estado.js';
import { dataHoraBR, esc, showToast } from './utilidades.js';
import { tabelaLembretes } from './tabelas.js';
import { noMercado } from './mercado.js';

const el = id => document.getElementById(id), DIA = 86400000;
let editando = null, mexeu = 0, pedido = 0, lidoEm = 0;
const paraCampo = d => { const t = new Date(d), z = n => String(n).padStart(2, '0'); return `${t.getFullYear()}-${z(t.getMonth() + 1)}-${z(t.getDate())}T${z(t.getHours())}:${z(t.getMinutes())}`; };
const ordenar = () => S.LEMBRETES.sort((a, b) => new Date(a.quando) - new Date(b.quando));

export async function carregarLembretes() {
  const eu = S.currentUser?.id, meu = ++pedido, antes = mexeu; let l = [];
  for (;;) {
    const { data, error } = await tabelaLembretes().select('id,user_id,cliente_id,texto,quando,feito_em,na_agenda_em').eq('user_id', eu).is('feito_em', null).order('quando').order('id').range(l.length, l.length + 999);
    if (meu !== pedido) return;
    if (antes !== mexeu) return carregarLembretes();   // criou ou mudou um enquanto lia: esta leitura ja esta velha
    if (error) { console.error('lembretes:', error.message); S.lembretesFalhou = !lidoEm; break; }
    if (!data.length) { S.lembretesFalhou = false; lidoEm = Date.now(); S.LEMBRETES = l.filter(x => !x.feito_em); break; }
    l = l.concat(data);
  }
  renderLembretesPainel(); if (S.activeClient) renderLembretesDoCliente(S.activeClient);
}

// ao abrir o painel, uma ficha ou voltar para a aba: le de novo (o Mac pode ter posto no Calendario)
export function atualizarLembretes() { if (S.currentUser && (S.lembretesFalhou || (lidoEm && Date.now() - lidoEm > 30000))) carregarLembretes(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) atualizarLembretes(); });

const situacao = l => new Date(l.quando) < Date.now() ? '<span class="lem-atraso">atrasado</span>' : l.na_agenda_em ? '📅 no Calendário' : '⏳ ainda não está no Calendário';
const linha = (l, nome) => `<div class="ait lem-item" data-id="${esc(l.id)}"><div class="ait-info">${nome ? `<button class="lem-nome" data-lem="ficha">${esc(nome)}</button>` : ''}
  <div class="lem-texto">${esc(l.texto)}</div><div class="ait-sub">${dataHoraBR(l.quando)} · ${situacao(l)}</div></div>
  <div class="lem-bts"><button class="btn-primary" data-lem="feito">Feito</button>${nome ? '' : '<button class="btn-secondary" data-lem="mudar">Mudar</button><button class="btn-secondary" data-lem="apagar">Apagar</button>'}</div></div>`;

export function renderLembretesDoCliente(clienteId) {
  const alvo = el('lembretes-' + clienteId); if (!alvo) return;
  const l = S.LEMBRETES.filter(x => x.cliente_id === clienteId);
  alvo.innerHTML = S.lembretesFalhou ? '<div class="nota-empty">Não consegui ler os lembretes.</div>' : l.length ? l.map(x => linha(x)).join('') : '<div class="nota-empty">Nenhum lembrete.</div>';
  alvo.onclick = tocar;
}
export function renderLembretesPainel() {
  const alvo = el('dash-lembretes'); if (!alvo) return;
  const porId = new Map(S.DB.map(c => [c.id, c])), ate = Date.now() + 7 * DIA;
  const l = S.LEMBRETES.filter(x => new Date(x.quando) < ate && noMercado(porId.get(x.cliente_id)));
  alvo.innerHTML = S.lembretesFalhou ? '<div class="cx-vazio">Não consegui ler os lembretes. Reabra o painel.</div>' : l.length ? l.map(x => linha(x, porId.get(x.cliente_id)?.nome || 'Cliente')).join('') : '<div class="cx-vazio">Nenhum lembrete para os próximos 7 dias</div>';
  alvo.onclick = tocar;
}
const redesenhar = clienteId => { mexeu++; if (S.lembretesFalhou) carregarLembretes(); ordenar(); renderLembretesPainel(); renderLembretesDoCliente(clienteId); };

async function tocar(e) {
  const b = e.target.closest('button[data-lem]'); if (!b) return;
  const l = S.LEMBRETES.find(x => x.id === b.closest('.lem-item').dataset.id); if (!l) return;
  if (b.dataset.lem === 'ficha') { window.abrirFicha(l.cliente_id); return; }
  if (b.dataset.lem === 'mudar') { editando = l.id; el('lem-texto-' + l.cliente_id).value = l.texto; el('lem-quando-' + l.cliente_id).value = paraCampo(l.quando); el('lem-salvar-' + l.cliente_id).textContent = 'Guardar mudança'; el('lem-texto-' + l.cliente_id).focus(); return; }
  b.disabled = true; const apaga = b.dataset.lem === 'apagar';
  const { data, error } = apaga ? await tabelaLembretes().delete().eq('id', l.id).select('id') : await tabelaLembretes().update({ feito_em: new Date().toISOString() }).eq('id', l.id).select('id');
  if (error || !data?.length) { console.error('lembrete:', error?.message || 'nada mudou'); b.disabled = false; showToast('❌ Não consegui. Tente de novo.', 'error'); return; }
  if (editando === l.id) limparForm(l.cliente_id);
  S.LEMBRETES = S.LEMBRETES.filter(x => x.id !== l.id); redesenhar(l.cliente_id);
  showToast(apaga ? 'Lembrete apagado. Está na Lixeira.' : 'Feito ✅', 'success');
}
function limparForm(clienteId) { editando = null; const t = el('lem-texto-' + clienteId); if (!t) return; t.value = ''; el('lem-quando-' + clienteId).value = ''; el('lem-salvar-' + clienteId).textContent = 'Criar lembrete'; }
export const formLembrete = id => { editando = null; return `<div class="lem-form"><input class="fi" id="lem-texto-${id}" maxlength="300" aria-label="O que lembrar" placeholder="O que lembrar (ex.: ligar)"><input class="fi" type="datetime-local" id="lem-quando-${id}" aria-label="Dia e hora"><button class="btn-primary" id="lem-salvar-${id}" onclick="salvarLembrete('${id}')">Criar lembrete</button></div><div id="lembretes-${id}"></div>`; };

export async function salvarLembrete(clienteId) {
  const texto = el('lem-texto-' + clienteId).value.trim() || 'Ligar', q = new Date(el('lem-quando-' + clienteId).value), b = el('lem-salvar-' + clienteId);
  if (isNaN(q)) { showToast('Escolha o dia e a hora.', 'error'); el('lem-quando-' + clienteId).focus(); return; }
  if (q <= Date.now()) { showToast('Essa hora já passou.', 'error'); el('lem-quando-' + clienteId).focus(); return; }
  if (b.disabled) return; b.disabled = true;
  const id = editando, dados = { texto, quando: q.toISOString() };
  const { data, error } = id ? await tabelaLembretes().update(dados).eq('id', id).select('id') : await tabelaLembretes().insert({ id: crypto.randomUUID(), user_id: S.currentUser.id, cliente_id: clienteId, ...dados }).select('id');
  b.disabled = false;
  if (error || !data?.length) { console.error('salvarLembrete:', error?.message || 'nada mudou'); showToast('❌ Não consegui guardar o lembrete. Tente de novo.', 'error', 5000); return; }
  if (id) S.LEMBRETES = S.LEMBRETES.map(l => l.id === id ? { ...l, ...dados, na_agenda_em: null } : l); else S.LEMBRETES = [...S.LEMBRETES.filter(l => l.id !== data[0].id), { id: data[0].id, user_id: S.currentUser.id, cliente_id: clienteId, ...dados, feito_em: null, na_agenda_em: null }];   // uma releitura pode ja ter trazido este
  limparForm(clienteId); redesenhar(clienteId); showToast(`Lembrete para ${dataHoraBR(dados.quando)} ✅`, 'success');
}
Object.assign(window, { salvarLembrete });
