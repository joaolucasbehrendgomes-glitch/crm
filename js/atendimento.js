// Sala: atendimento. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';

import { esc, showToast } from './utilidades.js';
import { tabelaInteracoes, tabelaNotas } from './tabelas.js';



// ======= HISTÓRICO DE INTERAÇÕES =======
export const HIST_TYPES = [
  {key:'ligacao',   label:'📞 Ligação',   color:'#60a5fa'},
  {key:'whatsapp',  label:'💬 WhatsApp',  color:'#34d399'},
  {key:'email',     label:'✉️ E-mail',    color:'#a78bfa'},
  {key:'visita',    label:'🏠 Visita',    color:'#fbbf24'},
  {key:'reuniao',   label:'🤝 Reunião',   color:'#fb923c'},
  {key:'outro',     label:'📌 Outro',     color:'#94a3b8'},
];

export const interactionFromDB = row => ({ id: row.id, type: row.tipo, note: row.nota || '', date: row.created_at });

export const getInteractions = async (clientId) => {
  const { data, error } = await tabelaInteracoes().select('*').eq('cliente_id', clientId).order('created_at', { ascending: false });
  if(error) { console.error('getInteractions:', error.message); return []; }
  return (data || []).map(interactionFromDB);
};

export const saveInteraction = async (clientId, type, note) => {
  const now = new Date().toISOString();
  const { data, error } = await tabelaInteracoes().insert({
    id: crypto.randomUUID(),
    user_id: S.currentUser.id,
    cliente_id: clientId,
    tipo: type,
    nota: note.trim() || null,
    created_at: now
  }).select().single();
  if(error) { console.error('saveInteraction:', error.message); return null; }
  // Atualizar lastEdit do cliente em memória (UI)
  const ci = S.DB.findIndex(x => x.id === clientId);
  if(ci >= 0) S.DB[ci].lastEdit = now;
  return interactionFromDB(data);
};

export const deleteInteraction = async (clientId, itemId) => {
  const { error } = await tabelaInteracoes().delete().eq('id', itemId);
  if(error) { console.error('deleteInteraction:', error.message); return error; }
  return null;
};

export const getHistType = (key) => HIST_TYPES.find(t => t.key === key) || HIST_TYPES[5];

export function toggleHistForm(clientId) {
  const form = document.getElementById('hist-form-' + clientId);
  if(!form) return;
  form.classList.toggle('open');
  if(form.classList.contains('open')) {
    S.histSelType = 'ligacao';
    document.querySelectorAll('.hist-type-btn').forEach(b => {
      b.classList.toggle('sel', b.dataset.type === 'ligacao');
    });
    const noteEl = document.getElementById('hist-note-' + clientId);
    if(noteEl) { noteEl.value = ''; noteEl.focus(); }
  }
}

export function selectHistType(type) {
  S.histSelType = type;
  document.querySelectorAll('.hist-type-btn').forEach(b => {
    b.classList.toggle('sel', b.dataset.type === type);
  });
}

export async function addInteraction(clientId) {
  const noteEl = document.getElementById('hist-note-' + clientId);
  const note = noteEl ? noteEl.value.trim() : '';
  const saved = await saveInteraction(clientId, S.histSelType, note);
  if(!saved) { showToast('❌ Erro ao registrar interação.', 'error'); return; }
  const form = document.getElementById('hist-form-' + clientId);
  if(form) form.classList.remove('open');
  await renderInteractions(clientId);
  showToast('Interação registrada! ✅', 'success');
}

export async function removeInteraction(clientId, itemId) {
  const err = await deleteInteraction(clientId, itemId);
  if(err) { showToast('❌ Erro ao excluir interação.', 'error'); return; }
  await renderInteractions(clientId);
}

