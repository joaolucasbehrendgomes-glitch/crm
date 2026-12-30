// Sair de uma ficha (cliente ou imovel) sem perder o que foi digitado.
// Ao abrir, guarda-se como a ficha estava; no Esc ou no clique fora, so fecha direto se nada mudou.
const abertas = {};
let aoSair = null, focoAntes = null;
const el = id => document.getElementById(id);

const lerFicha = id => JSON.stringify([
  [...el(id).querySelectorAll('input,select,textarea')].map(c => c.type === 'checkbox' ? c.checked : c.value),
  [...el(id).querySelectorAll('.chip.on,.lchip.on')].map(c => c.dataset.v),
]);

// enquanto salva, a ficha nao aceita toque, tecla nem fechar: o que se mexesse ali se perderia
let focoTravado = null;
export function travarFicha(id, trava) {
  if(trava) focoTravado = el(id).contains(document.activeElement) ? document.activeElement : null;
  el(id).toggleAttribute('data-salvando', trava); [...el(id).children].forEach(f => { f.inert = trava; });
  if(!trava && focoTravado) { if(el(id).classList.contains('open')) focoTravado.focus(); focoTravado = null; }
}
// internet pendurada: depois do prazo a ficha destrava. Salvar de novo nao duplica, porque a ficha guarda o mesmo id
export const SEM_RESPOSTA = 'A internet não respondeu. Toque em Salvar de novo';
// erro.prazo = nao se sabe se o banco gravou (prazo, queda de rede, servidor no meio do caminho)
export async function comPrazo(pedido, seg = 30) {
  let t; const c = new AbortController(), nada = { data: null, error: { message: SEM_RESPOSTA, prazo: true } };
  const fim = new Promise(r => { t = setTimeout(() => { r(nada); c.abort(); }, seg * 1000); });
  try { const r = await Promise.race([pedido.abortSignal ? pedido.abortSignal(c.signal) : pedido, fim]); return r.error && (!r.status || r.status >= 502) ? nada : r; }
  finally { clearTimeout(t); }
}

export function guardarFicha(id) { abertas[id] = lerFicha(id); }

export function sairDaFicha(id, fechar) {
  if(el(id).hasAttribute('data-salvando')) return;
  if(abertas[id] === undefined || abertas[id] === lerFicha(id)) { fechar(); return; }
  aoSair = fechar;
  focoAntes = document.activeElement;
  el('sair-overlay').classList.add('open');
  el('sair-ficar').focus();
}

export const perguntandoSaida = () => el('sair-overlay').classList.contains('open');

export function ficarNaFicha() {
  el('sair-overlay').classList.remove('open');
  aoSair = null;
  if(focoAntes && focoAntes.focus) focoAntes.focus();
  focoAntes = null;
}

// a ficha fechou (salvou ou cancelou): a pergunta nao pode ficar sozinha na tela
export function esquecerPergunta() {
  el('sair-overlay').classList.remove('open');
  aoSair = null; focoAntes = null;
}

export function sairSemSalvar() {
  const fechar = aoSair;
  esquecerPergunta();
  if(fechar) fechar();
}

// Tab fica entre os dois botoes enquanto a pergunta esta aberta
el('sair-overlay').addEventListener('keydown', e => {
  if(e.key !== 'Tab') return;
  e.preventDefault();
  el(document.activeElement === el('sair-ficar') ? 'sair-sim' : 'sair-ficar').focus();
});

Object.assign(window, { ficarNaFicha, sairSemSalvar });
