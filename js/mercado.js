// Sala: mercado (Brasil | Paraguai | Todos). A chave do topo filtra lista, painel, "quem ligar hoje", reativacao, e-mail e imoveis.
import { S } from './estado.js';

export const MERCADOS = ['Brasil', 'Paraguai'];
const guardado = localStorage.getItem('crm_mercado');
S.mercado = MERCADOS.includes(guardado) ? guardado : 'Todos';
Object.defineProperty(window, 'mercado', { get() { return S.mercado; }, configurable: true });

// a mesma regra do banco (public.mercado_do_canal). Canal neutro (Indicacao, Google...) devolve null.
export const mercadoDoCanal = origem => /paragua[iy]|\+\s?595/i.test(String(origem || '')) ? 'Paraguai' : /brasil|jurer[eê]|whatsapp\s*47/i.test(String(origem || '')) ? 'Brasil' : null;
export const mercadoDe = x => x?.mercado === 'Paraguai' ? 'Paraguai' : 'Brasil';
// moeda do imovel: a escolhida na ficha; sem ela, a do mercado
export const SIMBOLO = { BRL: 'R$', USD: 'US$', PYG: '₲' };
export const moedaDoMercado = m => m === 'Paraguai' ? 'USD' : 'BRL';
export const moedaDe = im => SIMBOLO[im?.moeda] ? im.moeda : moedaDoMercado(im?.mercado);
export const noMercado = x => S.mercado === 'Todos' || mercadoDe(x) === S.mercado;
export const doMercado = lista => S.mercado === 'Todos' ? lista : lista.filter(noMercado);
// cadastro novo: vale a chave do topo; em "Todos", Brasil
export const mercadoPadrao = () => S.mercado === 'Todos' ? 'Brasil' : S.mercado;

export function pintarMercado() {
  document.querySelectorAll('#mercado-chave button').forEach(b => { const on = b.dataset.m === S.mercado; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
}
// canal com pais certo marca e trava o campo (o banco faz igual); canal neutro deixa a escolha como esta
export function mercadoPeloCanal(origem) {
  const sel = document.getElementById('f-mercado'), m = mercadoDoCanal(origem);
  if (m) sel.value = m;
  sel.disabled = !!m;
}
Object.assign(window, { mercadoPeloCanal });
