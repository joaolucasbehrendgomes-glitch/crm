// Sala: agenda. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';

import { buildWA, esc, escObj, showConfirm, showToast } from './utilidades.js';
import { tabelaVisitas } from './tabelas.js';
import { comPrazo } from './ficha.js';



// O campo de data da tela nao diz o fuso, e o banco leria "10:00" como hora de Londres (7h aqui).
// Vai para o banco o instante certo, no fuso do aparelho; a leitura ja volta para a hora local.
const emUTC = d => { const t = new Date(d||''); return isNaN(t) ? '' : t.toISOString(); };

// Converte visita para Supabase. Sem o resultado, de proposito: ele so muda por guardarResultado, e gravar a visita nao pode apaga-lo
export const visToSB = v => ({
  id: v.id,
  user_id: S.currentUser?.id || null,
  cliente_id: v.clienteId||null,
  cliente_nome: v.clienteNome||'',
  imovel: v.imovel||null,
  data: emUTC(v.data),
  endereco: v.endereco||null,
  obs: v.obs||null
});

export const visFromSB = row => ({
  id: row.id,
  userId: row.user_id||null,
  clienteId: row.cliente_id||'',
  clienteNome: row.cliente_nome||'',
  imovel: row.imovel||'',
  data: row.data||'',
  endereco: row.endereco||'',
  obs: row.obs||'',
  resultado: row.resultado||'',
  resultadoObs: row.resultado_obs||''
});

export const sbSaveVis = async (v) => {
  const { error } = await tabelaVisitas().upsert(visToSB(v), { onConflict: 'id' });
  if(error) { console.error('sbSaveVis:', error.message); return error; }
  return null;
};

export const sbDeleteVis = async (id) => {
  const { data, error } = await tabelaVisitas().delete().eq('id', id).select('id');
  if(error) { console.error('sbDeleteVis:', error.message); return error; }
  if(!data || data.length === 0) return { message: 'sem permissão para excluir esta visita, ou ela já não existe' };
  return null;
};

// ======= RESULTADO DA VISITA =======
const RESULTADOS = ['Gostou', 'Ficou em dúvida', 'Não gostou', 'Não compareceu'];
let anotando = null;   // { id, resultado, obs, salvando, duvida }: um formulario aberto por vez; sobrevive a lista ser refeita
const campoVR = k => document.getElementById('vr-'+k);
const jaPassou = v => +new Date(v.data) <= Date.now();
function lerAnotacao(){ if(anotando && campoVR('res')){ anotando.resultado=campoVR('res').value; anotando.obs=campoVR('obs').value; } }

function blocoResultado(v){
  if(anotando?.id===v.id){
    const t=anotando.salvando?' disabled':'';
    return `<div class="vr-form">
      <select class="vs" id="vr-res" aria-label="Resultado da visita"${t}><option value="">${v.resultado?'Apagar o resultado':'Como foi?'}</option>${RESULTADOS.map(r=>`<option${r===anotando.resultado?' selected':''}>${r}</option>`).join('')}</select>
      <input type="text" class="vi" id="vr-obs" maxlength="500" aria-label="Observação do resultado" placeholder="Observação (opcional)" value="${esc(anotando.obs)}"${t}>
      <div class="lem-bts"><button class="btn-primary" id="vr-guardar" onclick="guardarResultado()"${t}>${anotando.salvando?'Guardando...':'Guardar'}</button><button class="btn-secondary" onclick="cancelarResultado()"${t}>Cancelar</button></div>
    </div>`;
  }
  if(!v.resultado && !jaPassou(v)) return '';
  return `<div class="vr-linha">${v.resultado?`<span><b>${esc(v.resultado)}</b>${v.resultadoObs?' · '+esc(v.resultadoObs):''}</span>`:''}<button class="btn-secondary" id="vr-abrir-${esc(v.id)}" onclick="abrirResultado('${esc(v.id)}')">${v.resultado?'Mudar resultado':'Anotar resultado'}</button></div>`;
}

export function abrirResultado(id){
  const v=S.VIS.find(x=>x.id===id); if(!v || anotando?.salvando) return;
  lerAnotacao();
  const antes=anotando, va=antes&&S.VIS.find(x=>x.id===antes.id);
  if(va && antes.id!==id && (antes.resultado!==va.resultado || antes.obs.trim()!==va.resultadoObs)){ showToast('Guarde ou cancele antes a anotação que está aberta.','error'); campoVR('res').focus(); return; }
  anotando=null;
  if(antes?.duvida) conferirResultado(antes.id);
  anotando={ id, resultado:v.resultado||'', obs:v.resultadoObs||'' };
  document.getElementById('visitas-list').querySelector('.vr-form')?.remove();   // o que estava em outro formulario nao passa para este
  renderVisitas(); campoVR('res').focus();
}

