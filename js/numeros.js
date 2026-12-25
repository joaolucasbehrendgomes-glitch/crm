// Sala: numeros das conversas. Contas puras (sem tela nem banco), para poder testar.
const DIA = 86400000;
export const PERIODO_DIAS = 30;
export const HORARIO = { abre: 8, fecha: 19 };   // segunda a sabado, hora de Brasilia

const fmtFuso = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', weekday: 'short', hour: '2-digit', hourCycle: 'h23' });
export function foraDoHorario(quando) {
  const p = Object.fromEntries(fmtFuso.formatToParts(new Date(quando)).map(x => [x.type, x.value]));
  const h = Number(p.hour);
  return p.weekday === 'Sun' || h < HORARIO.abre || h >= HORARIO.fecha;
}

export const mediana = l => { if (!l.length) return null; const o = [...l].sort((a, b) => a - b), m = o.length >> 1; return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2; };
export const duracao = s => s == null ? '—' : s < 90 ? `${Math.round(s)} s` : s < 5400 ? `${Math.round(s / 60)} min` : s < 172800 ? `${Math.round(s / 3600)} h` : `${Math.round(s / 86400)} dias`;

// Conta as conversas em que o cliente escreveu no periodo. "Atendida": houve saida (agente ou corretor) depois.
export function numeros({ mensagens, resumos = [], visitas = [], agora = new Date() }) {
  const desde = agora.getTime() - PERIODO_DIAS * DIA;
  const porConversa = new Map();
  mensagens.forEach(m => { const t = Date.parse(m.enviada_em); if (t >= desde) (porConversa.get(m.conversa_id) || porConversa.set(m.conversa_id, []).get(m.conversa_id)).push({ t, entrada: m.direcao === 'entrada' }); });
  let conversas = 0, atendidas = 0, fora = 0; const tempos = [], ids = new Set();
  porConversa.forEach((msgs, id) => {
    msgs.sort((a, b) => a.t - b.t);
    const primeira = msgs.find(m => m.entrada);
    if (!primeira) return;
    conversas++; ids.add(id);
    if (foraDoHorario(primeira.t)) fora++;
    const resposta = msgs.find(m => !m.entrada && m.t >= primeira.t);
    if (resposta) { atendidas++; tempos.push((resposta.t - primeira.t) / 1000); }
  });
  return {
    conversas, atendidas, fora,
    taxa: conversas ? Math.round(100 * atendidas / conversas) : null,
    primeiraResposta: mediana(tempos),
    qualificados: resumos.filter(r => r.qualificado && ids.has(r.conversa_id)).length,
    visitas: visitas.filter(v => { const t = Date.parse(v.data); return t >= desde && t <= agora.getTime(); }).length,
  };
}

export function porOrigem(clientes, quantas = 6) {
  const m = new Map();
  clientes.forEach(c => { const o = String(c.origem || '').trim() || 'Sem origem'; m.set(o, (m.get(o) || 0) + 1); });
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, quantas);
}
