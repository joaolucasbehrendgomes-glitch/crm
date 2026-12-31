// Sala: utilidades. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { renderDash } from './painel.js';
import { renderImoveis } from './imoveis.js';
import { goToAdmin } from './admin.js';
import { initEmail } from './email.js';
import { renderReativacao } from './reativacao.js';
import { renderCliques } from './cliques.js';
import { renderSegundo } from './segundo.js';
import { renderCampanhas } from './campanhas.js';
import { SIMBOLO, doMercado, mercadoDe, moedaDe, noMercado } from './mercado.js';
import { lugar } from './sites.js';
import { renderAll } from './clientes.js';
import { renderCaixa } from './caixa.js';
import { atualizarLembretes } from './lembretes.js';
import { renderVisitas } from './agenda.js';
import { renderLixeira } from './lixeira.js';
import { textoDorms, textoValor } from './perfil.js';



// tambem = campos de uma tentativa sem resposta: vao de novo, mesmo que tenham voltado ao que eram
// so o que mudou desde que a ficha abriu: uma aba aberta ha tempo nao apaga o que outro aparelho gravou
export function soMudou(antes, depois, tambem = null, fora = ['id', 'user_id', 'created_at']) {
  const t = v => v == null ? '' : typeof v === 'object' ? (v.length === 0 ? '' : JSON.stringify(v)) : String(v);
  return Object.fromEntries(Object.entries(depois).filter(([k, v]) => !fora.includes(k) && (tambem?.has(k) || t(v) !== t(antes[k]))));
}
// ======= TEXTO SEGURO NA TELA =======
// Todo dado digitado ou vindo de fora passa por aqui antes de entrar em HTML. Nunca gravar o resultado no banco.
export const esc = v => typeof v === 'string' ? v.replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch])) : v;
export const escObj = o => o ? Object.fromEntries(Object.entries(o).map(([k,v]) => [k, Array.isArray(v) ? v.map(esc) : esc(v)])) : o;
export const semAcento = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

// ======= COMPUTED =======
export const getDias = c => { const b=c.lastEdit||c.createdAt; return b?Math.floor((Date.now()-new Date(b))/86400000):0; };

