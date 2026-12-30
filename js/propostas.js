// Sala: propostas de compra na ficha do cliente, com valor e comissao. So o corretor dono da ficha ve (regra no banco).
import { S } from './estado.js';
import { esc, showToast } from './utilidades.js';
import { tabelaPropostas } from './tabelas.js';
import { mercadoDe } from './mercado.js';
import { valorDigitado } from './imoveis.js';
import { SEM_RESPOSTA, comPrazo } from './ficha.js';

const SITUACOES = ['Em análise', 'Aceita', 'Recusada', 'Cancelada'], CAMPOS = 'id,cliente_id,imovel,valor,comissao_pct,comissao_valor,situacao,data,created_at';
// a ficha aberta: a lista dela, o que esta sendo mudado, o id da proposta nova (o mesmo ao repetir) e quem manda na comissao ('pct' ou 'com')
let ficha = {}, pedido = 0;
const campo = k => document.getElementById(`pro-${k}-${ficha.id}`);
const parte = (v, p) => Math.round(Math.round(v * 100) * Math.round(p * 100) / 10000) / 100;   // p% de v, em centavos inteiros
const num = v => v.toLocaleString('pt-BR', Number.isInteger(v) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pctBR = v => v.toLocaleString('pt-BR', { maximumFractionDigits: 2 }) + '%';
const noParaguai = () => mercadoDe(S.DB.find(c => c.id === ficha.id)) === 'Paraguai';
const dinheiro = v => (noParaguai() ? '' : 'R$ ') + num(Number(v));
const hoje = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
// "6", "5,5" ou "6%": vazio = null; nao entendeu = undefined
const lerPct = s => { const t = String(s).trim().replace(/\s*%$/, ''); if (!t) return null; if (!/^\d{1,3}([.,]\d{1,2})?$/.test(t)) return undefined; const n = parseFloat(t.replace(',', '.')); return n <= 100 ? n : undefined; };

export function formProposta(id) {
  const casas = [...new Set(S.IMOVEIS.map(i => i.nome).filter(Boolean))];
  return `<div class="pro-form" id="pro-form-${id}">
    <label class="pro-largo">Imóvel<input class="fi" id="pro-imovel-${id}" maxlength="200" list="pro-casas-${id}" placeholder="Nome ou endereço do imóvel" autocomplete="off"></label><datalist id="pro-casas-${id}">${casas.map(n => `<option value="${esc(n)}"></option>`).join('')}</datalist>
    <label>Valor da proposta<input class="fi" id="pro-valor-${id}" maxlength="60" placeholder="850.000" autocomplete="off"></label>
    <label>Comissão em %<input class="fi" id="pro-pct-${id}" maxlength="8" inputmode="decimal" placeholder="6" autocomplete="off"></label>
    <label>Comissão em dinheiro<input class="fi" id="pro-com-${id}" maxlength="60" placeholder="51.000" autocomplete="off"></label>
    <label>Situação<select class="fi" id="pro-sit-${id}">${SITUACOES.map(s => `<option>${s}</option>`).join('')}</select></label>
    <label>Data<input class="fi" type="date" id="pro-data-${id}"></label>
    <button class="btn-primary" id="pro-salvar-${id}">Guardar proposta</button><button class="btn-secondary" id="pro-desistir-${id}" hidden>Desistir da mudança</button><div class="ait-sub pro-largo" id="pro-conta-${id}" aria-live="polite"></div>
  </div><div id="propostas-${id}"></div>`;
}

// chamada logo depois de a ficha ser desenhada
export function abrirPropostas(id) {
  ficha = { id, lista: null, falhou: false }; if (!campo('form')) { ++pedido; return; }
  limpar(); desenhar();
  campo('pct').oninput = () => { ficha.manda = campo('pct').value.trim() ? 'pct' : null; if (!ficha.manda) campo('com').value = ''; conta(); };
  campo('com').oninput = () => { ficha.manda = campo('com').value.trim() ? 'com' : null; campo('pct').value = ''; conta(); };
  campo('valor').oninput = conta; campo('salvar').onclick = salvar; campo('desistir').onclick = () => { if (!campo('salvar').disabled) limpar(); };
  document.getElementById('propostas-' + id).onclick = tocar;
  ler();
}
// restaurou na Lixeira, ou a resposta chegou depois de a ficha ser reaberta: a lista na tela pode estar velha
export function relerPropostas(id = ficha.id) { if (id && id === ficha.id && campo('form')) ler(); }
async function ler() {
  const meu = ++pedido, id = ficha.id;
  const { data, error } = await comPrazo(tabelaPropostas().select(CAMPOS).eq('cliente_id', id).order('data', { ascending: false }).order('created_at', { ascending: false }));
  if (meu !== pedido) return;   // trocou de ficha ou gravou no meio: esta resposta ja esta velha
  if (error) console.error('propostas:', error.message);
  ficha.falhou = !!error; ficha.lista = error ? null : ordenar(data); desenhar();
  if (!campo('salvar')?.disabled) conferirNovo();
}
// a proposta que ficou sem resposta apareceu na lista: ja esta guardada. O proximo Guardar e outra proposta
function conferirNovo() {
  const e = ficha.enviado, p = e && ficha.lista?.find(x => x.id === ficha.novo); if (!p || !campo('form')) return;
  if (Object.entries(e.dados).some(([k, v]) => (typeof v === 'number' ? Number(p[k]) : p[k]) !== v)) return;   // o que gravou foi uma tentativa mais antiga: repetir atualiza a mesma
  const igual = !ficha.editando && e.tela === naTela(); ficha.novo = crypto.randomUUID(); ficha.enviado = null;
  if (igual) limpar(); showToast('Proposta guardada ✅', 'success');
}
const naTela = () => ['imovel', 'valor', 'pct', 'com', 'sit', 'data'].map(k => campo(k).value).join('|');
function desenhar() {
  const alvo = document.getElementById('propostas-' + ficha.id); if (!alvo) return;
  if (!ficha.lista) { alvo.innerHTML = `<div class="nota-empty">${ficha.falhou ? 'Não consegui ler as propostas. <button class="btn-secondary" data-pro="reler">Tentar de novo</button>' : 'Lendo...'}</div>`; return; }
  alvo.innerHTML = ficha.lista.map(p => `<div class="ait lem-item pro-item" data-id="${esc(p.id)}"><div class="ait-info"><div class="lem-texto">${esc(p.imovel)}</div>
    <div class="pro-valor">${dinheiro(p.valor)}</div><div class="ait-sub">${esc(p.situacao)} · ${esc(p.data.split('-').reverse().join('/'))} · ${p.comissao_valor === null ? 'sem comissão' : `comissão ${dinheiro(p.comissao_valor)}${p.comissao_pct === null ? '' : ` (${pctBR(Number(p.comissao_pct))})`}`}</div></div>
    <div class="lem-bts"><button class="btn-secondary" data-pro="mudar">Mudar</button><button class="btn-secondary" data-pro="apagar">Apagar</button></div></div>`).join('') || '<div class="nota-empty">Nenhuma proposta.</div>';
}
// se foi escrito o %, o dinheiro acompanha o preco; se foi escrito o dinheiro, ele fica e o % aparece so como conta
function conta() {
  const v = valorDigitado(campo('valor').value), alvo = campo('conta'); alvo.textContent = '';
  if (ficha.manda === 'pct') { const p = lerPct(campo('pct').value); campo('com').value = v && p !== undefined ? num(parte(v, p)) : ''; }
  else if (ficha.manda === 'com') { const c = valorDigitado(campo('com').value); if (v && c) alvo.textContent = `A comissão dá ${pctBR(c / v * 100)} do valor.`; }
}
function limpar() {
  Object.assign(ficha, { editando: null, novo: crypto.randomUUID(), enviado: null, manda: null });
  for (const k of ['imovel', 'valor', 'pct', 'com']) campo(k).value = '';
  campo('sit').value = SITUACOES[0]; campo('data').value = hoje(); campo('conta').textContent = ''; campo('salvar').textContent = 'Guardar proposta'; campo('desistir').hidden = true;
}
const ordenar = l => l.sort((a, b) => b.data.localeCompare(a.data) || String(b.created_at).localeCompare(String(a.created_at)));
// a lista na tela muda junto; se a leitura ainda nao tinha chegado (ou falhou), le de novo
function trocarLista(f) { if (!ficha.lista) { ler(); return; } ++pedido; ficha.lista = ordenar(f(ficha.lista)); desenhar(); }

async function salvar() {
  const erro = (k, t) => { showToast(t, 'error', 5000); campo(k).focus(); }, b = campo('salvar'); if (b.disabled) return;
  const imovel = campo('imovel').value.trim(), valor = valorDigitado(campo('valor').value), data = campo('data').value || hoje();
  if (!imovel) return erro('imovel', 'Escreva qual é o imóvel.');
  if (!valor) return erro('valor', 'Confira o valor da proposta. Escreva só o número, por exemplo 850.000 ou 1,5 milhão.');
  let comissao_pct = null, comissao_valor = null;
  if (ficha.manda === 'pct') { comissao_pct = lerPct(campo('pct').value); if (comissao_pct === undefined) return erro('pct', 'Comissão em %: escreva de 0 a 100, por exemplo 6 ou 5,5.'); comissao_valor = parte(valor, comissao_pct); }
  if (ficha.manda === 'com') { comissao_valor = valorDigitado(campo('com').value); if (!comissao_valor) return erro('com', 'Comissão em dinheiro: escreva só o número, por exemplo 51.000.'); if (comissao_valor > valor) return erro('com', 'A comissão está maior que o valor da proposta.'); }
  if (data < '2000-01-01' || data > '2100-12-31') return erro('data', 'Confira a data da proposta.');
  const f = ficha, tela = naTela(); let id = f.editando || f.novo; const dados = { imovel, valor, comissao_pct, comissao_valor, situacao: campo('sit').value, data };
  const mudar = () => comPrazo(tabelaPropostas().update(dados).eq('id', id).select('id'));
  b.disabled = true; b.textContent = 'Guardando...';
  const criar = () => comPrazo(tabelaPropostas().insert({ id, user_id: S.currentUser.id, cliente_id: f.id, ...dados }).select('id')), antes = f.enviado;
  if (!f.editando) f.enviado = { imovel: antes?.imovel ?? imovel, tela, dados };
  let r = f.editando ? await mudar() : await criar();
  if (!f.editando && r.error?.code === '23505') {   // a tentativa anterior tinha gravado e a resposta e que se perdeu
    if (antes && antes.imovel !== imovel) { id = f.novo = crypto.randomUUID(); f.enviado = { imovel, tela, dados }; r = await criar(); }   // outro imovel e outra proposta: nao entra no lugar da que ja gravou
    else r = await mudar();
  }
  const certo = !r.error && r.data?.length; if (!certo) console.error('proposta:', r.error?.message || 'nada mudou');
  const texto = certo ? 'Proposta guardada ✅' : r.error?.prazo ? SEM_RESPOSTA.replace('Salvar', 'Guardar') : '❌ Não consegui guardar a proposta. Tente de novo.';
  showToast(texto, certo ? 'success' : 'error', certo ? undefined : 5000);
  if (f !== ficha || !campo('form')) { relerPropostas(f.id); return; }   // a ficha foi trocada, reaberta ou fechada
  if (r.error?.prazo) { await ler(); if (f !== ficha || !campo('form')) return; }   // pode ter gravado: a lista mostra
  b.disabled = false; b.textContent = f.editando ? 'Guardar mudança' : 'Guardar proposta'; if (!certo) { conferirNovo(); return; }
  const velha = f.lista?.find(p => p.id === id); limpar();
  trocarLista(l => [...l.filter(p => p.id !== id), { created_at: new Date().toISOString(), ...velha, id, cliente_id: f.id, ...dados }]);
}
async function tocar(e) {
  if (e.target.closest('[data-pro="reler"]')) { ler(); return; }
  const b = e.target.closest('button[data-pro]'), f = ficha, p = b && f.lista?.find(x => x.id === b.closest('.pro-item').dataset.id); if (!p || campo('salvar').disabled) return;
  if (b.dataset.pro === 'mudar') {
    if (!f.editando && ['imovel', 'valor', 'pct', 'com'].some(k => campo(k).value.trim())) { showToast('Há uma proposta nova escrita e não guardada. Guarde ou apague o que escreveu antes de mudar esta.', 'error', 5000); return; }
    Object.assign(f, { editando: p.id, manda: p.comissao_pct !== null ? 'pct' : p.comissao_valor !== null ? 'com' : null });
    campo('imovel').value = p.imovel; campo('valor').value = num(Number(p.valor)); campo('pct').value = p.comissao_pct === null ? '' : pctBR(Number(p.comissao_pct)).slice(0, -1); campo('com').value = p.comissao_valor === null ? '' : num(Number(p.comissao_valor));
    campo('sit').value = p.situacao; campo('data').value = p.data; campo('salvar').textContent = 'Guardar mudança'; campo('desistir').hidden = false; conta(); campo('imovel').focus(); return;
  }
  b.disabled = true; const { data, error } = await comPrazo(tabelaPropostas().delete().eq('id', p.id).select('id'));
  if (error || !data?.length) { console.error('apagar proposta:', error?.message || 'nada mudou'); b.disabled = false; showToast(error?.prazo ? 'A internet não respondeu. Confira na lista se foi apagada.' : '❌ Não consegui apagar. Tente de novo.', 'error', 5000); relerPropostas(f.id); return; }
  showToast('Proposta apagada. Está na Lixeira.', 'success'); if (f !== ficha || !campo('form')) { relerPropostas(f.id); return; }
  if (f.editando === p.id) limpar(); trocarLista(l => l.filter(x => x.id !== p.id));
}