export function cancelarResultado(){
  if(!anotando || anotando.salvando) return;
  const { id, duvida }=anotando; anotando=null; renderVisitas(); campoVR('abrir-'+id)?.focus();
  if(duvida) conferirResultado(id);
}

// a internet caiu ao guardar e a pessoa desistiu: a tela mostra o que o banco tem, nao o que se supoe
async function conferirResultado(id){
  const era=S.VIS.find(v=>v.id===id);
  const { data, error }=await comPrazo(tabelaVisitas().select('resultado,resultado_obs').eq('id', id));
  if(S.VIS.find(v=>v.id===id)!==era) return;   // guardou de novo enquanto conferia: esta resposta ja esta velha
  if(error || !data?.length){ showToast('Não sei se o resultado foi guardado. Recarregue o CRM para conferir.','error',6000); return; }
  trocarResultado(id, data[0].resultado, data[0].resultado_obs);
}
function trocarResultado(id, resultado, obs){ S.VIS=S.VIS.map(v=>v.id===id?{...v, resultado:resultado||'', resultadoObs:obs||''}:v); renderVisitas(); }

export async function guardarResultado(){
  if(!anotando || anotando.salvando) return;
  lerAnotacao();
  const a=anotando, v=S.VIS.find(x=>x.id===a.id), resultado=a.resultado||null, obs=resultado&&a.obs.trim()||null;
  // vazio so vale para apagar um resultado que existe, sem texto novo escrito
  if(!resultado && (!(v.resultado||a.duvida) || (a.obs.trim() && a.obs.trim()!==v.resultadoObs))){ showToast('Escolha o resultado da visita.','error'); campoVR('res').focus(); return; }
  a.salvando=true; renderVisitas();
  let pedido=tabelaVisitas().update({ resultado, resultado_obs:obs }).eq('id', a.id);
  if(resultado) pedido=pedido.lte('data', new Date().toISOString());   // a secretaria pode ter remarcado depois que esta tela leu
  const { data, error }=await comPrazo(pedido.select('id'));
  a.salvando=false;
  if(error || !data?.length){
    console.error('guardarResultado:', error?.message||'nada mudou');
    if(error?.prazo) a.duvida=true;
    renderVisitas(); campoVR('guardar')?.focus();
    showToast(error?.prazo?'A internet não respondeu. Toque em Guardar de novo.':error?'❌ Não consegui guardar o resultado. Tente de novo.':'❌ Não consegui guardar: a visita pode ter sido remarcada ou apagada. Recarregue o CRM.','error',6000); return;
  }
  if(anotando===a) anotando=null;
  trocarResultado(a.id, resultado, obs); campoVR('abrir-'+a.id)?.focus();
  showToast(resultado?'Resultado guardado ✅':'Resultado apagado','success');
}
// voltou para a aba: uma visita pode ter passado enquanto isso
document.addEventListener('visibilitychange', () => { if(!document.hidden && !anotando && document.getElementById('view-visitas').classList.contains('active')) renderVisitas(); });

// ======= VISITAS =======
export function renderCliSel(){
  const sel=document.getElementById('v-cliente');
  const pdest=document.getElementById('preview-dest');
  if(sel) sel.innerHTML='<option value="">Selecione...</option>'+S.DB.map(escObj).map(c=>`<option value="${c.id}">${c.nome}</option>`).join('');
  if(pdest) pdest.innerHTML='<option value="">Selecione...</option>'+S.DB.filter(c=>c.email).map(escObj).map(c=>`<option value="${c.id}">${c.nome} — ${c.email}</option>`).join('');
}