export const calcScore = c => {
  const s=c.status||'',d=c.diasSemAtualiz||0,si=c.sinais||[],ct=c.contatos||[];
  if(s==='Perdido')return 0; if(s==='Venda Fechada')return 100;
  const T={'Novo Lead':35,'Em Atendimento':60,'Em Proposta':95}[s]||95;
  const B={'Novo Lead':5,'Em Atendimento':22,'Em Proposta':80}[s]||0;
  const M=(s==='Em Atendimento'?{'Só olhando':0,'Comparando':2,'Quer comprar':8,'Vai fechar':10}:{'Só olhando':0,'Comparando':2,'Quer comprar':12,'Vai fechar':15})[c.momento]||0;
  let sp=Math.min(10,(si.includes('Perguntou valor final')?2:0)+(si.includes('Perguntou condição negociação')?3:0)+(si.includes('Perguntou documentação')?5:0)+(si.includes('Falou de prazo')?6:0));
  let cp=(ct.includes('Ligação')?2:0)+(ct.includes('Videoconferência')?3:0)+(ct.includes('Visita')?3:0);
  const pp={'Forte':3,'Médio':1}[c.potencial]||0;
  const dec=(c.decisor&&c.decisor!=='Não identificado')?4:0;
  const pen=d>=40?22:d>=30?14:d>=15?7:0;
  let tr=0;
  if(s==='Em Atendimento'&&(!c.decisor||c.decisor==='Não identificado'))tr+=6;
  if(s==='Em Proposta'&&!si.includes('Perguntou documentação')&&!si.includes('Falou de prazo'))tr+=10;
  return Math.max(0,Math.min(T,B+M+sp+cp+pp+(c.motivo?2:0)+(c.objecao?2:0)+dec-pen-tr));
};
export const calcClassif=(c,sc)=>{
  const s=c.status||'',si=c.sinais||[],ct=c.contatos||[];
  if(s==='Venda Fechada')return'🟢 Fechado';if(s==='Perdido')return'⚫ Perdido';
  const nd=!c.decisor||c.decisor==='Não identificado';
  if(s==='Em Proposta'&&sc>=90)return'🔥 Muito quente';
  if(sc>=70)return'🔥 Quente';if(sc>=35)return'🟡 Morno';return'❄️ Frio';
};
export const calcPrio=(c,d)=>{
  const s=c.status||'';
  if(s==='Venda Fechada')return'🟢 Fechado';if(s==='Perdido')return'⚫ Perdido';
  if(c.momento==='Vai fechar'||s==='Em Proposta')return'🔥 Atacar agora';
  if(s==='Novo Lead'||(d>=15&&d<30))return'🟡 Acompanhar';
  if(c.momento==='Só olhando'||d>=30)return'❄️ Manter aquecido';
  return'🟡 Acompanhar';
};
export const calcGarg=d=>d>=40?'🚨 40+ dias':d>=30?'⚠️ 30+ dias':d>=15?'🟡 15+ dias':'✅ OK';
const DDD_CELULAR=/^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[134579]|8[1-9]|9[1-9])9\d{8}$/;   // DDD do Brasil + celular de 9 digitos
export const buildWA=t=>{
  if(!t)return null;let c=t.replace(/\(0\)/g,'').replace(/[^0-9]/g,'');
  const mais=/^\s*\+/.test(t),zeros=!mais&&/^00[1-9]/.test(c);
  if(zeros)c=c.slice(2);
  if((mais||zeros)&&!c.startsWith('55')||/^5959\d{8}$/.test(c)){   // de outro pais: o numero ja traz o codigo, nao por 55 na frente
    c=c.replace(/^5950/,'595');                                   // Paraguai: o 0 de 0981 nao vai no link
    if(DDD_CELULAR.test(c)||/^4[789]3\d{7}$/.test(c))return null;   // "+47 9xxxx-xxxx" tem cara de DDD sem o 55: melhor sem link do que abrir a pessoa errada
    return /^[1-9]\d{7,14}$/.test(c)?`https://wa.me/${c}`:null;
  }
  if((c.length===13||c.length===12)&&c.startsWith('55'))return`https://wa.me/${c}`;
  return (c.length===11||c.length===10)&&!c.startsWith('0')?`https://wa.me/55${c}`:null;
};
// "2027-02-01T13:00:00+00:00" (banco) e "2027-02-01T10:00" (tela) saem iguais: 01/02/2027 10:00, na hora do aparelho
export const dataHoraBR=d=>{const t=new Date(d||''),z=n=>String(n).padStart(2,'0');return isNaN(t)?'':`${z(t.getDate())}/${z(t.getMonth()+1)}/${t.getFullYear()} ${z(t.getHours())}:${z(t.getMinutes())}`;};
export const valorBR=v=>typeof v==='number'?v.toLocaleString('pt-BR',{maximumFractionDigits:2}):(v||'');
export const preco=(im,v=im.valor)=>v?`${SIMBOLO[moedaDe(im)]} ${valorBR(v)}`:'';   // na moeda do imovel
export const sc2c=s=>s>=80?'#34d399':s>=60?'#fb923c':s>=35?'#fbbf24':'#60a5fa';
export const initials=n=>(n||'?').split(' ').slice(0,2).map(w=>w[0]).join('').toUpperCase();
export const avClr=n=>['#7c3aed','#0891b2','#059669','#d97706','#dc2626','#0284c7','#be185d'][(n||'').charCodeAt(0)%7];

// Badges
export const bSt=s=>({'Novo Lead':'b-snovo','Em Atendimento':'b-satend','Em Proposta':'b-sprop','Venda Fechada':'b-svenda','Perdido':'b-sperd'}[s]||'');
export const bCl=v=>({'🔥 Muito quente':'b-mquente','🔥 Quente':'b-quente','🟡 Morno':'b-morno','❄️ Frio':'b-frio','🟢 Fechado':'b-fechado','⚫ Perdido':'b-perdido'}[v]||'');
export const bPr=v=>({'🔥 Atacar agora':'b-atacar','🟡 Acompanhar':'b-acomp','❄️ Manter aquecido':'b-manter','🟢 Fechado':'b-fechado','⚫ Perdido':'b-perdido'}[v]||'');
export const bGr=v=>({'✅ OK':'b-ok','🟡 15+ dias':'b-w15','⚠️ 30+ dias':'b-w30','🚨 40+ dias':'b-w40'}[v]||'');
export const bPot=v=>({'Forte':'b-forte','Médio':'b-medio','Fraco':'b-fraco'}[v]||'');

