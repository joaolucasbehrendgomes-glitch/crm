// Sala: cliques. Quem clicou num link do e-mail, para o corretor ligar primeiro. A funcao "clique" anota no banco; aqui so se le.
import { S } from './estado.js';
import { doMercado } from './mercado.js';
import { buildWA, esc, showToast } from './utilidades.js';
import { temTelefone, ultimosContatos } from './nota.js';
import { lerMarcas, quemSaiu } from './reativacao.js';
import { saveInteraction } from './atendimento.js';
import { tabelaInteracoes, tabelaLinks } from './tabelas.js';

const normal = e => String(e || '').trim().toLowerCase();
async function lerTudo(montar) {                                       // o Supabase devolve no maximo 1000 por vez
  const tudo = [];
  for (;;) { const { data, error } = await montar().range(tudo.length, tudo.length + 999); if (error) throw error; tudo.push(...data); if (data.length < 1000) return tudo; }
}
export const lerCliques = () => lerTudo(() => tabelaLinks().select('id,cliente,destino,cliques,automaticos,ultimo_em,emails_enviados(para,assunto,atualizado_em)').eq('user_id', S.currentUser?.id).or('cliques.gt.0,automaticos.gt.0').order('id'));

// em palavras, o que a pessoa abriu
export function oQueAbriu(destino) {
  let h = ''; try { h = new URL(destino).hostname.replace(/^www\./, ''); } catch (e) { return 'um link'; }
  return /^(wa\.me|api\.whatsapp\.com)$/.test(h) ? 'WhatsApp' : h === 'joaolucasjurere.com.br' ? 'site' : h;
}
// links -> pessoas, a mais recente primeiro. Fora: quem pediu para nao receber e quem ja encerrou. novo = clicou depois do ultimo contato anotado
export function quemClicou(links, clientes, { saiu = new Map(), contatos = new Map(), donoId = null } = {}) {
  const meus = clientes.filter(c => !donoId || !c.userId || c.userId === donoId), porId = new Map(meus.map(c => [String(c.id), c])), porMail = new Map(), gente = new Map();
  for (const c of meus) if (normal(c.email) && !porMail.has(normal(c.email))) porMail.set(normal(c.email), c);
  for (const l of links) {
    const para = normal(l.emails_enviados?.para), c = porId.get(String(l.cliente || '')) || porMail.get(para) || null; if (!para && !c) continue;
    const k = c ? 'i' + c.id : 'e' + para, g = gente.get(k) || gente.set(k, { c, para, vezes: 0, automaticos: 0, quando: 0, abriu: new Set() }).get(k);
    g.automaticos += l.automaticos || 0;
    if (l.cliques > 0) { g.vezes += l.cliques; g.quando = Math.max(g.quando, Date.parse(l.ultimo_em) || 0); g.abriu.add(oQueAbriu(l.destino)); }
  }
  const fora = g => saiu.get('e' + g.para) || (g.c && (saiu.get('i' + g.c.id) || ['Perdido', 'Venda Fechada'].includes(g.c.status)));
  const todos = [...gente.values()].filter(g => !fora(g)).map(g => ({ ...g, abriu: [...g.abriu], novo: !(g.c && contatos.get(g.c.id) >= g.quando) }));
  return { pessoas: todos.filter(g => g.vezes).sort((a, b) => b.quando - a.quando), soRobo: todos.filter(g => !g.vezes).length };
}
export const quandoFoi = (t, agora = new Date()) => { const d = new Date(t), h = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), dias = Math.round((new Date(agora).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000); return dias === 0 ? `hoje, ${h}` : dias === 1 ? `ontem, ${h}` : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${h}`; };

// ---- caixa na tela de e-mail ----
let pedido = 0;
export async function renderCliques() {
  const el = document.getElementById('em2-cliques'); if (!el) return; const meu = ++pedido;
  let links, inter; try { let leu; [links, inter, leu] = await Promise.all([lerCliques(), lerTudo(() => tabelaInteracoes().select('id,cliente_id,created_at').order('id')), lerMarcas()]); if (!leu) throw new Error('marcas'); }
  catch (e) { if (meu === pedido) { el.hidden = false; el.innerHTML = '<div class="em2-box-title">👆 Quem clicou no e-mail</div><div class="reat-sub">Não consegui ler os cliques agora. Abra a tela de novo.</div>'; } return; }
  if (meu !== pedido) return;
  const { pessoas, soRobo } = quemClicou(links, doMercado(S.DB), { saiu: quemSaiu(), contatos: ultimosContatos(S.DB, inter), donoId: S.currentUser?.id });
  const conhecidos = new Set(S.DB.map(c => normal(c.email))), lista = pessoas.filter(g => g.c || !conhecidos.has(g.para));   // lead escondido pela chave do mercado nao vira "sem ficha"
  const linha = g => { const wa = g.c && temTelefone(g.c) && buildWA(g.c.telefone);
    return `<div class="reat-item"><div><b>${esc(g.c?.nome || g.para)}</b><div class="reat-sub">Abriu: ${esc(g.abriu.join(', '))} · ${quandoFoi(g.quando)}${g.vezes > 1 ? ` · ${g.vezes} vezes` : ''}</div><div class="reat-sub">${esc(g.c ? g.c.telefone || 'sem telefone' : 'sem ficha no CRM')}</div></div><div class="reat-bts">${wa ? `<a class="wa-pill" target="_blank" rel="noopener" href="${esc(wa)}">💬 WhatsApp</a>` : ''}${g.c && g.novo ? `<button class="em2-sel-btn" data-id="${esc(g.c.id)}" onclick="cliqueLiguei(this)">✓ Liguei</button>` : ''}</div></div>`; };
  const ligar = lista.filter(g => g.novo), ja = lista.filter(g => !g.novo), aberto = el.querySelector('details')?.open;
  el.hidden = false;
  el.innerHTML = `<div class="em2-box-title">👆 Quem clicou no e-mail <span class="em2-cnt-badge">${ligar.length ? `${ligar.length} para ligar` : ''}</span></div>`
    + (ligar.length ? `<div class="reat-sub">Ligue primeiro para estas pessoas. Quem clicou por último vem no topo.</div>${ligar.map(linha).join('')}` : `<div class="reat-sub">${ja.length ? 'Você já falou com todos que clicaram.' : 'Ninguém clicou ainda. Quando alguém abrir um link do seu e-mail, o nome aparece aqui.'}</div>`)
    + (ja.length ? `<details class="em2-dobra"${aberto ? ' open' : ''}><summary>Já falei com ${ja.length === 1 ? '1 pessoa' : `${ja.length} pessoas`}</summary>${ja.map(linha).join('')}</details>` : '')
    + (soRobo ? `<div class="reat-sub">${soRobo === 1 ? '1 e-mail teve' : `${soRobo} e-mails tiveram`} o link aberto só por programa automático (antivírus, por exemplo). Não ${soRobo === 1 ? 'conta' : 'contam'} como clique.</div>` : '');
}
export async function cliqueLiguei(bt) {
  bt.disabled = true;
  if (!await saveInteraction(bt.dataset.id, 'ligacao', '')) { bt.disabled = false; showToast('❌ Erro ao registrar a ligação.', 'error'); return; }
  showToast('Ligação registrada! ✅', 'success'); renderCliques();
}
Object.assign(window, { renderCliques, cliqueLiguei });
