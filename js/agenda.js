// Sala: agenda. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';

import { buildWA, escObj, showConfirm, showToast } from './utilidades.js';
import { tabelaVisitas } from './tabelas.js';



// O campo de data da tela nao diz o fuso, e o banco leria "10:00" como hora de Londres (7h aqui).
// Vai para o banco o instante certo, no fuso do aparelho; a leitura ja volta para a hora local.
const emUTC = d => { const t = new Date(d||''); return isNaN(t) ? '' : t.toISOString(); };

// Converte visita para Supabase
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
  obs: row.obs||''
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
Object.assign(window, { visToSB, visFromSB, sbSaveVis, sbDeleteVis, renderCliSel, agendarVisita, salvarVisita, renderVisitas, deleteVis });
