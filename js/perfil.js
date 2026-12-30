// Sala: perfil do que o cliente procura (tipo, valor, dormitorios, regiao) e a conta de quanto um imovel combina com ele.
import { valorBR } from './utilidades.js';

export const TIPOS = ['Apartamento', 'Cobertura', 'Studio', 'Casa', 'Terreno', 'Loteamento', 'Comercial', 'Galpão', 'Fazenda'];
const FAMILIAS = [['Apartamento', 'Cobertura', 'Studio'], ['Terreno', 'Loteamento'], ['Comercial', 'Sala Comercial', 'Galpão']];
const familia = t => FAMILIAS.findIndex(f => f.includes(t));
// 'igual' | 'parecido' | 'outro' | null (nao da para dizer)
export function combinaTipo(procura, tipo) {
  if (!procura?.length || !tipo || tipo === 'Outro') return null;
  if (procura.includes(tipo)) return 'igual';
  return procura.some(p => familia(p) >= 0 && familia(p) === familia(tipo)) ? 'parecido' : 'outro';
}
const faixa = (a, b, f) => a != null && b != null ? (a === b ? f(a) : `${f(a)} a ${f(b)}`) : a != null ? `a partir de ${f(a)}` : b != null ? `até ${f(b)}` : '';
export const textoValor = c => faixa(c.procuraValorMin, c.procuraValorMax, v => (c.mercado === 'Paraguai' ? '' : 'R$ ') + valorBR(v));
export const textoDorms = c => faixa(c.procuraDormsMin, c.procuraDormsMax, String);
// o imovel cabe na faixa? 'cabe' | 'perto' (ate 20% fora) | 'fora'
export function cabeNoValor(c, v) {
  const min = c.procuraValorMin ?? 0, max = c.procuraValorMax ?? Infinity;
  return v >= min && v <= max ? 'cabe' : v >= min * .8 && v <= max * 1.2 ? 'perto' : 'fora';
}
