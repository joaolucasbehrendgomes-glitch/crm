// Sala: calendario. Le o arquivo do ano e preve quantas pessoas cada campanha alcanca. Contas puras: sem tela e sem banco. Formato: FORMATO-CALENDARIO.md
import { marcaErradaCampanha } from './montar.js';

export const maisDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
export const hojeBR = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());   // o dia que o servidor usa
export const INTERVALO = 5, JANELA = 30;                                 // iguais a campanhas.sql
const simples = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const data = v => { const t = String(v ?? '').trim(), m = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(t), b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t), i = m ? `${m[1]}-${m[2]}-${m[3]}` : b ? `${b[3]}-${b[2].padStart(2, '0')}-${b[1].padStart(2, '0')}` : ''; return i && !isNaN(Date.parse(i)) && maisDias(i, 0) === i ? i : ''; };
const pega = (o, ...ks) => { const m = Object.fromEntries(Object.entries(o).map(([k, v]) => [simples(k).replace(/[\s-]/g, '_'), v])); for (const k of ks) if (m[k] !== undefined && m[k] !== null && m[k] !== '') return m[k]; return ''; };
const linha = v => Array.isArray(v) ? v.join('\n\n') : String(v);        // texto em lista de paragrafos tambem vale

const CAMPOS = 'codigo id nome titulo campanha data dia inicio data_inicio fim data_fim tipo assunto texto corpo mensagem foto imagem publico quem_recebe para mercado origem situacao status'.split(' ');   // campo de fora = recusado: podia ser um filtro, e filtro ignorado vira "todos"
// antes: quantos dias um feriado comeca antes, quando o arquivo nao diz. -> { itens, erros }. Item com erro fica fora e e dito; nada e adivinhado
export function lerCalendario(texto, { antes = 0 } = {}) {
  let j; try { j = JSON.parse(String(texto).replace(/^\uFEFF/, '')); } catch (e) { return { itens: [], erros: ['Este arquivo não é um JSON válido.'] }; }
  const lista = Array.isArray(j) ? j : j && typeof j === 'object' ? ['campanhas', 'calendario', 'itens', 'eventos', 'emails'].map(k => pega(j, k)).find(Array.isArray) : null;
  if (!lista) return { itens: [], erros: ['Não achei a lista de campanhas dentro do arquivo.'] };
  const topo = Array.isArray(j) ? '' : Object.keys(j).find(k => j[k] !== lista && !['ano', 'versao', 'titulo', 'nome'].includes(simples(k))); if (topo) return { itens: [], erros: [`O arquivo tem um campo que o CRM não conhece ("${topo.slice(0, 40)}"), fora da lista de campanhas.`] };
  const itens = [], erros = [], vistos = new Set();
  lista.forEach((o, i) => {
    if (!o || typeof o !== 'object') { erros.push(`Item ${i + 1}: não é uma campanha.`); return; }
    const nome = String(pega(o, 'nome', 'titulo', 'campanha')).trim(), assunto = String(pega(o, 'assunto')).replace(/\s+/g, ' ').trim(), corpo = linha(pega(o, 'texto', 'corpo', 'mensagem')).trim(), quem = `Item ${i + 1}${nome ? ` (${nome.slice(0, 60)})` : ''}`;
    const dia = pega(o, 'data', 'dia'), ini = pega(o, 'inicio', 'data_inicio'), ult = pega(o, 'fim', 'data_fim'), feriado = /feriado|data comemorativa/.test(simples(pega(o, 'tipo')));
    const base = data(dia || ini || ult), fim = ult ? data(ult) : base && (feriado ? base : maisDias(base, 10)), inicio = ini ? data(ini) : base && (feriado ? maisDias(base, -antes) : base);
    const falta = !nome ? 'falta o nome' : nome.length > 80 ? 'nome com mais de 80 letras' : !base || !fim || !inicio || (dia && !data(dia)) ? 'data que não entendi (use 2027-03-28)' : fim < inicio || diasEntre(inicio, fim) > JANELA ? 'o último dia precisa ser de 0 a 30 dias depois do primeiro' : !assunto ? 'falta o assunto' : assunto.length > 200 ? 'assunto com mais de 200 letras' : !corpo ? 'falta o texto' : corpo.length > 8000 ? 'texto com mais de 8.000 letras' : marcaErradaCampanha(assunto, corpo) ? 'tem uma marca entre chaves que o CRM não conhece' : '';
    if (falta) { erros.push(`${quem}: ${falta}.`); return; }
    const p = pega(o, 'publico', 'quem_recebe', 'para'), pub = p && typeof p === 'object' && !Array.isArray(p) ? p : o;
    const campos = Object.keys(o).map(k => simples(k).replace(/[\s-]/g, '_')), estranho = campos.find(k => !CAMPOS.includes(k));
    const deQuem = campos.filter(k => ['publico', 'quem_recebe', 'para'].includes(k)), filtros = campos.filter(k => ['mercado', 'origem', 'situacao', 'status'].includes(k));
    if (estranho || deQuem.length > 1 || (deQuem.length && p === '') || (pub === p && filtros.length) || filtros.some(k => pega(o, k) === '')) { erros.push(`${quem}: ${estranho ? `tem um campo que o CRM não conhece ("${estranho.slice(0, 40)}")` : 'não entendi quem recebe'}.`); return; }
    const objeto = pub === p, chaves = objeto ? Object.keys(p).map(simples) : [], valores = ['mercado', 'origem', 'situacao', 'status'].map(k => pega(pub, k));
    if (Array.isArray(p) || (p !== '' && !objeto && (typeof p !== 'string' || !/^todos?$|^todas( as pessoas)?$/.test(simples(p).trim()))) || (objeto && (!chaves.length || chaves.some(k => !['mercado', 'origem', 'situacao', 'status'].includes(k)))) || valores.some(v => typeof v !== 'string') || (objeto && !valores.some(v => v.trim()))) { erros.push(`${quem}: não entendi quem recebe.`); return; }   // mandar a todos por engano seria pior
    const codigo = String(pega(o, 'codigo', 'id') || `${base}-${simples(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`).slice(0, 80);
    if (vistos.has(codigo)) { erros.push(`${quem}: repetida no arquivo.`); return; } vistos.add(codigo);
    const de = (...k) => String(pega(pub, ...k)).trim() || null;
    itens.push({ codigo, nome, inicio, fim, assunto, corpo, foto: String(pega(o, 'foto', 'imagem')).trim() || null, mercado: de('mercado'), origem: de('origem'), situacao: de('situacao', 'status') });
  });
  return { itens, erros };
}

