// Sala: fotos do imovel. Ficam numa pasta privada do Supabase (<corretor>/<imovel>/<foto>.jpg); so abrem com endereco assinado, que vence.
import { S } from './estado.js';
import { _sb } from './config.js';
import { esc, showToast } from './utilidades.js';
import { pastaFotos, tabelaFotos } from './tabelas.js';
import { reduzirFoto } from './envio.js';
import { comPrazo } from './ficha.js';

const MAXIMO = 150, VALE = 3600, el = id => document.getElementById(id);
const enderecos = new Map();   // caminho -> { url, ate }
let naTela = [], tiradas = [], lendo = 0, aoAbrir = '';   // naTela: { caminho } ja guardada | { blob, url } escolhida agora; ganha caminho quando sobe
let soltas = new Set(), incerta = false;   // soltas: arquivos que subiram nesta ficha e o banco ainda nao conhece. incerta: a ultima gravacao ficou sem resposta

export async function assinar(caminhos) {
  const faltam = [...new Set(caminhos)].filter(c => !(enderecos.get(c)?.ate > Date.now()));
  for (let i = 0; i < faltam.length; i += 200) {
    const { data, error } = await pastaFotos().createSignedUrls(faltam.slice(i, i + 200), VALE);
    if (error) { console.error('fotos:', error.message); break; }
    for (const d of data) if (d.signedUrl) enderecos.set(d.path, { url: d.signedUrl, ate: Date.now() + (VALE - 300) * 1000 });
  }
  return caminhos.map(c => enderecos.get(c)?.url || '');
}
// todas as fotos dos imoveis, em paginas (o banco devolve no maximo 1000 linhas por pedido). -> Map imovel -> [caminhos], ou null se falhou
export async function lerFotos() {
  const l = new Map(), vistos = new Set();
  for (let n = 0; ;) {
    const { data, error } = await comPrazo(tabelaFotos().select('imovel_id,caminho').order('imovel_id').order('ordem').order('id').range(n, n + 999));
    if (error) { console.error('fotos dos imoveis:', error.message); return null; }
    if (!data.length) return l; n += data.length;
    for (const f of data) if (!vistos.has(f.caminho)) { vistos.add(f.caminho); if (l.has(f.imovel_id)) l.get(f.imovel_id).push(f.caminho); else l.set(f.imovel_id, [f.caminho]); }
  }
}
// poe as fotos nos lugares marcados com data-foto
export async function pintarFotos(dentro) {
  const imgs = [...dentro.querySelectorAll('img[data-foto]')]; if (!imgs.length) return;
  const urls = await assinar(imgs.map(i => i.dataset.foto));
  imgs.forEach((i, n) => { if (urls[n]) i.src = urls[n]; });
}