export async function renderInteractions(clientId) {
  const container = document.getElementById('hist-list-' + clientId);
  if(!container) return;
  const items = await getInteractions(clientId);
  if(!items.length) {
    container.innerHTML = '<div class="hist-empty">Nenhuma interação registrada ainda.</div>';
    return;
  }
  container.innerHTML = items.map(item => {
    const t = getHistType(item.type);
    const d = new Date(item.date);
    const dateStr = d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'}) +
      ' ' + d.toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
    return `<div class="hist-item">
      <div class="hist-dot" style="background:${t.color}18;border-color:${t.color}40">${t.label.split(' ')[0]}</div>
      <div class="hist-body">
        <div class="hist-meta">
          <span class="hist-type-lbl" style="color:${t.color}">${t.label.split(' ').slice(1).join(' ')}</span>
          <span class="hist-date">${dateStr}</span>
        </div>
        ${item.note ? `<div class="hist-note">${esc(item.note).replace(/\n/g,'<br>')}</div>` : ''}
      </div>
      <button class="hist-del-btn" onclick="removeInteraction('${clientId}','${item.id}')">✕</button>
    </div>`;
  }).join('');
}

// ======= NOTAS RÁPIDAS =======
export const noteFromDB = row => ({ id: row.id, text: row.texto, date: row.created_at });

export const getNotes = async (clientId) => {
  const { data, error } = await tabelaNotas().select('*').eq('cliente_id', clientId).order('created_at', { ascending: false });
  if(error) { console.error('getNotes:', error.message); return []; }
  return (data || []).map(noteFromDB);
};

export const saveNote = async (clientId, text) => {
  const { data, error } = await tabelaNotas().insert({
    id: crypto.randomUUID(),
    user_id: S.currentUser.id,
    cliente_id: clientId,
    texto: text.trim(),
    created_at: new Date().toISOString()
  }).select().single();
  if(error) { console.error('saveNote:', error.message); return null; }
  return noteFromDB(data);
};

export const deleteNote = async (clientId, noteId) => {
  const { error } = await tabelaNotas().delete().eq('id', noteId);
  if(error) { console.error('deleteNote:', error.message); return error; }
  return null;
};

export const fmtNoteDate = (iso) => {
  const d = new Date(iso);
  return d.toLocaleDateString('pt-BR', {day:'2-digit',month:'2-digit',year:'2-digit'}) +
    ' às ' + d.toLocaleTimeString('pt-BR', {hour:'2-digit',minute:'2-digit'});
};

export async function renderNotes(clientId) {
  const container = document.getElementById('nota-list-' + clientId);
  if(!container) return;
  const notas = await getNotes(clientId);
  if(!notas.length) {
    container.innerHTML = '<div class="nota-empty">Nenhuma nota ainda. Adicione a primeira acima ☝️</div>';
    return;
  }
  container.innerHTML = notas.map(n => `
    <div class="nota-item">
      <div class="nota-item-header">
        <span class="nota-item-date">📝 ${fmtNoteDate(n.date)}</span>
        <button class="nota-item-del" onclick="removeNote('${clientId}','${n.id}')">✕</button>
      </div>
      <div class="nota-item-text">${esc(n.text).replace(/\n/g,'<br>')}</div>
    </div>
  `).join('');
}

export async function addNote(clientId) {
  const el = document.getElementById('nota-input-' + clientId);
  if(!el) return;
  const text = el.value.trim();
  if(!text) { el.focus(); return; }
  const saved = await saveNote(clientId, text);
  if(!saved) { showToast('❌ Erro ao salvar nota.', 'error'); return; }
  el.value = '';
  await renderNotes(clientId);
  showToast('Nota salva! 📝', 'success');
}

export async function removeNote(clientId, noteId) {
  const err = await deleteNote(clientId, noteId);
  if(err) { showToast('❌ Erro ao excluir nota.', 'error'); return; }
  await renderNotes(clientId);
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { HIST_TYPES, interactionFromDB, getInteractions, saveInteraction, deleteInteraction, getHistType, toggleHistForm, selectHistType, addInteraction, removeInteraction, renderInteractions, noteFromDB, getNotes, saveNote, deleteNote, fmtNoteDate, renderNotes, addNote, removeNote });
