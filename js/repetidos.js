// Sala: cliente repetido. Avisa no cadastro manual quando nome, telefone ou e-mail ja existem. So avisa: quem decide e o corretor.
import { S } from './estado.js';
import { esc, semAcento } from './utilidades.js';
import { sairDaFicha } from './ficha.js';
import { abrirFicha, closeModal, saveClient } from './clientes.js';
import { juntarConversa } from './caixa.js';

const el = id => document.getElementById(id);
const nomeLimpo = n => semAcento(n || '').replace(/[^a-z0-9]+/g, ' ').trim();
const emailLimpo = e => String(e || '').trim().toLowerCase();
// "+55 (48) 99999-0000", "48 9999-0000" e "99990000" sao a mesma pessoa; DDD diferente nao e. O campo pode ter dois numeros.
export function telefones(t) {
  return String(t || '').replace(/\(0\)/g, '').split(/[/;,|]|\s(?:e|ou)\s/i).map(p => {
    let d = p.replace(/\D/g, '').replace(/^0+/, '');
    d = d.replace(/^5950/, '595');
    if (/^55\d{10,11}$/.test(d)) d = d.slice(2);
    return d.length >= 8 ? { fim: d.slice(-8), ddd: d.length === 10 || d.length === 11 ? d.slice(0, 2) : d.length > 11 ? d.slice(0, -8) : '' } : null;
  }).filter(Boolean);
}
const mesmoTelefone = (a, b) => a.some(x => b.some(y => x.fim === y.fim && (!x.ddd || !y.ddd || x.ddd === y.ddd)));

// -> [{ c, por: ['telefone', 'nome'] }], o mais certo primeiro
export function repetidos({ nome, telefone, email }, lista = S.DB, eu = S.currentUser?.id) {
  const n = nomeLimpo(nome), t = telefones(telefone), e = emailLimpo(email);
  return lista.filter(c => !eu || !c.userId || c.userId === eu).map(c => ({ c, por: [
    t.length && mesmoTelefone(t, telefones(c.telefone)) && 'telefone',
    e && e === emailLimpo(c.email) && 'e-mail',
    n && n !== 'lead sem nome' && n === nomeLimpo(c.nome) && 'nome',
  ].filter(Boolean) })).filter(r => r.por.length).sort((a, b) => b.por.length - a.por.length || (a.por[0] === 'nome') - (b.por[0] === 'nome'));
}
const daTela = () => ({ nome: el('f-nome').value, telefone: el('f-tel').value, email: el('f-email').value });
const porque = r => 'mesmo ' + r.por.join(', ').replace(/, ([^,]*)$/, ' e $1');

// aviso ja na ficha, ao sair do campo
export function avisarRepetido() {
  const a = el('f-repetido'), r = S.editId ? [] : repetidos(daTela());
  a.hidden = !r.length;
  a.textContent = r.length ? `⚠️ Já existe: ${r[0].c.nome} (${porque(r[0])})${r.length > 1 ? ` e mais ${r.length - 1}` : ''}` : '';
}

// true = achou e perguntou; quem chamou para por ai
export function perguntarRepetido() {
  const r = repetidos(daTela()); if (!r.length) return false;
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
