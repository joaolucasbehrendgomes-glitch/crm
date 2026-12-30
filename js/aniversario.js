// Sala: aniversario do cliente. So avisa o corretor no painel: nada e enviado, e o WhatsApp abre sem texto.
// No banco: 'AAAA-MM-DD', ou '--MM-DD' quando nao se sabe o ano.
import { S } from './estado.js';
import { buildWA, esc } from './utilidades.js';
import { noMercado } from './mercado.js';

const z = n => String(n).padStart(2, '0'), bissexto = a => new Date(a, 1, 29).getMonth() === 1;

// "15/03" ou "15/03/1980" vira o texto do banco. null = vazio; undefined = nao deu para entender
export function lerNascimento(texto, hoje = new Date()) {
  const t = String(texto || '').trim(); if (!t) return null;
  const p = /^(\d{1,2})([/.-])(\d{1,2})(?:\2(\d{4}))?$/.exec(t); if (!p) return undefined;
  const dia = Number(p[1]), mes = Number(p[3]), ano = p[4] && Number(p[4]), d = new Date(ano || 2000, mes - 1, dia);   // 2000 e bissexto: sem ano, 29/02 vale
  if (d.getMonth() !== mes - 1 || d.getDate() !== dia || (ano && (ano < 1900 || d > hoje))) return undefined;
  return `${ano || '-'}-${z(mes)}-${z(dia)}`;
}
export const textoNascimento = v => v ? `${v.slice(-2)}/${v.slice(-5, -3)}${v[0] === '-' ? '' : '/' + v.slice(0, 4)}` : '';

// pelo relogio do aparelho; quem nasceu em 29/02 aparece em 28/02 nos anos comuns
export function fazHoje(v, d = new Date()) {
  if (!v) return false;
  const dia = v.slice(-5) === '02-29' && !bissexto(d.getFullYear()) ? '02-28' : v.slice(-5);
  return dia === `${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
const idade = v => { const n = v[0] === '-' ? 0 : new Date().getFullYear() - Number(v.slice(0, 4)); return n > 0 ? `Faz ${n} ano${n > 1 ? 's' : ''}` : ''; };

export function renderAniversarios() {
  const alvo = document.getElementById('dash-aniversarios'); if (!alvo) return;
  const l = S.DB.filter(c => c.userId === S.currentUser?.id && noMercado(c) && fazHoje(c.nascimento)).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  alvo.hidden = !l.length;
  alvo.innerHTML = l.length ? '<div class="dash-sub">🎂 Aniversário hoje</div><div class="aniv-lista">' + l.map(c => { const wa = buildWA(c.telefone); return `<div class="ait lem-item" data-id="${esc(c.id)}"><div class="ait-info"><button class="lem-nome">${esc(c.nome)}</button><div class="ait-sub">${idade(c.nascimento)}</div></div>
  ${wa ? `<div class="lem-bts"><a href="${wa}" target="_blank" rel="noopener" class="dbt dbt-wa">💬 WhatsApp</a></div>` : ''}</div>`; }).join('') + '</div>' : '';
  alvo.onclick = e => { if (e.target.closest('.lem-nome')) window.abrirFicha(e.target.closest('.lem-item').dataset.id); };
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) renderAniversarios(); });   // a aba ficou aberta de um dia para o outro
Object.assign(window, { lerNascimento, fazHoje });
