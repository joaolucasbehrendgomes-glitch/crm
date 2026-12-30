// Sala: lixeira. O banco ja guarda por 30 dias tudo que e apagado; aqui o corretor ve e traz de volta.
import { S } from './estado.js';
import { _sb } from './config.js';
import { dataHoraBR, esc, showToast } from './utilidades.js';
import { tabelaLixeira } from './tabelas.js';
import { initData } from './clientes.js';
import { renderImoveis } from './imoveis.js';
import { relerPropostas } from './propostas.js';

const el = id => document.getElementById(id), DIAS = 30;
const vazio = t => `<div class="cx-vazio">${t}</div>`;
const ORDEM = ['clientes', 'imoveis', 'visitas', 'lembretes', 'notas', 'interacoes', 'imovel_proprietarios', 'imovel_documentos', 'propostas'];
const TIPO = { clientes: '👤 Cliente', imoveis: '🏠 Imóvel', visitas: '📅 Visita', lembretes: '⏰ Lembrete', notas: '📝 Nota', interacoes: '📋 Histórico', imovel_proprietarios: 'Proprietário', imovel_documentos: '📎 Documento', propostas: '🤝 Proposta' };
const JUNTO = { notas: ['nota', 'notas'], interacoes: ['registro do histórico', 'registros do histórico'], lembretes: ['lembrete', 'lembretes'], visitas: ['visita', 'visitas'], clientes: ['cliente', 'clientes'], imoveis: ['imóvel', 'imóveis'], imovel_documentos: ['documento', 'documentos'], propostas: ['proposta', 'propostas'] };
let pedido = 0;

// o que foi apagado de uma vez aparece numa linha so: o cliente com as notas dele
export function agrupar(linhas) {
  const g = new Map();
  for (const l of linhas) { const k = l.lote + '|' + l.user_id; g.set(k, [...(g.get(k) || []), l]); }
  return [...g.values()].map(ls => {
    ls.sort((a, b) => ORDEM.indexOf(a.tabela) - ORDEM.indexOf(b.tabela)); const p = ls[0], conta = {};
    for (const l of ls.slice(1)) if (JUNTO[l.tabela]) conta[l.tabela] = (conta[l.tabela] || 0) + 1;
    return { p, junto: Object.entries(conta).map(([t, n]) => `${n} ${JUNTO[t][n > 1 ? 1 : 0]}`).join(', ') };
  }).sort((a, b) => new Date(b.p.excluido_em) - new Date(a.p.excluido_em));
}
function titulo(l) {
  const dono = S.DB.find(c => c.id === l.cliente_id)?.nome;
  if (l.tabela === 'visitas') return l.cliente_nome || 'Visita';
  if (['notas', 'interacoes', 'lembretes'].includes(l.tabela)) return String(l.texto || l.nota || 'sem texto').slice(0, 120) + (dono ? ` (${dono})` : '');
  if (l.tabela === 'propostas') return (l.imovel || 'Proposta') + (dono ? ` (${dono})` : '');
  return l.nome || 'Sem nome';
}
const falta = l => { const d = DIAS - Math.floor((Date.now() - new Date(l.excluido_em)) / 86400000); return d > 1 ? `some em ${d} dias` : d === 1 ? 'some em 1 dia' : 'pode sumir a qualquer momento'; };

export async function renderLixeira() {
  const meu = ++pedido, alvo = el('lx-lista'), eu = S.currentUser?.id; let l = [];
  for (;;) {
    const { data, error } = await tabelaLixeira().select('id,lote,user_id,tabela,excluido_em,nome:dados->>nome,cliente_nome:dados->>cliente_nome,cliente_id:dados->>cliente_id,texto:dados->>texto,nota:dados->>nota,imovel:dados->>imovel')
      .or(`user_id.eq.${eu},excluido_por.eq.${eu}`).order('excluido_em', { ascending: false }).order('id').range(l.length, l.length + 999);
    if (meu !== pedido) return;
    if (error) { console.error('lixeira:', error.message); alvo.innerHTML = vazio('Não consegui abrir a lixeira. Tente de novo.'); return; }
    if (!data.length) break; l = l.concat(data);
  }
  const g = agrupar(l);
  alvo.innerHTML = g.length ? g.map(({ p, junto }) => `<div class="ait lx-item"><div class="ait-info"><div class="ait-sub">${TIPO[p.tabela] || 'Registro'}</div><div class="ait-name">${esc(titulo(p))}</div><div class="ait-sub">${junto ? `Com ${junto} · ` : ''}apagado em ${dataHoraBR(p.excluido_em)} · ${falta(p)}</div></div><button class="btn-primary" data-id="${esc(p.id)}">Restaurar</button></div>`).join('') : vazio('A lixeira está vazia.');
  alvo.querySelectorAll('button').forEach(b => b.onclick = async () => {
    b.disabled = true; const { error } = await _sb.rpc('restaurar_item', { p_lixeira_id: b.dataset.id });
    if (error) {
      console.error('restaurar_item:', error.message); b.disabled = false;
      showToast(/falta_o_principal/.test(error.message) ? 'Restaure antes o cliente ou o imóvel a que isto pertence.' : /nao_encontrado|ja_existe/.test(error.message) ? 'Este item já foi restaurado.' : '❌ Não consegui restaurar. Tente de novo.', 'error', 5000);
      if (/nao_encontrado/.test(error.message)) renderLixeira(); return;
    }
    showToast('Restaurado ✅', 'success'); await initData(); relerPropostas(); renderImoveis(); renderLixeira();
  });
}