// Filtered sorted rows
export const getRows=()=>{
  const fS=S.filterStatus, fA=document.getElementById('fa-status')?.value||'', fC=document.getElementById('fa-classif')?.value||'', fP=document.getElementById('fa-prio')?.value||'';
  const filtrados=doMercado(S.DB).filter(c=>{
    const ok=!S.searchQ||semAcento([c.nome,c.telefone,c.imovelAtual,c.imovelOrigem,c.local,c.obs].join(' ')).includes(semAcento(S.searchQ));
    const d=getDias(c),sc=calcScore({...c,diasSemAtualiz:d}),cl=calcClassif(c,sc),pr=calcPrio(c,d);
    const _ativos = s => s!=='Perdido' && s!=='Venda Fechada';
    const fsMatch=(S.curLayout==='c')
      ? (!fS || (fS==='__ativos__' ? _ativos(c.status) : c.status===fS))
      : (fS==='__ativos__' ? _ativos(c.status) : (!fA||c.status===fA));
    const clMatch=!fC||cl===fC; const prMatch=!fP||pr===fP;
    return ok&&fsMatch&&clMatch&&prMatch;
  });
  // score calculado uma vez por cliente, não a cada comparação
  return filtrados.map(c=>[calcScore({...c,diasSemAtualiz:getDias(c)}),c]).sort((a,b)=>b[0]-a[0]).map(x=>x[1]);
};

