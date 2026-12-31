// Sala: sites. O que o imovel mostra nos dois sites (Brasil e Paraguai) e por que um publicado pode nao aparecer la.
import { S } from './estado.js';
import { semAcento } from './utilidades.js';

export const SITES = { br: 'Brasil', py: 'Paraguai' };
export const souAdmin = () => S.currentProfile?.nivel === 'admin';
const donoAdmin = im => im.userId === S.currentUser?.id ? souAdmin() : S._usuarios.find(u => u.id === im.userId)?.nivel === 'admin';
// a mesma regra do banco (public.imovel_no_site). '' = esta no site
export const foraDoSite = im => !im.publicado ? 'oculto' : im.situacao === 'Vendido' ? 'vendido' : /itap[eêé]ma/i.test([im.cidade, im.bairro, im.titulo].join(' ')) ? 'Itapema' : !im.sites?.length ? 'nenhum site marcado' : donoAdmin(im) ? '' : 'de outro corretor';
const AVISO = { vendido: 'Vendido não aparece nos sites.', Itapema: 'Itapema fica fora dos sites, então ele não aparece lá.', 'nenhum site marcado': 'Nenhum site está marcado, então ele não aparece.', 'de outro corretor': 'Nos sites só entram os imóveis do administrador.' };
export const avisoDoSite = im => AVISO[foraDoSite(im)] || '';
export function etiquetaSite(im) {
  const f = foraDoSite(im), um = im.sites?.length === 1 ? ` (${SITES[im.sites[0]]})` : '';
  return f ? `<span class="im-oculto">Oculto${f === 'oculto' || f === 'vendido' ? '' : ': ' + f}</span>` : `<span class="im-no-site">No site${um}</span>`;
}
// "Centro, Itajaí"; o bairro que ja traz a cidade nao repete
export const lugar = im => im.cidade && !semAcento(im.bairro||'').includes(semAcento(im.cidade)) ? [im.bairro, im.cidade].filter(Boolean).join(', ') : im.bairro || '';

// youtube.com/watch, youtu.be, shorts, embed, live ou so o codigo de 11 letras. Outra coisa = null
export function idDoVideo(s) {
  const t = String(s).trim(), certo = id => /^[\w-]{11}$/.test(id || '') ? id : null;
  if (certo(t)) return t;
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t), h = u.hostname.replace(/^(www|m|music)\./, '');
    if (h === 'youtu.be') return certo(u.pathname.split('/')[1]);
    if (!/^youtube(-nocookie)?\.com$/.test(h)) return null;
    return certo(/^\/watch\/?$/.test(u.pathname) ? u.searchParams.get('v') : /^\/(?:shorts|embed|live|v)\/([^/]+)/.exec(u.pathname)?.[1]);
  } catch (e) { return null; }
}
// uma linha por video; o que ja tinha titulo fica com ele. -> { videos } ou { ruim: a linha que nao serve }
export function lerVideos(texto, antes) {
  const videos = [];
  for (const linha of String(texto).split('\n').map(l => l.trim()).filter(Boolean)) {
    const id = idDoVideo(linha); if (!id) return { ruim: linha };
    if (!videos.some(v => v.id === id)) videos.push((antes || []).find(v => v.id === id) || { id, titulo: '' });
  }
  return { videos };
}
export const videosEmTexto = l => (l || []).map(v => 'https://youtu.be/' + v.id).join('\n');
Object.assign(window, { idDoVideo, foraDoSite });