// ---- na ficha do imovel ----
export function abrirFotos(caminhos) { soltar(); naTela = (caminhos || []).map(caminho => ({ caminho })); tiradas = []; lendo = 0; soltas = new Set(); incerta = false; aoAbrir = lista(); desenhar(); }
const lista = () => naTela.map(f => f.caminho || f.url).join('|');
function soltar() { naTela.forEach(f => f.url && URL.revokeObjectURL(f.url)); }
// lazy: com 121 fotos o aparelho so baixa as que estao perto da tela
const quadro = (f, i) => `<div class="foto-item"><img alt="Foto ${i + 1}" loading="lazy" decoding="async" ${f.caminho ? `data-foto="${esc(f.caminho)}"` : `src="${f.url}"`}>${i ? `<button type="button" class="act-btn" data-capa="${i}" title="Usar como capa" aria-label="Usar a foto ${i + 1} como capa">⭐</button>` : '<span class="foto-capa">Capa</span>'}<button type="button" class="del-btn" data-tira="${i}" title="Tirar" aria-label="Tirar a foto ${i + 1}">✕</button></div>`;
function contar() { el('im-fotos-estado').value = lista() === aoAbrir ? '' : lista(); el('im-fotos-quantas').textContent = naTela.length ? ` (${naTela.length})` : ''; }   // o estado e para "Sair sem salvar?" perceber a mudanca
function desenhar() { const alvo = el('im-fotos'); alvo.innerHTML = naTela.map(quadro).join(''); contar(); pintarFotos(alvo); }
el('im-fotos').addEventListener('click', e => {
  const b = e.target.closest('[data-tira],[data-capa]'); if (!b) return;
  if (b.dataset.capa) naTela.unshift(...naTela.splice(Number(b.dataset.capa), 1));
  else { const [f] = naTela.splice(Number(b.dataset.tira), 1); if (f.caminho) tiradas.push(f.caminho); if (f.url) URL.revokeObjectURL(f.url); }
  desenhar();
});
export async function escolherFotos(campo) {
  const arqs = [...campo.files]; campo.value = ''; let ruins = 0; lendo++;
  const ficha = S.fichaImovel;
  try {
    for (const a of arqs) {
      if (naTela.length >= MAXIMO) { showToast(`No máximo ${MAXIMO} fotos por imóvel.`, 'error', 4000); break; }
      try {
        const bin = atob((await reduzirFoto(a)).split(',')[1]), blob = new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: 'image/jpeg' });
        if (ficha !== S.fichaImovel) return;   // a ficha fechou enquanto a foto era preparada
        naTela.push({ blob, url: URL.createObjectURL(blob) }); el('im-fotos').insertAdjacentHTML('beforeend', quadro(naTela.at(-1), naTela.length - 1)); contar();
      } catch (e) { ruins++; }
    }
  } finally { if (ficha === S.fichaImovel) lendo--; }
  if (ruins) showToast(ruins === 1 ? 'Não consegui ler uma das fotos.' : `Não consegui ler ${ruins} fotos.`, 'error', 4000);
}
export const lendoFotos = () => lendo > 0;
// sobe as novas. Se uma falhar, da erro; as que ja subiram ficam com o caminho e nao vao outra vez. -> a lista inteira de caminhos
export async function subirFotos(imovelId, dono, conta) {
  const todas = naTela, faltam = todas.filter(f => !f.caminho);
  for (const [i, f] of faltam.entries()) {
    conta(i + 1, faltam.length);
    const c = `${dono}/${imovelId}/${crypto.randomUUID()}.jpg`; soltas.add(c);
    const { error } = await comPrazo(pastaFotos().upload(c, f.blob, { contentType: 'image/jpeg' }), 60);
    if (error) { console.error('foto:', error.message); if (!error.prazo) soltas.delete(c); contar(); throw new Error('foto'); }
    f.caminho = c;
  }
  contar(); return todas.map(f => f.caminho);
}
async function apagarFotos(caminhos) { if (!caminhos.length) return; const { error } = await pastaFotos().remove(caminhos); if (error) console.error('apagar fotos:', error.message); }
// grava a lista no banco, que junta o que outro aparelho mudou depois de eram. So depois disso apaga os arquivos tirados. -> { fotos } ou { erro }
export async function gravarFotos(imovelId, quero, eram) {
  let fotos = quero;
  if (incerta || quero.join('|') !== eram.join('|')) {
    const { data, error } = await comPrazo(_sb.rpc('gravar_fotos_imovel', { p_imovel: imovelId, p_quero: quero, p_eram: [...new Set([...eram, ...tiradas])] }));   // tiradas: uma tentativa sem resposta pode ter posto a foto que agora saiu
    if (error || !Array.isArray(data)) { console.error('gravar_fotos_imovel:', error?.message || 'resposta estranha'); incerta = incerta || !error || !!error.prazo; return { erro: error?.message || 'sem resposta' }; }
    fotos = data;
  }
  apagarFotos([...new Set([...tiradas, ...soltas])].filter(c => !fotos.includes(c)));
  soltas = new Set(); tiradas = []; incerta = false; return { fotos };
}
export const fotosIncertas = () => incerta;
// a ficha fechou: o que subiu e nao foi gravado sai da pasta. Na duvida, fica
export function largarFotos() { if (!incerta) apagarFotos([...soltas]); soltas = new Set(); }

// ---- ver grande ----
export const fotosAbertas = () => el('fotos-overlay').classList.contains('open');
export function fecharFotos() { el('fotos-overlay').classList.remove('open'); el('fotos-lista').innerHTML = ''; }
export function verFotos(imovelId) {
  const im = S.IMOVEIS.find(x => x.id === imovelId); if (!im?.fotos?.length) return;
  el('fotos-lista').innerHTML = im.fotos.map((c, i) => `<img alt="Foto ${i + 1} de ${im.fotos.length}" loading="lazy" decoding="async" data-foto="${esc(c)}">`).join('');
  el('fotos-overlay').classList.add('open'); el('fotos-fechar').focus(); pintarFotos(el('fotos-lista'));
}
Object.assign(window, { escolherFotos, verFotos, fecharFotos });
