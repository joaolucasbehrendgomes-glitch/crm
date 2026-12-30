// Sala: painel. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { avClr, buildWA, esc, escObj, calcPrio, calcScore, getDias, initials, sc2c, showToast } from './utilidades.js';
import { filaDoDia } from './nota.js';
import { tabelaInteracoes } from './tabelas.js';
import { saveInteraction } from './atendimento.js';
import { renderConversas } from './conversas.js';
import { renderLembretesPainel } from './lembretes.js';
import { renderAniversarios } from './aniversario.js';
import { doMercado } from './mercado.js';
import { lerCliques, quemClicou } from './cliques.js';
import { lerMarcas, quemSaiu } from './reativacao.js';



// ======= DASHBOARD =======
export function renderDash(){
  renderFila();
  renderConversas();
  renderAniversarios();
  renderLembretesPainel();
  const counts={};let atacar=[];const leads=doMercado(S.DB);   // chave Brasil | Paraguai | Todos
  leads.forEach(c=>{counts[c.status]=(counts[c.status]||0)+1;const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),pr=calcPrio(c,d);if(pr==='🔥 Atacar agora')atacar.push({...c,sc,d});});
  document.getElementById('dash-stats').innerHTML=[
    {l:'Total',v:leads.length,c:'stat-gold',s:''},
    {l:'Novo Lead',v:counts['Novo Lead']||0,c:'stat-blue',s:'Novo Lead'},
    {l:'Atendimento',v:counts['Em Atendimento']||0,c:'stat-amber',s:'Em Atendimento'},
    {l:'Em Proposta',v:counts['Em Proposta']||0,c:'stat-orange',s:'Em Proposta'},
    {l:'Fechadas',v:counts['Venda Fechada']||0,c:'stat-green',s:'Venda Fechada'},
    {l:'Perdidos',v:counts['Perdido']||0,c:'stat-red',s:'Perdido'},
  ].map(x=>`<div class="stat-card ${x.c}" onclick="irParaClientes('${x.s}')" title="Ver: ${x.l}"><div class="stat-val">${x.v}</div><div class="stat-lbl">${x.l}</div></div>`).join('');

  // ---- FUNIL DE CONVERSÃO ----
  const funil_steps = [
    {key:'Novo Lead',       label:'Novo Lead',       color:'#60a5fa'},
    {key:'Em Atendimento',  label:'Em Atendimento',  color:'#fbbf24'},
    {key:'Em Proposta',     label:'Em Proposta',     color:'#fb923c'},
    {key:'Negociação',      label:'Negociação',      color:'#a78bfa'},
    {key:'Venda Fechada',   label:'Venda Fechada',   color:'#34d399'},
  ];
  const total = leads.length || 1;
  let funil_html = '';
  funil_steps.forEach((step, i) => {
    const cnt = counts[step.key] || 0;
    const pct = Math.round((cnt / total) * 100);
    // barW proporcional ao total de leads — não ao topo do funil
    const barW = Math.min((cnt / total) * 100, 100);
    funil_html += `<div class="funil-step" onclick="irParaClientes('${step.key}')" style="cursor:pointer" title="Ver: ${step.label}">
      <div class="funil-step-name">${step.label}</div>
      <div class="funil-step-count">${cnt}</div>
      <div class="funil-bar-wrap">
        <div class="funil-bar-fill" style="width:${barW}%;background:${step.color}">
          ${cnt > 0 ? `<span class="funil-bar-lbl">${cnt}</span>` : ''}
        </div>
        <span class="funil-bar-pct">${pct}%</span>
      </div>
    </div>`;
    if(i < funil_steps.length - 1) {
      const next = counts[funil_steps[i+1].key] || 0;
      const conv = cnt > 0 ? Math.round((next / cnt) * 100) : 0;
      funil_html += `<div class="funil-arrow">
        <div class="funil-arrow-line"></div>
        <span class="funil-arrow-pct">↓ ${conv}% avançam</span>
        <div class="funil-arrow-line"></div>
      </div>`;
    }
  });
  document.getElementById('dash-funil').innerHTML = funil_html;

  // Taxa geral de conversão
  const fechadas = counts['Venda Fechada'] || 0;
  const perdidos = counts['Perdido'] || 0;
  const ativos = leads.length - fechadas - perdidos;
  const taxaConv = leads.length > 0 ? ((fechadas / leads.length) * 100).toFixed(1) : '0.0';
  const ticketMedio = fechadas > 0 ? '—' : '—';
  document.getElementById('dash-conv').innerHTML = `
    <div class="conv-item" onclick="irParaClientes('')" title="Ver todos os leads"><div class="conv-val" style="color:var(--gold)">${leads.length}</div><div class="conv-lbl">Total Leads</div></div>
    <div class="conv-item" onclick="irParaClientes('ativo')" title="Ver leads ativos"><div class="conv-val" style="color:var(--blue)">${ativos}</div><div class="conv-lbl">Ativos</div></div>
    <div class="conv-item" onclick="irParaClientes('Venda Fechada')" title="Ver fechados"><div class="conv-val" style="color:var(--green)">${fechadas}</div><div class="conv-lbl">Fechados</div></div>
    <div class="conv-item" onclick="irParaClientes('Perdido')" title="Ver perdidos"><div class="conv-val" style="color:var(--red)">${perdidos}</div><div class="conv-lbl">Perdidos</div></div>
    <div class="conv-item" onclick="irParaClientes('Venda Fechada')" title="Ver fechados"><div class="conv-val" style="color:var(--gold)">${taxaConv}%</div><div class="conv-lbl">Conversão</div></div>
  `;
  const el=document.getElementById('dash-atacar');
  if(!atacar.length){el.innerHTML='<div style="color:var(--text3);font-size:13px;padding:20px;text-align:center">Nenhum lead para atacar 🎉</div>';return;}
  atacar.sort((a,b)=>b.sc-a.sc);
  el.innerHTML=atacar.map(raw=>{const c=escObj(raw),av=avClr(raw.nome),scc=sc2c(c.sc),wl=buildWA(raw.telefone);return`<div class="ait"><div class="ait-av" style="background:${av}20;color:${av}">${esc(initials(raw.nome))}</div><div class="ait-info"><div class="ait-name">${c.nome}</div><div class="ait-sub">${c.status} · ${c.local||'—'} · ${c.d}d sem atualizar</div></div><div class="ait-right"><span style="color:${scc};font-weight:700;font-size:15px">${c.sc}</span>${wl?`<a href="${wl}" target="_blank" class="wa-pill">💬 WA</a>`:''}</div></div>`;}).join('');
}

