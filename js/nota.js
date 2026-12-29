// Sala: nota do lead e lista "quem ligar hoje". Contas puras (sem tela nem banco), para poder testar.
import { calcScore } from './utilidades.js';

export const DIAS_DE_DESCANSO = 7;   // quem teve contato ha menos que isso sai da lista
export const TAMANHO_DA_FILA = 20;
const DIA = 86400000;
export const temTelefone = c => String(c.telefone || '').replace(/\D/g, '').length >= 8;

// Devolve null para lead encerrado. "porques" explica a nota em palavras, para o corretor.
export function calcNota(c, agora = new Date()) {
  if (c.status === 'Perdido' || c.status === 'Venda Fechada') return null;
  const porques = [];
  let nota = calcScore({ ...c, diasSemAtualiz: 0 });
  const soma = (pontos, texto) => { nota += pontos; porques.push(texto); };
  if (temTelefone(c)) soma(10, 'tem telefone');
  if (c.email) soma(5, 'tem e-mail');
  if (c.local) soma(5, 'região anotada');
  const ano = Number(String(c.data || '').slice(0, 4));
  if (ano) {
    const pontos = Math.max(0, 20 - 3 * Math.max(0, agora.getFullYear() - ano));
    soma(pontos, `lead de ${ano}`);
  }
  return { nota: Math.min(100, nota), porques };
}

// Mapa cliente -> data do ultimo contato. Junta as interacoes registradas com a ultima edicao da ficha
// (a edicao so conta se for depois da criacao: importar a lista nao e ter falado com ninguem).
export function ultimosContatos(clientes, interacoes) {
  const m = new Map();
  const marca = (id, quando) => { const t = Date.parse(quando); if (t && t > (m.get(id) || 0)) m.set(id, t); };
  clientes.forEach(c => { if (Date.parse(c.lastEdit) - Date.parse(c.createdAt) > 60000) marca(c.id, c.lastEdit); });
  interacoes.forEach(i => marca(i.cliente_id, i.created_at));
  return m;
}

// Ordem: primeiro a maior nota. Mas "Novo Lead" que ja foi contatado vai para o fim e volta pelo contato mais antigo:
// sem isso a lista giraria sempre nos mesmos e o resto da base nunca apareceria.
// cliques: ficha -> hora do ultimo clique num e-mail. Quem clicou depois do ultimo contato passa na frente de todos.
// donoId: o admin le os leads de todos; a lista de ligacoes e so dos leads dele.
export function filaDoDia(clientes, interacoes, { agora = new Date(), tamanho = TAMANHO_DA_FILA, donoId = null, cliques = new Map() } = {}) {
  const contatos = ultimosContatos(clientes, interacoes);
  const limite = agora.getTime() - DIAS_DE_DESCANSO * DIA;
  const clicou = c => { const t = cliques.get(c.id) || 0; return t > (contatos.get(c.id) || 0) ? t : 0; };
  return clientes
    .filter(c => (!donoId || !c.userId || c.userId === donoId) && temTelefone(c) && (clicou(c) || !(contatos.get(c.id) > limite)))
    .map(c => { const r = calcNota(c, agora); const vez = c.status === 'Novo Lead' ? (contatos.get(c.id) || 0) : 0; return { c, r, vez, clique: clicou(c) }; })
    .filter(x => x.r)
    .sort((a, b) => b.clique - a.clique || a.vez - b.vez || b.r.nota - a.r.nota || String(b.c.data || '').localeCompare(String(a.c.data || '')) || String(a.c.nome).localeCompare(String(b.c.nome)))
    .slice(0, tamanho)
    .map(({ c, r, clique }) => ({ ...c, nota: r.nota, porques: clique ? ['👆 clicou no seu e-mail', ...r.porques] : r.porques }));
}
