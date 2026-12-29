// Sala: texto. Monta o e-mail (nome, links, foto, aviso de SAIR). Contas puras: sem tela, sem banco e sem importar nada.
// O segundo e-mail automatico usa uma COPIA deste arquivo no servidor (funcoes/segundo-email/site): mudou aqui, copiar la. Um teste confere.
const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
export function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0];
  return /^\p{L}[\p{L}'’-]+$/u.test(p) ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '';
}
// {nome} = primeiro nome. Sem nome (ou nome estranho): no comeco da frase leva junto a virgula seguinte e poe maiuscula; no meio, a virgula anterior. Nunca engole quebra de linha
export function porNome(s, nome) { const n = primeiroNome(nome); return (n ? String(s).replaceAll('{nome}', () => n) : String(s).replace(/(^|\n|[.!?][ \t]+)\{nome\}[ \t]*[,!:]?[ \t]*(\p{L}?)/gu, (_, a, l) => a + l.toUpperCase()).replace(/,?[ \t]*\{nome\}/g, '')).trim(); }
export const EM2_SAIDA = 'Se preferir não receber mais meus e-mails, é só responder SAIR.';
const IMG = '<img src="cid:foto@crm" alt="Foto" width="600" style="display:block;width:100%;max-width:600px;height:auto;margin:0 0 20px">';
// {foto} no texto diz onde a foto entra (so a primeira vale); sem a marca, a foto abre o e-mail. A marca nunca sai escrita
const MARCA = /\s*\{foto\}\s*/;
export const semMarca = t => t.split(MARCA).filter(Boolean).join('\n\n');
// no e-mail o link aparece em palavras: ele passa pela contagem de cliques, e mostrar um endereco abrindo por outro parece golpe. O numero depois de "WhatsApp" abre a conversa
const nomeDoLink = u => /^https?:\/\/(wa\.me|api\.whatsapp\.com)\//.test(u) ? 'Me chama no WhatsApp' : /^https?:\/\/(www\.)?joaolucasjurere\.com\.br\/?$/.test(u) ? 'Ver o meu site' : 'Abrir o link';
const LINKS = /\b(?:https?:\/\/|www\.)(?=[^\s<.,;:!?)&])(?:(?!&(?:quot|lt|gt|#39);)[^\s<])+|(WhatsApp:?[ \t]*)(\(?\d{2}\)?[ \t]?9[ \t]?\d{4}[- ]?\d{4})(?!\d)/gi;
const emHtml = t => esc(t).replace(LINKS, (u, antes, fone) => { if (fone) return `${antes}<a href="https://wa.me/55${fone.replace(/\D/g, '')}">${fone}</a>`; const fim = /(?:&amp;|[.,;:!?)])*$/.exec(u)[0], l = fim ? u.slice(0, -fim.length) : u, h = /^www\./i.test(l) ? 'https://' + l : l; return `<a href="${h}">${nomeDoLink(h)}</a>${fim}`; }).replace(/\r?\n/g, '<br>');
export const em2Html = (texto, comFoto) => {
  const m = comFoto && MARCA.exec(texto), antes = m ? texto.slice(0, m.index) : '', depois = m ? texto.slice(m.index + m[0].length) : texto;
  return '<div style="font:16px/1.6 Arial,sans-serif;color:#2b2b2b;background:#ffffff;max-width:600px">' + (antes ? emHtml(semMarca(antes)) + '<br><br>' : '') + (comFoto ? IMG : '') + emHtml(semMarca(depois)) + '</div>';
};
