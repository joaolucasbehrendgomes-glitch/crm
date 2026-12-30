// Sala: documentos do imovel (escritura, matricula, contrato). Pasta privada: so quem cadastrou o imovel (ou o admin) ve. Cada acao vale na hora.
import { S } from './estado.js';
import { esc, showConfirm, showToast } from './utilidades.js';
import { pastaDocumentos, tabelaDocumentos } from './tabelas.js';
import { comPrazo } from './ficha.js';
import { podeEditarImovel, renderImoveis } from './imoveis.js';

const MAXIMO = 10 * 1048576, VALE = 3600, el = id => document.getElementById(id);
const TIPOS = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', doc: 'application/msword', xls: 'application/vnd.ms-excel',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
const fim = nome => (/\.([a-z0-9]{2,5})$/i.exec(nome) || [])[1]?.toLowerCase();
const tamanho = b => b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
let aberto = null, pedido = 0, subindo = false;   // aberto: id do imovel na janela

export const quantosDocumentos = id => S.DOCUMENTOS.get(id) || 0;
// so a contagem, para o botao do cartao
export async function contarDocumentos() {
  const { data, error } = await tabelaDocumentos().select('imovel_id').range(0, 9999);
  if (error) { console.error('documentos:', error.code || ''); return; }
  const m = new Map(); data.forEach(d => m.set(d.imovel_id, (m.get(d.imovel_id) || 0) + 1)); S.DOCUMENTOS = m;
}
export const documentosAbertos = () => el('docs-overlay').classList.contains('open');
export function fecharDocumentos() { if (subindo) { showToast('Espere o documento terminar de subir.', 'info', 3000); return; } aberto = null; pedido++; el('docs-overlay').classList.remove('open'); el('docs-lista').innerHTML = ''; }
export function verDocumentos(id) {
  const im = S.IMOVEIS.find(x => x.id === id); if (!im || !podeEditarImovel(im)) return;
  aberto = id; el('docs-estado').textContent = ''; el('docs-titulo').textContent = 'Documentos · ' + im.nome; el('docs-lista').innerHTML = '<div class="cx-vazio">Abrindo...</div>';
  el('docs-overlay').classList.add('open'); el('docs-fechar').focus(); return listar();
}
async function listar() {
  const id = aberto, meu = ++pedido, vale = () => meu === pedido && aberto === id;
  const { data, error } = await tabelaDocumentos().select('id,imovel_id,nome,caminho,tamanho,created_at').eq('imovel_id', id).order('created_at', { ascending: false }).order('id');
  if (!vale()) return;
  if (error) { console.error('documentos:', error.code || ''); el('docs-lista').innerHTML = '<div class="cx-vazio">Não consegui ler os documentos. Feche e abra de novo.</div>'; return; }
  const l = data.filter(d => d.imovel_id === id); let urls = new Map();
  if (l.length) { const r = await pastaDocumentos().createSignedUrls(l.map(d => d.caminho), VALE); if (!vale()) return; if (r.error) console.error('documentos:', r.error.message); else urls = new Map(r.data.map(x => [x.path, x.signedUrl])); }
  if (quantosDocumentos(id) !== l.length) { S.DOCUMENTOS.set(id, l.length); renderImoveis(); }
  el('docs-lista').innerHTML = l.map(d => `<div class="rep-item"><div style="min-width:0"><b class="doc-nome">${esc(d.nome)}</b><div class="ait-sub">${tamanho(d.tamanho)} · ${new Date(d.created_at).toLocaleDateString('pt-BR')}</div></div><div class="cx-bts" style="margin:0">
    ${urls.get(d.caminho) ? `<a class="btn-secondary" style="text-decoration:none" href="${esc(urls.get(d.caminho))}" target="_blank" rel="noopener noreferrer">Abrir</a>` : '<span class="ait-sub">não abriu</span>'}<button class="btn-secondary" data-apaga="${esc(d.id)}">Apagar</button></div></div>`).join('') || '<div class="cx-vazio">Nenhum documento ainda.</div>';
  el('docs-lista').querySelectorAll('[data-apaga]').forEach(b => b.onclick = () => apagar(l.find(d => d.id === b.dataset.apaga)));
}
// o arquivo fica guardado: pela Lixeira da para trazer de volta
function apagar(d) {
  showConfirm('Apagar documento?', `"${d.nome}" vai para a Lixeira, onde dá para restaurar por 30 dias.`, '📎', async () => {
    const { data, error } = await comPrazo(tabelaDocumentos().delete().eq('id', d.id).select('id'));
    if (error || !data?.length) { console.error('documentos:', error?.code || 'nada apagado'); showToast('❌ Não foi apagado. Tente de novo.', 'error'); } else showToast('Documento na Lixeira ✅', 'success');
    if (aberto === d.imovel_id) await listar();
  });
}
export async function escolherDocumentos(campo) {
  const arqs = [...campo.files], id = aberto; campo.value = ''; if (!arqs.length || !id || subindo) return;
  const nao = []; let postos = 0; subindo = true; campo.disabled = true;
  try {
    for (const [i, a] of arqs.entries()) {
      const f = fim(a.name), tipo = TIPOS[f];
      if (!tipo) { nao.push(`${a.name}: use PDF, foto, Word ou Excel`); continue; }
      if (!a.size || a.size > MAXIMO) { nao.push(`${a.name}: ${a.size ? 'passa de 10 MB' : 'está vazio'}`); continue; }
      el('docs-estado').textContent = `Subindo ${i + 1} de ${arqs.length}...`;
      const caminho = `${S.currentUser.id}/${id}/${crypto.randomUUID()}.${f}`;
      const s = await comPrazo(pastaDocumentos().upload(caminho, new Blob([a], { type: tipo }), { contentType: tipo }), 120);
      if (s.error) { console.error('documento:', s.error.message); nao.push(`${a.name}: não subiu`); continue; }
      const g = await comPrazo(tabelaDocumentos().insert({ imovel_id: id, user_id: S.currentUser.id, nome: a.name.trim().slice(-200), caminho, tamanho: a.size }));
      if (g.error) { console.error('documento:', g.error.message); nao.push(`${a.name}: não foi guardado`); if (!g.error.prazo) await pastaDocumentos().remove([caminho]); continue; }   // sem resposta: pode ter gravado, o arquivo fica
      postos++;
    }
  } finally { subindo = false; campo.disabled = false; el('docs-estado').textContent = nao.join(' · '); }
  if (postos) showToast(postos === 1 ? 'Documento guardado ✅' : `${postos} documentos guardados ✅`, 'success');
  if (aberto === id) await listar();
}
Object.assign(window, { verDocumentos, fecharDocumentos, escolherDocumentos });
