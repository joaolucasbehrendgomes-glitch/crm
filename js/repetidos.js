// Sala: cliente repetido. Avisa no cadastro manual quando nome, telefone ou e-mail ja existem. So avisa: quem decide e o corretor.
import { S } from './estado.js';
import { esc, semAcento } from './utilidades.js';
import { sairDaFicha } from './ficha.js';
import { abrirFicha, closeModal, saveClient } from './clientes.js';
import { juntarConversa } from './caixa.js';

const el = id => document.getElementById(id);
const nomeLimpo = n => semAcento(n || '').replace(/\([^)]*\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/ (?:d[aeo]s?|e)(?= )/g, '').trim();
// so nome completo: "Maria" sozinha avisaria em quase todo cadastro
const nomeCompleto = n => { const l = nomeLimpo(n); return l.includes(' ') && l !== 'lead sem nome' ? l : ''; };
const emailLimpo = e => String(e || '').trim().toLowerCase();
// "+55 (48) 99999-0000", "48 9999-0000" e "99990000" sao a mesma pessoa; DDD diferente nao e. O campo pode ter dois numeros.
export function telefones(t) {
  return String(t || '').replace(/\(0\)/g, '').split(/[/;,|]|\s(?:e|ou)\s/i).map(p => {
    const cru = p.replace(/\D/g, '');
    let d = cru.replace(/^0+/, '');
    if (/^0[1-9]/.test(cru) && /^\d{12,13}$/.test(d) && !d.startsWith('595') && !d.startsWith('55')) d = d.slice(2);   // 0 + operadora + DDD
    d = d.replace(/^5950/, '595');
    d = d.replace(/^550(?=\d{10,11}$)/, '55');   // +55 (048)
    if (/^55\d{10,11}$/.test(d)) d = d.slice(2);
    return d.length >= 8 ? { fim: d.slice(-8), ddd: d.length === 10 || d.length === 11 ? d.slice(0, 2) : d.length > 11 ? d.slice(0, -8) : '' } : null;
  }).filter(Boolean);
}
const mesmoTelefone = (a, b) => a.some(x => b.some(y => x.fim === y.fim && (!x.ddd || !y.ddd || x.ddd === y.ddd)));

// -> [{ c, por: ['telefone', 'nome'] }], o mais certo primeiro
export function repetidos({ nome, telefone, email }, lista = S.DB, eu = S.currentUser?.id) {
  const n = nomeCompleto(nome), t = telefones(telefone), e = emailLimpo(email);
  return lista.filter(c => !eu || !c.userId || c.userId === eu).map(c => ({ c, por: [
    t.length && mesmoTelefone(t, telefones(c.telefone)) && 'telefone',
    e && e === emailLimpo(c.email) && 'e-mail',
    n && n === nomeCompleto(c.nome) && 'nome',
  ].filter(Boolean) })).filter(r => r.por.length).sort((a, b) => b.por.length - a.por.length || (a.por[0] === 'nome') - (b.por[0] === 'nome'));
}
const daTela = () => ({ nome: el('f-nome').value, telefone: el('f-tel').value, email: el('f-email').value });
const porque = r => 'mesmo ' + r.por.join(', ').replace(/, ([^,]*)$/, ' e $1');

// na edicao: nunca a propria ficha, e so pelo dado que mudou agora (dois clientes antigos com o mesmo nome nao travam cada edicao)
function daFicha() {
  const novo = daTela(); if (!S.editId) return repetidos(novo);
  const antes = S.DB.find(c => c.id === S.editId) || {};
  if (nomeCompleto(novo.nome) === nomeCompleto(antes.nome)) novo.nome = '';
  if (emailLimpo(novo.email) === emailLimpo(antes.email)) novo.email = '';
  const chave = t => JSON.stringify(telefones(t)); if (chave(novo.telefone) === chave(antes.telefone)) novo.telefone = '';
  return repetidos(novo).filter(r => r.c.id !== S.editId);
}
// aviso ja na ficha, ao sair do campo
export function avisarRepetido() {
  const a = el('f-repetido'), r = daFicha();
  a.hidden = !r.length;
  a.textContent = r.length ? `⚠️ Já existe: ${r[0].c.nome} (${porque(r[0])})${r.length > 1 ? ` e mais ${r.length - 1}` : ''}` : '';
}

// true = achou e perguntou; quem chamou para por ai
export function perguntarRepetido() {
  const r = daFicha(); if (!r.length) return false;
  const conversa = S.conversaPendente;
  el('repetido-lista').innerHTML = r.slice(0, 5).map(({ c, por }) => `<div class="rep-item"><div><b>${esc(c.nome)}</b><div class="ait-sub">${esc([c.telefone, c.email, c.status].filter(Boolean).join(' · '))}</div><div class="ait-sub">${porque({ por })}</div></div>
    <button class="btn-secondary" data-id="${esc(c.id)}">${conversa ? 'Juntar a este' : 'Abrir ficha'}</button></div>`).join('') + (r.length > 5 ? `<div class="ait-sub">e mais ${r.length - 5}</div>` : '');
  el('repetido-lista').querySelectorAll('button').forEach(b => b.onclick = async () => {
    fecharRepetido();
    if (conversa) { sairDaFicha('modal-overlay', async () => { if (await juntarConversa(conversa, b.dataset.id)) closeModal(); }); return; }
    sairDaFicha('modal-overlay', () => { closeModal(); abrirFicha(b.dataset.id); });
  });
  el('repetido-overlay').classList.add('open'); el('repetido-voltar').focus();
  return true;
}
export const repetidoAberto = () => el('repetido-overlay').classList.contains('open');
export function fecharRepetido() { el('repetido-overlay').classList.remove('open'); }
export function salvarMesmoAssim() { fecharRepetido(); return saveClient(true); }

Object.assign(window, { avisarRepetido, fecharRepetido, salvarMesmoAssim });