export function agendarVisita(){
  const cid=document.getElementById('v-cliente').value, dv=document.getElementById('v-data').value;
  if(!cid){showToast('Selecione um cliente','error');return;}
  if(!dv){showToast('Selecione data e hora','error');return;}
  const c=S.DB.find(x=>x.id===cid);
  const dt=new Date(dv), dtE=new Date(dt.getTime()+3600000);
  const fmt=d=>d.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const im=document.getElementById('v-imovel').value.trim()||c.imovelAtual||'';
  const ttl=encodeURIComponent(`Visita: ${c.nome}${im?' — '+im:''}`);
  const det=encodeURIComponent(`Cliente: ${c.nome}\nTel: ${c.telefone||'—'}\nImóvel: ${im||'—'}\n${document.getElementById('v-obs').value.trim()?'Obs: '+document.getElementById('v-obs').value.trim():''}`);
  const loc=encodeURIComponent(document.getElementById('v-end').value.trim()||'');
  window.open(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${ttl}&dates=${fmt(dt)}/${fmt(dtE)}&details=${det}&location=${loc}`,'_blank');
  salvarVisita(true);
}

export async function salvarVisita(silent=false){
  const cid=document.getElementById('v-cliente').value, dv=document.getElementById('v-data').value;
  if(!cid||!dv){if(!silent)showToast('Preencha cliente e data','error');return;}
  const c=S.DB.find(x=>x.id===cid);
  const v={id:crypto.randomUUID(),clienteId:cid,clienteNome:c.nome,imovel:document.getElementById('v-imovel').value.trim()||c.imovelAtual||'',data:dv,endereco:document.getElementById('v-end').value.trim(),obs:document.getElementById('v-obs').value.trim()};
  S.VIS.push(v);
  const visErr=await sbSaveVis(v);
  if(visErr){ S.VIS=S.VIS.filter(x=>x.id!==v.id); renderVisitas(); showToast('❌ Erro ao salvar visita: '+visErr.message,'error'); return; }
  ['v-cliente','v-imovel','v-end','v-obs'].forEach(i=>document.getElementById(i).value='');
  document.getElementById('v-data').value='';
  renderVisitas(); if(!silent) showToast('Visita salva!','success');
}

export function renderVisitas(){
  lerAnotacao(); if(anotando && !S.VIS.some(v=>v.id===anotando.id)) anotando=null;
  const el=document.getElementById('visitas-list');
  if(!S.VIS.length){el.innerHTML='<div style="color:var(--text3);font-size:13px;padding:20px;text-align:center">Nenhuma visita agendada</div>';return;}
  el.innerHTML=[...S.VIS].sort((a,b)=>new Date(a.data)-new Date(b.data)).map(v=>{
    const dt=new Date(v.data);
    const dia=dt.getDate().toString().padStart(2,'0');
    const mes=dt.toLocaleDateString('pt-BR',{month:'short'});
    const hora=dt.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    const c=S.DB.find(x=>x.id===v.clienteId);
    const wl=c?buildWA(c.telefone):null;
    const h=escObj(v);
    const gt=encodeURIComponent(`Visita: ${v.clienteNome}${v.imovel?' — '+v.imovel:''}`);
    const gd=dt.toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    const ge=new Date(dt.getTime()+3600000).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
    return`<div class="vit">
      <div class="vdate"><div class="vday">${dia}</div><div class="vmon">${mes}</div></div>
      <div class="vinfo">
        <div class="vname">${h.clienteNome} · ${hora}</div>
        <div class="vsub">🏠 ${h.imovel||'—'}${h.endereco?' · 📍'+h.endereco:''}</div>
        ${h.obs?`<div class="vobs">${h.obs}</div>`:''}
        <div class="vlinks">
          <a href="https://calendar.google.com/calendar/render?action=TEMPLATE&text=${gt}&dates=${gd}/${ge}" target="_blank" class="vgcal">📅 Google Calendar</a>
          ${wl?`<a href="${wl}" target="_blank" class="wa-pill" style="font-size:10px;padding:3px 7px">💬 WA</a>`:''}
        </div>
        ${blocoResultado(v)}
      </div>
      <button class="vdel" onclick="deleteVis('${v.id}')">✕</button>
    </div>`;
  }).join('');
}

export async function deleteVis(id){
  showConfirm('Excluir visita?','Vai para a Lixeira, onde dá para restaurar por 30 dias.','📅', async ()=>{
    const delErr=await sbDeleteVis(id);
    if(delErr){showToast('❌ Não foi excluída: '+delErr.message,'error',5000);return;}
    S.VIS=S.VIS.filter(v=>v.id!==id);renderVisitas();
    showToast('Visita removida','success');
  });
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { visToSB, visFromSB, sbSaveVis, sbDeleteVis, renderCliSel, agendarVisita, salvarVisita, renderVisitas, deleteVis, abrirResultado, cancelarResultado, guardarResultado });
