// Sala: montar. Monta o e-mail de uma campanha para uma pessoa. Contas puras: sem tela e sem banco.
// A funcao "campanhas" usa uma COPIA deste arquivo, de texto.js e de nomes.js no servidor (funcoes/campanhas/site): mudou aqui, copiar la. Um teste confere.
import { amigoDe, nomeCerto, porTrato } from './nomes.js';
import { EM2_SAIDA, em2Html, porNome, semMarca } from './texto.js';

// {Meu amigo} = "Meu amigo" ou "Minha amiga". Sem certeza, a marca sai com a virgula e a frase comeca em maiuscula
export function porAmigo(t, nome) { const a = amigoDe(nome); return a ? t.replace(/\{meu amigo\}/gi, a) : t.replace(/\{meu amigo\}[ \t]*,?[ \t]*(\p{L}?)/giu, (_, l) => l.toUpperCase()); }
// o banco confere a mesma coisa (campanhas.sql)
export const marcaErradaCampanha = (assunto, corpo) => /[{}]/.test(String(assunto).replace(/\{(?:nome|como vai|o senhor|Meu amigo)\}/g, '')) || /[{}]/.test(String(corpo).replace(/\{(?:nome|como vai|o senhor|Meu amigo|foto)\}/g, ''));

const esc = t => String(t).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
// sair = endereco que tira a pessoa da lista. Vai no fim de TODO e-mail de campanha
export function montarCampanha({ assunto, corpo, foto }, nomeDaFicha, sair) {
  const nome = nomeCerto(nomeDaFicha), por = t => porTrato(porNome(porAmigo(t, nome), nome), nome), texto = por(corpo).trim() + '\n\n' + EM2_SAIDA;
  const html = em2Html(texto, foto || null), fim = html.lastIndexOf('</div>');
  return { assunto: por(assunto).replace(/\s+/g, ' ').trim(), texto: semMarca(texto) + `\nOu toque aqui para sair: ${sair}`, html: html.slice(0, fim) + `<br><a href="${esc(sair)}" style="color:#5c5c5c;text-decoration:underline">Não quero mais receber</a>` + html.slice(fim) };
}