// ======= NAVIGATION =======
export function goTo(n){
  // Redirecionar para admin separado
  if(n==='admin'){if(!S.currentProfile||S.currentProfile.nivel!=='admin')return; goToAdmin(); return;}
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  // Esconder seção admin
  const secAdmin=document.getElementById('sec-admin');
  if(secAdmin) secAdmin.style.display='none';
  document.querySelectorAll('.nav-item,.bnav-item').forEach(b=>b.classList.remove('active'));
  document.getElementById('view-'+n).classList.add('active');
  document.getElementById('nav-'+n).classList.add('active');
  const bn=document.getElementById('bnav-'+n);if(bn)bn.classList.add('active');
  closeSidebar();
  if(n==='clientes'&&S.layoutAntes)setLayout(S.layoutAntes);
  if(n==='dashboard'){renderDash();atualizarLembretes();}
  if(n==='imoveis')renderImoveis();
  if(n==='email'){initEmail();renderReativacao().then(renderCliques);renderSegundo();}
  if(n==='campanhas')renderCampanhas();
  if(n==='conversas')renderCaixa();
  if(n==='visitas'&&S.clientesLidos)renderVisitas();
  if(n==='lixeira')renderLixeira();
}
export function toggleSidebar(){document.getElementById('sidebar').classList.toggle('open');document.getElementById('sidebar-overlay').classList.toggle('open');}
export function closeSidebar(){document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebar-overlay').classList.remove('open');}

// ======= THEME =======
export function toggleThemeDropdown(){document.getElementById('theme-dropdown').classList.toggle('hidden');}

export function setLayout(l,lembrar=true){   // lembrar=false: so para mostrar uma ficha; o layout escolhido continua sendo o dele
  S.curLayout=l;
  if(lembrar){localStorage.setItem('crm_layout',l);S.layoutAntes=null;}
  // Update body class
  document.body.classList.remove('layout-a','layout-b','layout-c');
  document.body.classList.add('layout-'+l);
  // Show correct panel
  document.getElementById('vc-a').style.display=l==='a'?'block':'none';
  document.getElementById('vc-b').style.display=l==='b'?'flex':'none';
  document.getElementById('vc-c').style.display=l==='c'?'flex':'none';
  // Update logo font
  const logos={'a':'<div class="logo-pf">Realtor Pro<small>CRM — João Lucas</small></div>','b':'<div class="logo-sy">REALTOR<em>PRO</em><small>CRM</small></div>','c':'<div class="logo-dm">Realtor Pro<small>CRM — João Lucas</small></div>'};
  document.getElementById('logo-area').innerHTML=logos[l];
  // Update active btn
  ['a','b','c'].forEach(x=>document.getElementById('td-'+x).classList.toggle('active',x===l));
  renderAll();
  document.getElementById('theme-dropdown').classList.add('hidden');
}

export function setPalette(p){
  S.curPalette=p;
  localStorage.setItem('crm_palette',p);
  document.body.classList.remove('dark','light');
  document.body.classList.add(p);
  document.getElementById('pal-dark').classList.toggle('active',p==='dark');
  document.getElementById('pal-light').classList.toggle('active',p==='light');
  document.getElementById('theme-dropdown').classList.add('hidden');
}

// ======= TOAST =======
export function showToast(msg,type='',dur){const t=document.getElementById('toast');t.textContent=msg;t.className='toast'+(type?' '+type:'');t.classList.add('show');clearTimeout(t._to);t._to=setTimeout(()=>t.classList.remove('show'),dur||2000);}

export function showPWABanner() {
  // Não mostrar se já viu antes, já instalado ou em modo standalone
  if(localStorage.getItem('pwa_dismissed') || localStorage.getItem('pwa_banner_shown')) return;
  if(window.matchMedia('(display-mode: standalone)').matches) return;
  if(window.navigator.standalone) return; // iOS standalone
  setTimeout(() => {
    const banner = document.getElementById('pwa-banner');
    if(!banner) return;
    banner.classList.add('show');
    // Auto-dismiss após 5 segundos com fade + salva localStorage
    S._pwaDismissTimer = setTimeout(() => dismissPWA(true), 5000);
  }, 3000);
}

// autoClose=true → fechou sozinho (não precisa de interação extra)
export function dismissPWA(autoClose) {
  clearTimeout(S._pwaDismissTimer);
  const banner = document.getElementById('pwa-banner');
  if(banner) banner.classList.remove('show');
  // Salva os dois keys para garantir compatibilidade
  try {
    localStorage.setItem('pwa_dismissed', '1');
    localStorage.setItem('pwa_banner_shown', 'true');
  } catch(e) {}
}

export function showPWAInstructions() {
  clearTimeout(S._pwaDismissTimer); // cancela auto-dismiss para não conflitar
  document.getElementById('pwa-banner').classList.remove('show');
  try { localStorage.setItem('pwa_dismissed','1'); localStorage.setItem('pwa_banner_shown','true'); } catch(e) {}
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
  const isAndroid = /Android/.test(navigator.userAgent);

  if(isAndroid && S.deferredPrompt) {
    // Android Chrome — instala nativamente
    S.deferredPrompt.prompt();
    S.deferredPrompt.userChoice.then(choice => {
      if(choice.outcome === 'accepted') showToast('App instalado com sucesso! 🎉', 'success');
      S.deferredPrompt = null;
      localStorage.setItem('pwa_dismissed', '1');
    });
  } else if(isIOS) {
    // iOS Safari — mostra instruções passo a passo
    showToast('No Safari: toque em ⬆️ → "Adicionar à Tela de Início" → "Adicionar"', 'info', 7000);
  } else {
    // Desktop
    showToast('No Chrome: clique no ícone ⊕ na barra de endereço para instalar', 'info', 5000);
  }
}

// Mostrar banner no iOS automaticamente (não tem beforeinstallprompt)
export const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
export const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;

// ======= EXPORTAR DADOS =======

// ---- Excel (CSV download) ----
export function exportExcel(tipo) {
  let rows = [], filename = '';

  if(tipo === 'clientes') {
    filename = 'clientes_' + (S.mercado === 'Todos' ? '' : S.mercado.toLowerCase() + '_') + new Date().toLocaleDateString('pt-BR').replace(/\//g,'-') + '.csv';
    rows.push(['Nome','Telefone','Email','Status','Potencial','Momento','Imóvel Origem','Imóvel Atual','Local','Origem','Mercado','Score','Dias Sem Atualizar','Observação','Procura: Tipo','Procura: Valor','Procura: Dormitórios','Procura: Região']);
    doMercado(S.DB).forEach(c => {
      const d = getDias(c);
      const sc = calcScore({...c, diasSemAtualiz: d});
      rows.push([
        c.nome||'', c.telefone||'', c.email||'', c.status||'', c.potencial||'',
        c.momento||'', c.imovelOrigem||'', c.imovelAtual||'', c.local||'',
        c.origem||'', mercadoDe(c), sc, d, c.obs||'',
        (c.procuraTipos||[]).join(', '), textoValor(c), textoDorms(c), c.procuraRegiao||''
      ]);
    });
  } else if(tipo === 'imoveis') {
    filename = 'imoveis_' + (S.mercado === 'Todos' ? '' : S.mercado.toLowerCase() + '_') + new Date().toLocaleDateString('pt-BR').replace(/\//g,'-') + '.csv';
    rows.push(['Nome/Edifício','Tipo','Unidade','Torre','Código','Bairro','Valor','Dormitórios','Banheiros','Suítes','Vagas','Mobiliado','Permuta','Parcelamento','Origem Proprietário','Mercado','Observação','Área m²','Situação','Link','Moeda','Cidade','Estado','Condomínio','Área total m²','Estágio','Valor anterior','Título do anúncio']);
    doMercado(S.IMOVEIS).forEach(im => {
      rows.push([
        im.nome||'', im.tipo||'', im.unidade||'', im.torre||'', im.codigo||'',
        im.bairro||'', im.valor||'', im.dorms||'', im.banheiros||'', im.suites||'',
        im.vagas||'', im.mobiliado||'', im.permuta||'', im.parcelamento||'',
        im.origemProp||'', mercadoDe(im), im.obs||'', im.area ? valorBR(im.area) : '', im.situacao||'', im.link||'',
        moedaDe(im), im.cidade||'', im.estado||'', im.condominio||'', im.areaTotal ? valorBR(im.areaTotal) : '', im.estagio||'', im.valorAnterior||'', im.titulo||''
      ]);
    });
  } else if(tipo === 'visitas') {
    filename = 'visitas_' + (S.mercado === 'Todos' ? '' : S.mercado.toLowerCase() + '_') + new Date().toLocaleDateString('pt-BR').replace(/\//g,'-') + '.csv';
    rows.push(['Cliente','Imóvel','Data','Endereço','Observação','Resultado','Observação do resultado']);
    S.VIS.filter(v => noMercado(S.DB.find(c => c.id === v.clienteId))).forEach(v => {
      rows.push([v.clienteNome||'', v.imovel||'', dataHoraBR(v.data), v.endereco||'', v.obs||'', v.resultado||'', v.resultadoObs||'']);
    });
  }

  const csv = rows.map(r =>
    r.map(val => {
      // texto comecando com = + - @ viraria formula no Excel; telefone com + continua como esta
      let s = String(val);
      if(typeof val === 'string' && /^[=+\-@\t\r]/.test(s) && !/^\+[\d\s().-]+$/.test(s)) s = "'" + s;
      return `"${s.replace(/"/g,'""')}"`;
    }).join(';')
  ).join('\n');

  const bom = '\uFEFF'; // BOM para Excel reconhecer UTF-8
  const blob = new Blob([bom + csv], {type:'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`${tipo} exportado em Excel! 📊`, 'success');
}

// ---- PDF (impressão via janela do browser) ----
export function exportPDF(tipo) {
  let title = '', html_content = '';
  const date = new Date().toLocaleDateString('pt-BR', {day:'2-digit',month:'long',year:'numeric'}) + (S.mercado === 'Todos' ? '' : ' — ' + S.mercado);

  if(tipo === 'clientes') {
    title = 'Lista de Clientes — ' + date;
    const rows = doMercado(S.DB).map(raw => {
      const c = escObj(raw);
      const d = getDias(c);
      const sc = calcScore({...c, diasSemAtualiz:d});
      const cl = calcClassif(c, sc);
      return `<tr>
        <td><strong>${c.nome||'—'}</strong></td>
        <td>${c.telefone||'—'}</td>
        <td>${c.status||'—'}</td>
        <td>${cl}</td>
        <td style="text-align:center">${sc}</td>
        <td>${c.imovelAtual||'—'}</td>
        <td>${c.local||'—'}</td>
        <td>${d}d</td>
      </tr>`;
    }).join('');
    html_content = `<table>
      <thead><tr>
        <th>Nome</th><th>Telefone</th><th>Status</th><th>Classificação</th>
        <th>Score</th><th>Imóvel Atual</th><th>Local</th><th>Sem Atualizar</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;

  } else if(tipo === 'imoveis') {
    title = 'Portfólio de Imóveis — ' + date;
    const rows = doMercado(S.IMOVEIS).map(escObj).map(im => `<tr>
      <td><strong>${im.nome||'—'}</strong>${im.situacao==='Vendido'?' (vendido)':''}</td>
      <td>${im.tipo||'—'}</td>
      <td>${im.unidade||'—'}</td>
      <td>${lugar(im)||'—'}</td>
      <td><strong>${preco(im)||'—'}</strong></td>
      <td>${im.dorms||'—'}</td>
      <td>${im.suites||'—'}</td>
      <td>${im.vagas||'—'}</td>
      <td>${im.mobiliado||'—'}</td>
    </tr>`).join('');
    html_content = `<table>
      <thead><tr>
        <th>Edifício</th><th>Tipo</th><th>Unidade</th><th>Localização</th>
        <th>Valor</th><th>Dorms</th><th>Suítes</th><th>Vagas</th><th>Mobiliado</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  const win = window.open('', '_blank');
  if(!win) { showToast('O navegador bloqueou a janela. Libere pop-ups para este site e tente de novo.', 'error'); return; }
  win.document.write(`<!DOCTYPE html><html><head>
    <meta charset="UTF-8">
    <title>${title}</title>
    <style>
      *{box-sizing:border-box;margin:0;padding:0}
      body{font-family:'Segoe UI',Arial,sans-serif;padding:30px;color:#1a1a1a;font-size:12px}
      h1{font-size:18px;margin-bottom:4px;color:#1a1a1a}
      .sub{font-size:11px;color:#666;margin-bottom:20px}
      table{width:100%;border-collapse:collapse}
      th{background:#1a1a2e;color:#e2b84b;padding:8px 10px;text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.5px}
      td{padding:7px 10px;border-bottom:1px solid #e8e8e8;vertical-align:top}
      tr:nth-child(even) td{background:#f9f9f9}
      .footer{margin-top:20px;font-size:10px;color:#999;text-align:right}
      @media print{body{padding:15px}}
    </style>
  </head><body>
    <h1>Realtor Pro CRM</h1>
    <div class="sub">${title} · João Lucas · CRECI/SC 49.088-F</div>
    ${html_content}
    <div class="footer">Gerado em ${new Date().toLocaleString('pt-BR')} · realtorprocrm</div>
  </body></html>`);
  win.document.close();
  setTimeout(() => win.print(), 500);
  showToast(`PDF gerado! 🖨️`, 'success');
}

export function showConfirm(title, msg, icon, callback) {
  S._confirmCallback = callback;
  document.getElementById('confirm-title').textContent = title;
  document.getElementById('confirm-msg').textContent = msg;
  document.getElementById('confirm-icon').textContent = icon || '🗑';
  document.getElementById('confirm-input').value = '';
  document.getElementById('confirm-ok-btn').disabled = true;
  document.getElementById('confirm-ok-btn').classList.remove('active');
  document.getElementById('confirm-overlay').classList.add('open');
  setTimeout(() => document.getElementById('confirm-input').focus(), 100);
}

export function onConfirmInput() {
  const val = document.getElementById('confirm-input').value.trim().toUpperCase();
  const ok = val === 'EXCLUIR';
  document.getElementById('confirm-ok-btn').disabled = !ok;
  document.getElementById('confirm-ok-btn').classList.toggle('active', ok);
}

export function closeConfirm() {
  document.getElementById('confirm-overlay').classList.remove('open');
  S._confirmCallback = null;
}

export function executeConfirm() {
  if(S._confirmCallback) S._confirmCallback();
  closeConfirm();
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { getDias, calcScore, calcClassif, calcPrio, calcGarg, buildWA, sc2c, initials, avClr, bSt, bCl, bPr, bGr, bPot, getRows, goTo, toggleSidebar, closeSidebar, toggleThemeDropdown, setLayout, setPalette, showToast, showPWABanner, dismissPWA, showPWAInstructions, isIOS, isStandalone, exportExcel, exportPDF, showConfirm, onConfirmInput, closeConfirm, executeConfirm });
