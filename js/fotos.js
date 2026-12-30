// Sala: fotos do imovel. Ficam numa pasta privada do Supabase (<corretor>/<imovel>/<foto>.jpg); so abrem com endereco assinado, que vence.
import { S } from './estado.js';
import { esc, showToast } from './utilidades.js';
import { pastaFotos } from './tabelas.js';
import { reduzirFoto } from './envio.js';
import { comPrazo } from './ficha.js';

const MAXIMO = 20, VALE = 3600, el = id => document.getElementById(id);
const enderecos = new Map();   // caminho -> { url, ate }
let naTela = [], tiradas = [], lendo = 0;   // naTela: { caminho } ja guardada | { blob, url } escolhida agora

export async function assinar(caminhos) {
  const faltam = [...new Set(caminhos)].filter(c => !(enderecos.get(c)?.ate > Date.now()));
  for (let i = 0; i < faltam.length; i += 200) {
    const { data, error } = await pastaFotos().createSignedUrls(faltam.slice(i, i + 200), VALE);
    if (error) { console.error('fotos:', error.message); break; }
    for (const d of data) if (d.signedUrl) enderecos.set(d.path, { url: d.signedUrl, ate: Date.now() + (VALE - 300) * 1000 });
  }
  return caminhos.map(c => enderecos.get(c)?.url || '');
}
// poe as fotos nos lugares marcados com data-foto
export async function pintarFotos(dentro) {
  const imgs = [...dentro.querySelectorAll('img[data-foto]')]; if (!imgs.length) return;
  const urls = await assinar(imgs.map(i => i.dataset.foto));
  imgs.forEach((i, n) => { if (urls[n]) i.src = urls[n]; });
}

// ---- na ficha do imovel ----
export function abrirFotos(caminhos) { soltar(); naTela = (caminhos || []).map(caminho => ({ caminho })); tiradas = []; lendo = 0; desenhar(); }
function soltar() { naTela.forEach(f => f.url && URL.revokeObjectURL(f.url)); }
function desenhar() {
  const alvo = el('im-fotos');
  alvo.innerHTML = naTela.map((f, i) => `<div class="foto-item"><img alt="Foto ${i + 1}" ${f.caminho ? `data-foto="${esc(f.caminho)}"` : `src="${f.url}"`}>${i ? `<button type="button" class="act-btn" data-capa="${i}" title="Usar como capa" aria-label="Usar a foto ${i + 1} como capa">⭐</button>` : '<span class="foto-capa">Capa</span>'}<button type="button" class="del-btn" data-tira="${i}" title="Tirar" aria-label="Tirar a foto ${i + 1}">✕</button></div>`).join('');
  alvo.querySelectorAll('[data-tira]').forEach(b => b.onclick = () => { const [f] = naTela.splice(Number(b.dataset.tira), 1); if (f.caminho) tiradas.push(f.caminho); else URL.revokeObjectURL(f.url); desenhar(); });
  alvo.querySelectorAll('[data-capa]').forEach(b => b.onclick = () => { naTela.unshift(...naTela.splice(Number(b.dataset.capa), 1)); desenhar(); });
  el('im-fotos-estado').value = naTela.map(f => f.caminho || f.url).join('|');   // para "Sair sem salvar?" perceber a mudanca
  pintarFotos(alvo);
}
export async function escolherFotos(campo) {
  const arqs = [...campo.files]; campo.value = ''; let ruins = 0; lendo++;
  const ficha = S.fichaImovel;
  try {
    for (const a of arqs) {
      if (naTela.length >= MAXIMO) { showToast(`No máximo ${MAXIMO} fotos por imóvel.`, 'error', 4000); break; }
      try {
        const bin = atob((await reduzirFoto(a)).split(',')[1]), blob = new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: 'image/jpeg' });
        if (ficha !== S.fichaImovel) return;   // a ficha fechou enquanto a foto era preparada
        naTela.push({ blob, url: URL.createObjectURL(blob) }); desenhar();
      } catch (e) { ruins++; }
    }
  } finally { if (ficha === S.fichaImovel) lendo--; }
  if (ruins) showToast(ruins === 1 ? 'Não consegui ler uma das fotos.' : `Não consegui ler ${ruins} fotos.`, 'error', 4000);
}
export const lendoFotos = () => lendo > 0;
// sobe as novas; se uma falhar, tira as que ja subiram e avisa quem chamou. -> { caminhos, novas }
export async function subirFotos(imovelId, dono, conta) {
  const novas = [], caminhos = [], lista = [...naTela], total = lista.filter(f => !f.caminho).length;
  for (const f of lista) {
    if (f.caminho) { caminhos.push(f.caminho); continue; }
    conta(novas.length + 1, total);
    const c = `${dono}/${imovelId}/${crypto.randomUUID()}.jpg`;
    const { error } = await comPrazo(pastaFotos().upload(c, f.blob, { contentType: 'image/jpeg' }), 60);
    if (error) { console.error('foto:', error.message); apagarFotos(novas); throw new Error('foto'); }
    novas.push(c); caminhos.push(c);
  }
  return { caminhos, novas };
}
export async function apagarFotos(caminhos) { if (!caminhos.length) return; const { error } = await pastaFotos().remove(caminhos); if (error) console.error('apagar fotos:', error.message); }
// nao se sabe se o imovel salvou: as que subiram ficam, para o proximo Salvar nao mandar outra vez
export function manterFotos(caminhos) { soltar(); naTela = caminhos.map(caminho => ({ caminho })); desenhar(); }
export const fotosTiradas = () => [...tiradas];

// ---- ver grande ----
export const fotosAbertas = () => el('fotos-overlay').classList.contains('open');
export function fecharFotos() { el('fotos-overlay').classList.remove('open'); el('fotos-lista').innerHTML = ''; }
export function verFotos(imovelId) {
  const im = S.IMOVEIS.find(x => x.id === imovelId); if (!im?.fotos?.length) return;
  el('fotos-lista').innerHTML = im.fotos.map((c, i) => `<img alt="Foto ${i + 1} de ${im.fotos.length}" data-foto="${esc(c)}">`).join('');
  el('fotos-overlay').classList.add('open'); el('fotos-fechar').focus(); pintarFotos(el('fotos-lista'));
}
Object.assign(window, { escolherFotos, verFotos, fecharFotos });