// quantas pessoas cada campanha alcanca, dia a dia, com o limite e os 5 dias entre um e-mail e outro. E conta de papel: supoe que so as campanhas usam o limite. -> Map(id -> pessoas)
export function prever(campanhas, porDia, hoje) {
  const cs = campanhas.filter(c => c.fim >= hoje && c.pessoas > 0).sort((a, b) => a.fim.localeCompare(b.fim) || a.inicio.localeCompare(b.inicio)), feito = new Map(cs.map(c => [c.id, c.enviados || 0]));
  if (!cs.length || porDia <= 0) return feito;
  const comeco = cs.reduce((m, c) => c.inicio < m ? c.inicio : m, cs[0].inicio), d0 = comeco > hoje ? comeco : hoje, n = diasEntre(d0, cs[cs.length - 1].fim), total = Math.max(...campanhas.map(c => Math.max(c.pessoas, c.enviados || 0))), ultimo = new Int32Array(total).fill(-99);
  for (const c of campanhas) { const d = diasEntre(d0, c.fim < hoje ? c.fim : hoje); for (let i = 0; i < (c.enviados || 0); i++) ultimo[i] = Math.max(ultimo[i], d); }   // quem ja recebeu ainda espera os 5 dias. O dia certo nao vem: conta do mais tarde possivel
  const tem = new Map(cs.map(c => [c.id, new Uint8Array(total).fill(1, 0, c.enviados || 0)]));
  for (let d = 0; d <= n; d++) {
    const dia = maisDias(d0, d); let resta = porDia;
    for (const c of cs) { if (dia < c.inicio || dia > c.fim) continue; const t = tem.get(c.id); for (let i = 0; i < c.pessoas && resta > 0; i++) if (!t[i] && d - ultimo[i] >= INTERVALO) { t[i] = 1; ultimo[i] = d; resta--; feito.set(c.id, feito.get(c.id) + 1); } }
  }
  return feito;
}