// ======= QUEM LIGAR HOJE =======
let pedidoFila=0;
export async function renderFila(){
  const el=document.getElementById('dash-fila');if(!el)return;
  const pedido=++pedidoFila;
  // em paginas: o Supabase devolve no maximo 1000 linhas por vez
  let interacoes=[],falhou=false;
  for(let de=0;;){
    const {data,error}=await tabelaInteracoes().select('cliente_id,created_at').order('created_at',{ascending:false}).order('id').range(de,de+999);
    if(error){console.error('renderFila:',error.message);falhou=true;break;}
    if(!data||!data.length)break;
    interacoes=interacoes.concat(data);de+=data.length;
  }
  // quem clicou no e-mail vem primeiro. Sem conseguir ler, a lista sai como sempre
  let cliques=new Map();
  try{const [links,leu]=await Promise.all([lerCliques(),lerMarcas()]);if(leu)cliques=new Map(quemClicou(links,S.DB,{saiu:quemSaiu(),donoId:S.currentUser?.id}).pessoas.filter(g=>g.c).map(g=>[g.c.id,g.quando]));}catch(e){console.error('renderFila, cliques:',e.message);}
  if(pedido!==pedidoFila)return;   // chegou outro pedido mais novo
  // sem os contatos a lista mandaria ligar de novo para quem acabou de ser atendido
  if(falhou){el.innerHTML='<div style="color:var(--text3);font-size:13px;padding:20px;text-align:center">Não consegui ler os contatos. Reabra o painel.</div>';return;}
  const fila=filaDoDia(doMercado(S.DB),interacoes,{donoId:S.currentUser?.id,cliques});
  if(!fila.length){el.innerHTML='<div style="color:var(--text3);font-size:13px;padding:20px;text-align:center">Ninguém na fila hoje</div>';return;}
  el.innerHTML=fila.map(raw=>{const c=escObj(raw),av=avClr(raw.nome),wl=buildWA(raw.telefone);return`<div class="ait fila-item"><div class="ait-av" style="background:${av}20;color:${av}">${esc(initials(raw.nome))}</div><div class="ait-info"><div class="ait-name">${c.nome}</div><div class="ait-sub">${esc(raw.telefone)} · ${c.porques.join(' · ')}</div></div><div class="ait-right"><span style="color:${sc2c(c.nota)};font-weight:700;font-size:15px">${c.nota}</span>${wl?`<a href="${wl}" target="_blank" rel="noopener" class="wa-pill">💬 WA</a>`:''}<button class="exp-btn green fila-liguei" data-id="${c.id}">✓ Liguei</button></div></div>`;}).join('');
  el.querySelectorAll('.fila-liguei').forEach(b=>b.onclick=async()=>{
    b.disabled=true;
    if(!await saveInteraction(b.dataset.id,'ligacao','')){b.disabled=false;showToast('❌ Erro ao registrar a ligação.','error');return;}
    showToast('Ligação registrada! ✅','success');renderDash();
  });
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { renderDash });
