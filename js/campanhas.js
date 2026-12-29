// Sala: campanhas. O calendario do ano: revisar, programar, pausar, editar e cancelar. Quem envia e a funcao campanhas, no servidor, no dia certo; esta tela nunca envia nada.
import { _sb } from './config.js';
import { S } from './estado.js';
import { esc, showToast } from './utilidades.js';
import { reduzirFoto } from './envio.js';
import { marcaErradaCampanha, montarCampanha } from './montar.js';
import { diasEntre, hojeBR, INTERVALO, JANELA, lerCalendario, maisDias, prever } from './calendario.js';
import { tabelaCampanhas, tabelaFollowUps, tabelaParados } from './tabelas.js';

const campo = id => document.getElementById(id), CAMPOS = 'id,codigo,nome,inicio,fim,assunto,corpo,tem_foto,mercado,origem,situacao,estado,atualizado_em';
const ESTADO = { rascunho: 'RASCUNHO', programada: 'PROGRAMADA', pausada: 'PAUSADA', cancelada: 'CANCELADA' };
let lista = [], numeros = new Map(), parados = [], limite = null, pedido = 0, ocupado = false, aberta = null, foto = null, carga = null, ritmo = null, sairam = [];
const br = i => i.split('-').reverse().join('/'), dono = () => S.currentUser?.id, plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
const porDia = () => limite?.por_dia ?? 240, passou = c => c.fim < hojeBR(), viva = c => c.estado !== 'cancelada' && !passou(c), pessoasDe = c => numeros.get(c.id)?.pessoas ?? 0, enviadosDe = c => numeros.get(c.id)?.enviados ?? 0;
const conta = r => { if (r.error) throw r.error; return r.data; };

export async function renderCampanhas() {
  const el = campo('camp-corpo'); if (!el) return; const meu = ++pedido; if (!lista.length) el.innerHTML = '<div class="reat-sub">Lendo...</div>';
  try {
    const [cs, ns, ps, rt, lim] = await Promise.all([tabelaCampanhas().select(CAMPOS).eq('user_id', dono()).order('inicio').order('nome').then(conta), _sb.rpc('campanhas_resumo').then(conta), tabelaParados().select('para,motivo').eq('user_id', dono()).in('motivo', ['voltou', 'conferir', 'saiu']).order('para').then(conta), lerRitmo(), _sb.functions.invoke('campanhas', { body: { modo: 'ver' } }).then(r => r.error ? null : r.data).catch(() => null)]);
    if (meu !== pedido) return;
    lista = cs; parados = ps.filter(p => p.motivo !== 'saiu'); sairam = ps.filter(p => p.motivo === 'saiu'); ritmo = rt; limite = lim?.motivo === 'ok' ? lim : null; numeros = new Map(ns.map(n => [n.campanha, { pessoas: Number(n.pessoas), enviados: Number(n.enviados), duvidas: Number(n.duvidas) }])); desenhar();
  } catch (e) { if (meu === pedido) { lista = []; el.innerHTML = '<div class="em2-box"><div class="reat-sub">Não consegui ler as campanhas agora. O que já está programado continua valendo no servidor.</div><div class="reat-bts"><button class="em2-sel-btn" onclick="renderCampanhas()">Tentar de novo</button></div></div>'; } }
}
async function lerRitmo() { try { const [l] = conta(await _sb.from('email_ritmo').select('degrau,recusou_em,volta_em,volta_como').eq('user_id', dono())) || []; return l ? { ...l, falta: conta(await _sb.rpc('ritmo_falta', { p_dono: dono() })) } : null; } catch (e) { return null; } }
const SOBE = { 250: 350, 350: 500 }, recusou = () => ritmo?.recusou_em && Date.now() - Date.parse(ritmo.recusou_em) < 86400000;
const PAROU = { gmail: 'o Gmail não deixou ler as respostas', senha: 'o Gmail recusou a senha do CRM', texto: 'uma campanha tem uma marca errada no texto', banco: 'o banco não respondeu' };
function saude(prog) {                                                   // o servidor trabalha sozinho: se parou, e aqui que ele fica sabendo
  const a = [], agora = prog.filter(c => c.inicio <= hojeBR()); if (recusou()) a.push('O Gmail disse que passou do limite. Parei tudo por 24 horas e baixei o ritmo; depois continua sozinho.');
  if (agora.length && ritmo) { if (PAROU[ritmo.volta_como]) a.push(`Os envios estão parados: ${PAROU[ritmo.volta_como]}. Tento de novo sozinho a cada 10 minutos.`); else if (ritmo.volta_em && Date.now() - Date.parse(ritmo.volta_em) > 14 * 3600000) a.push('O relógio dos envios não roda há mais de 14 horas.'); }
  return a.map(t => `<div class="camp-aviso">${esc(t)}</div>`).join('');
}
export async function campRitmo(n) { if (!ritmo || !confirm(n > ritmo.degrau ? `Subir de ${ritmo.degrau} para ${n} e-mails por dia?${n === 500 ? '\n\nO Gmail aceita 500 por dia contando o que escreves à mão, por isso o CRM para em 450.' : ''}` : `Baixar para ${n} e-mails por dia?`)) return; if (await fazer(async () => { const r = conta(await _sb.from('email_ritmo').update({ degrau: n }).eq('user_id', dono()).eq('degrau', ritmo.degrau).select('degrau')); if (!r?.length) throw dito('O ritmo mudou em outra tela. Confere e tenta de novo.'); }, 'Não consegui mudar o ritmo. Continua como estava.')) showToast(`Ritmo: ${n} por dia.`, 'success', 5000); }
// o que entra na conta: o que ainda vai sair, e quem recebeu ha pouco (ocupa os 5 dias)
const paraPrever = () => lista.filter(c => viva(c) || enviadosDe(c)).map(c => ({ ...c, pessoas: viva(c) ? pessoasDe(c) : enviadosDe(c), enviados: enviadosDe(c) }));
function avisos(c, prev) {
  const a = [], hoje = hojeBR(), n = numeros.get(c.id) || {}, m = pessoasDe(c), p = Math.min(m, prev.get(c.id) || 0);
  if (n.duvidas) a.push(`${plural(n.duvidas, 'envio ficou', 'envios ficaram')} em dúvida: podem ter saído, por isso não repito.`);
  if (!viva(c)) return a;
  if (c.estado === 'programada' && c.inicio < hoje && !n.enviados) a.push('Já começou e nada saiu ainda. Me avise se continuar assim amanhã.');
  if (m && p < m) a.push(`Com o limite de hoje (${porDia()} por dia), ${p} de ${m} pessoas recebem até ${br(c.fim)}.`);
  return a;
}
const datas = c => c.inicio === c.fim ? br(c.fim) : `${br(c.inicio)} até ${br(c.fim)}`, quem = c => [c.situacao, c.origem, c.mercado].filter(Boolean).join(', ') || 'todos';
function cartao(c, prev) {
  const n = numeros.get(c.id) || {}, id = `'${esc(c.id)}'`, bt = (t, f, x = '') => `<button class="em2-sel-btn ${x}" onclick="${f}(${id})">${t}</button>`, falta = pessoasDe(c) - (prev.get(c.id) || 0), cedo = c.estado !== 'programada' && falta > 0 && viva(c) && podeAntes(c) > 0;
  return `<div class="reat-item camp-item" data-id="${esc(c.id)}"><div class="camp-info"><div><b>${esc(c.nome)}</b> <span class="seg-estado${c.estado === 'programada' && !passou(c) ? ' on' : ''}">${passou(c) && c.estado !== 'cancelada' ? 'PASSOU' : ESTADO[c.estado]}</span></div>
    <div class="reat-sub">${datas(c)} · ${esc(c.assunto)}${c.tem_foto ? ' · com foto' : ''}</div><div class="reat-sub">Quem recebe: ${esc(quem(c))} (${plural(n.pessoas || 0, 'pessoa', 'pessoas')})${n.enviados ? ` · <b>${plural(n.enviados, 'já recebeu', 'já receberam')}</b>` : ''}</div>${avisos(c, prev).map(a => `<div class="camp-aviso">${esc(a)}</div>`).join('')}</div>
    <div class="reat-bts">${viva(c) ? bt(c.estado === 'rascunho' ? 'Ver e editar' : 'Editar', 'campEditar') : c.estado === 'cancelada' ? '' : bt('Ver', 'campEditar')}${cedo ? bt('Começar antes', 'campAntes') : ''}${!viva(c) ? '' : c.estado === 'rascunho' ? bt('Programar', 'campProgramar', 'reat-enviar') : c.estado === 'programada' ? bt('Pausar', 'campPausar') : bt('Continuar', 'campProgramar', 'reat-enviar')}${c.estado === 'rascunho' ? bt('Apagar', 'campApagar') : viva(c) ? bt('Cancelar', 'campCancelar') : ''}</div></div>`;
}
const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
function desenhar() {
  const el = campo('camp-corpo'), prev = prever(paraPrever(), porDia(), hojeBR()), vivas = lista.filter(viva), outras = lista.filter(c => !viva(c)), rasc = vivas.filter(c => c.estado === 'rascunho'), prog = vivas.filter(c => c.estado === 'programada'), meses = new Map();
  vivas.forEach(c => { const [a, m] = c.fim.split('-'), k = `${MESES[m - 1]} de ${a}`; meses.set(k, [...(meses.get(k) || []), c]); });
  const nomeDe = p => S.DB.find(c => String(c.email || '').trim().toLowerCase() === p)?.nome || '';
  el.innerHTML = `<div class="em2-box"><div class="em2-box-title">📅 Calendário <span class="seg-estado${prog.length ? ' on' : ''}" id="camp-total">${plural(prog.length, 'programada', 'programadas')}</span></div>
      <div class="reat-sub">Só sai o que tu programares aqui. No dia, o CRM envia sozinho das 8h às 20h, mesmo com o Mac desligado. Quem pediu para sair fica sempre fora, ninguém recebe a mesma campanha duas vezes, e uma campanha espera ${INTERVALO} dias depois de qualquer outro e-mail.</div>
      <div class="reat-sub">${limite ? `Limite do Gmail hoje: ${limite.limite} por dia. As campanhas usam até ${limite.por_dia}; o resto fica para os teus envios.` : 'Não consegui ler o limite do dia; as contas abaixo usam 240 por dia.'}</div>
      ${ritmo ? `<div class="reat-sub" id="camp-ritmo">Ritmo: <b>${ritmo.degrau} por dia</b>, em degraus: 250, 350 e 500. ${SOBE[ritmo.degrau] ? ritmo.falta ? esc(ritmo.falta) : 'Já dá para subir.' : 'É o mais alto: paro em 450 para sobrar para o que escreves à mão.'} <span class="reat-bts">${SOBE[ritmo.degrau] && !ritmo.falta ? `<button class="em2-sel-btn" onclick="campRitmo(${SOBE[ritmo.degrau]})">Subir para ${SOBE[ritmo.degrau]}</button>` : ''}${ritmo.degrau > 250 ? `<button class="em2-sel-btn" onclick="campRitmo(${ritmo.degrau === 500 ? 350 : 250})">Baixar para ${ritmo.degrau === 500 ? 350 : 250}</button>` : ''}</span></div>` : ''}${saude(prog)}
      <div class="reat-bts camp-topo">${rasc.length ? `<button class="em2-sel-btn reat-enviar" id="camp-todas" onclick="campProgramarTodas()">Programar todas (${rasc.length})</button>` : ''}${prog.length ? '<button class="em2-sel-btn" id="camp-pausar-tudo" onclick="campPausarTudo()">Pausar tudo</button>' : ''}<button class="em2-sel-btn" onclick="campNova()">Nova campanha</button><button class="em2-sel-btn" onclick="document.getElementById('camp-arq').click()">Carregar calendário</button><input type="file" id="camp-arq" accept=".json,application/json,image/*" multiple hidden onchange="campArquivo(event)"></div><div id="camp-carga" role="status"></div></div>
    ${parados.length ? `<div class="em2-box" id="camp-parados"><div class="em2-box-title">✋ Pessoas para conferir</div><div class="reat-sub">Não recebem campanha até tu decidires. "Escreveu algo": pode ser um pedido para sair ou um cliente interessado; olha a resposta no teu Gmail.</div>${parados.map((p, i) => `<div class="reat-item"><div class="camp-info"><b>${esc(nomeDe(p.para) || p.para)}</b><div class="reat-sub">${esc(p.para)} · ${p.motivo === 'voltou' ? 'o e-mail voltou' : 'escreveu algo'}</div></div><div class="reat-bts"><button class="em2-sel-btn" onclick="campLiberar(${i})">Pode receber</button><button class="em2-sel-btn" onclick="campSaiu(${i})">Pediu para sair</button></div></div>`).join('')}</div>` : ''}
    ${[...meses].map(([m, cs]) => `<div class="em2-box camp-mes"><div class="em2-box-title">${m}</div>${cs.map(c => cartao(c, prev)).join('')}</div>`).join('') || '<div class="em2-box"><div class="reat-vazio">Nenhuma campanha ainda. Carrega o calendário ou cria uma.</div></div>'}
    ${sairam.length ? `<details class="em2-box em2-dobra" id="camp-sairam"><summary>Pediram para sair (${sairam.length})</summary>${sairam.map(p => `<div class="reat-sub">${esc(nomeDe(p.para) || p.para)} · ${esc(p.para)}</div>`).join('')}</details>` : ''}
    ${outras.length ? `<details class="em2-box em2-dobra"><summary>Passadas e canceladas (${outras.length})</summary>${outras.reverse().map(c => cartao(c, prev)).join('')}</details>` : ''}`;
  desenharCarga();
}
const achar = id => lista.find(c => c.id === id);
async function fazer(f, erro) {                                          // uma acao por vez; no fim, le de novo: a tela mostra o que esta no banco
  if (ocupado) { showToast('Espera terminar a ação anterior.', 'error'); return false; } ocupado = true;
  try { await f(); return true; } catch (e) { showToast(e?.dito || erro, 'error', 7000); return false; } finally { ocupado = false; await renderCampanhas(); acompanhar(); }
}
// com uma campanha aberta no editor: a versao acompanha o que mudou de estado aqui, sem perder o que ele escreveu
const conteudo = c => JSON.stringify([c.nome, c.inicio, c.fim, c.assunto, c.corpo, c.tem_foto, c.mercado, c.origem, c.situacao]);
function acompanhar() { const n = aberta?.c.id && achar(aberta.c.id); if (!n || n.atualizado_em === aberta.c.atualizado_em) return; if (!mexeu()) campFechar(true); else if (conteudo(n) === conteudo(aberta.c)) aberta.c = n; }
const semGuardar = ids => { if (!aberta?.c.id || !ids.includes(aberta.c.id) || !mexeu()) return false; showToast(`"${aberta.c.nome}" está aberta com mudanças sem guardar. Guarda ou fecha antes.`, 'error', 7000); campo('camp-editor').scrollIntoView({ behavior: 'smooth', block: 'start' }); return true; };
const dito = t => Object.assign(new Error(t), { dito: t });
// so muda o que ele esta vendo: se mudou em outra aba ou aparelho, nao grava
async function mudar(c, dados) { const r = conta(await tabelaCampanhas().update(dados).eq('id', c.id).eq('user_id', dono()).eq('atualizado_em', c.atualizado_em).select('id')); if (!r?.length) throw dito('Esta campanha mudou em outra tela. Atualizei a lista: confere e tenta de novo.'); }

const resumoConfirma = cs => { const prev = prever(paraPrever(), porDia(), hojeBR()), curtas = cs.filter(c => (prev.get(c.id) || 0) < pessoasDe(c)).length; return curtas ? `\n\nAtenção: com ${porDia()} por dia, ${curtas === 1 && cs.length === 1 ? 'ela não chega' : plural(curtas, 'não chega', 'não chegam')} a todo mundo até o último dia.` : ''; };
export async function campProgramar(id) {
  const c = achar(id); if (!c || semGuardar([id])) return; if (!confirm(`Programar "${c.nome}"?\n\nSai sozinha, de ${datas(c)}, para ${plural(pessoasDe(c), 'pessoa', 'pessoas')} (${quem(c)}).${c.inicio <= hojeBR() ? '\n\nA data já chegou: começa a sair em alguns minutos.' : ''}${resumoConfirma([c])}`)) return;
  if (await fazer(() => mudar(c, { estado: 'programada' }), 'Não consegui programar. Nada mudou.')) showToast(`"${c.nome}" programada.`, 'success', 5000);
}
export async function campProgramarTodas() {
  const cs = lista.filter(c => viva(c) && c.estado === 'rascunho'); if (!cs.length || semGuardar(cs.map(c => c.id))) return; const comFiltro = cs.filter(c => quem(c) !== 'todos').length, ja = cs.filter(c => c.inicio <= hojeBR()).length;
  if (!confirm(`Programar ${plural(cs.length, 'campanha', 'campanhas')}, de ${br(cs.reduce((m, c) => c.inicio < m ? c.inicio : m, cs[0].inicio))} até ${br(cs.reduce((m, c) => c.fim > m ? c.fim : m, cs[0].fim))}?\n\nQuem recebe: ${comFiltro ? `${cs.length - comFiltro} para todos e ${comFiltro} com filtro` : 'todos'}. Cada uma sai sozinha no dia dela. Dá para pausar, editar ou cancelar depois.${ja ? `\n\n${plural(ja, 'já está na data e começa', 'já estão na data e começam')} a sair em alguns minutos.` : ''}${resumoConfirma(cs)}`)) return;
  let n = 0; const ok = await fazer(async () => { for (const c of cs) { try { await mudar(c, { estado: 'programada' }); n++; } catch (e) { throw dito(`Programei ${n} de ${cs.length} e parei em "${c.nome}". Confere e toca de novo.`); } } }, '');
  if (ok) showToast(`${plural(n, 'campanha programada', 'campanhas programadas')}.`, 'success', 5000);
}
export async function campPausar(id) { const c = achar(id); if (c && await fazer(async () => { const r = conta(await tabelaCampanhas().update({ estado: 'pausada' }).eq('id', c.id).eq('user_id', dono()).eq('estado', 'programada').select('id')); if (!r?.length) throw dito('Esta campanha mudou em outra tela. Confere a lista.'); }, `Não consegui pausar: "${c.nome}" CONTINUA programada. Tenta de novo.`)) showToast(`"${c.nome}" pausada.`, 'success', 5000); }
export async function campPausarTudo() { if (await fazer(async () => conta(await tabelaCampanhas().update({ estado: 'pausada' }).eq('user_id', dono()).eq('estado', 'programada').select('id')), 'Não consegui pausar: as campanhas CONTINUAM programadas. Tenta de novo.')) showToast('Tudo pausado. Nada sai até tu tocares em Continuar.', 'success', 5000); }
export async function campCancelar(id) { const c = achar(id); if (!c || !confirm(`Cancelar "${c.nome}"?\n\nNão dá para voltar atrás. Para só parar por um tempo, usa Pausar.`)) return; if (await fazer(async () => { const r = conta(await tabelaCampanhas().update({ estado: 'cancelada' }).eq('id', c.id).eq('user_id', dono()).neq('estado', 'cancelada').select('id')); if (!r?.length) throw dito('Esta campanha mudou em outra tela. Confere a lista.'); }, 'Não consegui cancelar: ela continua como estava.')) showToast(`"${c.nome}" cancelada.`, 'success', 5000); }
export async function campApagar(id) { const c = achar(id); if (!c || !confirm(`Apagar o rascunho "${c.nome}"?`)) return; if (await fazer(async () => { const r = conta(await tabelaCampanhas().delete().eq('id', c.id).eq('user_id', dono()).eq('estado', 'rascunho').select('id')); if (!r?.length) throw dito('Não apaguei: esta campanha mudou em outra tela. Confere a lista.'); }, 'Não consegui apagar.')) showToast('Rascunho apagado.', 'success'); }
// quantos dias da para adiantar: o necessario para todos, sem passar de hoje nem dos 30 dias
function podeAntes(c) { const precisa = Math.ceil((pessoasDe(c) - enviadosDe(c)) / Math.max(1, porDia())), cedo = [maisDias(c.fim, 1 - precisa), hojeBR(), maisDias(c.fim, -JANELA)].sort().pop(); return Math.max(0, diasEntre(cedo, c.inicio)); }
export async function campAntes(id) { const c = achar(id), n = c ? podeAntes(c) : 0; if (!n || semGuardar([id])) return; const novo = maisDias(c.inicio, -n); if (!confirm(`Começar "${c.nome}" em ${br(novo)}, ${plural(n, 'dia', 'dias')} antes?\n\nOs primeiros recebem já nesse dia: confere se o texto combina.`)) return; if (await fazer(() => mudar(c, { inicio: novo }), 'Não consegui mudar a data.')) showToast(`Começa em ${br(novo)}.`, 'success', 5000); }

export async function campLiberar(i) { const p = parados[i]; if (p && confirm(`${p.para} volta a receber campanhas?`) && await fazer(async () => conta(await tabelaParados().update({ motivo: 'liberado' }).eq('user_id', dono()).eq('para', p.para)), 'Não consegui gravar.')) showToast('Volta a receber.', 'success'); }
export async function campSaiu(i) {
  const p = parados[i]; if (!p || !confirm(`${p.para} não recebe mais nenhum e-mail do CRM?`)) return; const agora = new Date().toISOString(), fichas = S.DB.filter(c => String(c.email || '').trim().toLowerCase() === p.para), ids = fichas.length ? fichas.map(c => c.id) : [''];
  if (await fazer(async () => { conta(await tabelaFollowUps().upsert(ids.map(id => ({ user_id: dono(), cliente_id: null, chave_externa: `reativacao|saiu|${id}|${p.para}`, motivo: 'Reativação: pediu para não receber', status: 'concluido', agendado_para: agora, concluido_em: agora })), { onConflict: 'user_id,chave_externa' })); conta(await tabelaParados().update({ motivo: 'saiu' }).eq('user_id', dono()).eq('para', p.para)); }, 'Não consegui gravar. A pessoa continua parada, sem receber.')) { showToast('Não recebe mais.', 'success'); }
}

// ---- editor ----
const opcoes = (k, atual) => { const v = [...new Set([...S.DB.map(c => c[k]).filter(Boolean), ...(atual ? [atual] : [])])].sort((a, b) => a.localeCompare(b, 'pt-BR')); return '<option value="">Todos</option>' + v.map(x => `<option${x === atual ? ' selected' : ''}>${esc(x)}</option>`).join(''); };
const MODELO = 'Oi, {nome}, tudo bem? {como vai}\n\n\n\nUm grande abraço para {o senhor} e toda a família.\n\nJoão Lucas\nEspecialista em imóveis de alto padrão\nWhatsApp: (48) 9 9134-6113\nCRECI-SC 49088';
const tela = () => ({ nome: campo('camp-nome').value.trim(), inicio: campo('camp-inicio').value, fim: campo('camp-fim').value, assunto: campo('camp-assunto').value.replace(/\s+/g, ' ').trim(), corpo: campo('camp-texto').value.trim(), situacao: campo('camp-situacao').value || null, origem: campo('camp-origem').value || null, mercado: campo('camp-mercado').value || null });
const mexeu = () => aberta && (aberta.fotoMudou || JSON.stringify(tela()) !== aberta.antes);
export const campNova = () => abrir({ id: null, nome: '', inicio: maisDias(hojeBR(), 1), fim: maisDias(hojeBR(), 11), assunto: '', corpo: MODELO, estado: 'rascunho' });
export async function campEditar(id) {
  const c = achar(id); if (!c) return; let f = null;
  if (c.tem_foto) { const { data, error } = await tabelaCampanhas().select('foto').eq('id', id).eq('user_id', dono()).maybeSingle(); if (error || !data?.foto) { showToast('Não consegui abrir a foto desta campanha. Tenta de novo.', 'error', 5000); return; } f = data.foto; }
  abrir(c, f);
}
function abrir(c, f = null) {
  if (mexeu() && !confirm('Tem uma campanha aberta sem guardar. Descartar?')) return;
  foto = f; const ver = c.id && !viva(c), el = campo('camp-editor'); el.hidden = false;
  el.innerHTML = `<div class="em2-box-title">${c.id ? 'Campanha' : 'Nova campanha'} <span class="seg-estado${c.estado === 'programada' ? ' on' : ''}">${ESTADO[c.estado]}</span></div>
    <label class="em2-rot" for="camp-nome">Nome (só tu vês)</label><input class="fi" id="camp-nome" maxlength="80" value="${esc(c.nome)}">
    <div class="camp-datas"><div><label class="em2-rot" for="camp-inicio">Começa a sair em</label><input class="fi" type="date" id="camp-inicio" value="${esc(c.inicio)}"></div><div><label class="em2-rot" for="camp-fim">Último dia</label><input class="fi" type="date" id="camp-fim" value="${esc(c.fim)}"></div></div>
    <div class="reat-sub">Depois do último dia ninguém recebe. Num feriado, usa a véspera ou o próprio dia.</div>
    <div class="camp-datas"><div><label class="em2-rot" for="camp-situacao">Quem recebe: situação</label><select class="fi" id="camp-situacao">${opcoes('status', c.situacao)}</select></div><div><label class="em2-rot" for="camp-origem">Origem</label><select class="fi" id="camp-origem">${opcoes('origem', c.origem)}</select></div><div><label class="em2-rot" for="camp-mercado">Mercado</label><select class="fi" id="camp-mercado">${opcoes('mercado', c.mercado)}</select></div></div>
    <label class="em2-rot" for="camp-assunto">Assunto</label><input class="fi" id="camp-assunto" maxlength="200" value="${esc(c.assunto)}" oninput="campPrevia()">
    <label class="em2-rot" for="camp-texto">Texto</label><div class="reat-sub">{nome}, {Meu amigo}, {como vai} e {o senhor} mudam para cada pessoa. {foto} diz onde a foto entra; sem ela, a foto abre o e-mail. O jeito de sair vai sozinho no fim.</div><textarea class="fi" id="camp-texto" rows="12" maxlength="8000" oninput="campPrevia()">${esc(c.corpo)}</textarea>
    <div class="reat-bts"><button class="em2-sel-btn" onclick="document.getElementById('camp-foto').click()">Escolher foto</button><button class="em2-sel-btn" id="camp-sem-foto" onclick="campSemFoto()">Tirar a foto</button><input type="file" id="camp-foto" accept="image/*" hidden onchange="campFoto(event)"></div>
    <div class="em2-rot">Como a pessoa recebe</div><div class="em2-prev-subj" id="camp-prev-assunto"></div><div class="em2-prev-body" id="camp-prev"></div>
    <div class="reat-bts seg-bts">${ver ? '' : `<button class="em2-sel-btn reat-enviar" id="camp-guardar" onclick="campGuardar()">${c.estado === 'programada' ? 'Guardar (continua programada)' : 'Guardar'}</button>`}<button class="em2-sel-btn" onclick="campFechar()">Fechar</button></div>`;
  aberta = { c, fotoMudou: false, antes: JSON.stringify(tela()) }; campPrevia(); el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
export function campPrevia() { const t = tela(), e = montarCampanha({ assunto: t.assunto, corpo: t.corpo, foto }, 'Maria Teste', '#'); campo('camp-prev-assunto').textContent = e.assunto || 'Sem assunto'; campo('camp-prev').innerHTML = e.html.replace('src="cid:foto@crm"', () => `src="${esc(foto)}"`).replaceAll('<a href="#"', '<a role="link"'); campo('camp-sem-foto').hidden = !foto; }
export async function campFoto(ev) { const arq = ev.target.files[0], era = aberta; ev.target.value = ''; if (!arq) return; try { const f = await reduzirFoto(arq); if (aberta !== era) return; foto = f; aberta.fotoMudou = true; campPrevia(); } catch (e) { showToast('Não consegui abrir esta foto. Tenta uma em JPG ou PNG.', 'error', 5000); } }
export function campSemFoto() { foto = null; aberta.fotoMudou = true; campPrevia(); }
export function campFechar(certeza = false) { if (!certeza && mexeu() && !confirm('Fechar sem guardar?')) return; aberta = null; foto = null; campo('camp-editor').hidden = true; campo('camp-editor').innerHTML = ''; }
const problema = t => !t.nome ? 'Dá um nome para a campanha.' : !t.inicio || !t.fim ? 'Escolhe as datas.' : t.fim < t.inicio ? 'O último dia vem antes do primeiro.' : diasEntre(t.inicio, t.fim) > JANELA ? `No máximo ${JANELA} dias entre o primeiro e o último.` : t.fim < hojeBR() ? 'Esta data já passou.' : !t.assunto ? 'Falta o assunto.' : !t.corpo ? 'Falta o texto.' : marcaErradaCampanha(t.assunto, t.corpo) ? 'Só funcionam as marcas {nome}, {Meu amigo}, {como vai}, {o senhor} e, no texto, {foto}.' : '';
export async function campGuardar() {
  const { c, fotoMudou } = aberta, t = tela(), p = problema(t); if (p) { showToast(p, 'error', 5000); return; } const dados = { ...t, ...(fotoMudou || !c.id ? { foto } : {}) };
  if (c.estado === 'programada' && !confirm(`"${t.nome}" continua programada, já com estas mudanças. Guardar?`)) return;
  const ok = await fazer(async () => { if (c.id) await mudar(c, dados); else conta(await tabelaCampanhas().insert(dados).select('id')); }, 'Não consegui guardar. O que escreveste continua na tela.');
  if (!ok && aberta && c.id) { const n = achar(c.id); if (n && n.atualizado_em !== c.atualizado_em) { aberta.c = n; showToast('Esta campanha mudou em outra tela. O teu texto continua aqui: confere e toca em Guardar de novo para valer o teu.', 'error', 9000); } }
  if (ok) { campFechar(true); showToast(c.id ? 'Guardado.' : 'Guardado como rascunho. Só sai quando tu programares.', 'success', 5000); }
}

// ---- arquivo do ano ----
export async function campArquivo(ev) {
  const arqs = [...ev.target.files]; ev.target.value = ''; const js = arqs.filter(a => /\.json$/i.test(a.name)), imgs = new Map(arqs.filter(a => !/\.json$/i.test(a.name)).map(a => [a.name.normalize('NFC').toLowerCase(), a]));
  if (js.length !== 1) { showToast('Escolhe um arquivo .json (as fotos podem ir junto, na mesma escolha).', 'error', 6000); return; }
  const maior = Math.max(0, ...[...numeros.values()].map(n => n.pessoas), new Set(S.DB.map(c => String(c.email || '').trim().toLowerCase()).filter(Boolean)).size), r = lerCalendario(await js[0].text(), { antes: Math.min(3, Math.max(0, Math.ceil(maior / Math.max(1, porDia())) - 1)) }), por = new Map(lista.filter(c => c.codigo).map(c => [c.codigo, c]));
  carga = { erros: r.erros, novas: [], mudam: [], ficam: [], passadas: [], semFoto: [], fotosRuins: [] };
  for (const i of r.itens) {
    const ja = por.get(i.codigo), nomeFoto = i.foto; i.foto = undefined;
    if (ja && ja.estado !== 'rascunho') { carga.ficam.push(i); continue; } if (i.fim < hojeBR()) { carga.passadas.push(i); continue; }
    if (nomeFoto) { const a = imgs.get(nomeFoto.split(/[\\/]/).pop().normalize('NFC').toLowerCase()); if (!a) carga.semFoto.push(`${i.nome}: ${nomeFoto.slice(0, 60)}`); else try { i.foto = await reduzirFoto(a); } catch (e) { carga.fotosRuins.push(i.nome); } }
    (ja ? carga.mudam : carga.novas).push(ja ? { ...i, ja } : i);
  }
  desenharCarga(); campo('camp-carga').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function desenharCarga() {
  const el = campo('camp-carga'); if (!el) return; if (!carga) { el.innerHTML = ''; return; } const c = carga, n = c.novas.length + c.mudam.length, l = (t, xs) => xs.length ? `<div class="camp-aviso">${t}: ${xs.map(esc).join(' | ')}</div>` : '', nomes = xs => xs.map(x => x.nome);
  el.innerHTML = `<div class="camp-carga"><b>${plural(n, 'campanha pronta', 'campanhas prontas')} para carregar</b><div class="reat-sub">${c.novas.length} novas, ${c.mudam.length} atualizam rascunhos. Entram como rascunho: nada sai até tu programares.</div>${[...c.novas, ...c.mudam].map(i => `<div class="reat-sub">${datas(i)} · ${esc(i.nome)} · para ${esc(quem(i))}${i.foto ? ' · com foto' : ''}</div>`).join('')}${l('Já programadas ou canceladas, não mexo', nomes(c.ficam))}${l('Data que já passou, fica fora', nomes(c.passadas))}${l('Foto que não veio junto (entra sem ela)', c.semFoto)}${l('Foto que não abriu (entra sem ela)', c.fotosRuins)}${l('Com problema, fica fora', c.erros)}
    <div class="reat-bts">${n ? '<button class="em2-sel-btn reat-enviar" id="camp-carregar" onclick="campCarregar()">Carregar como rascunho</button>' : ''}<button class="em2-sel-btn" onclick="campDescartar()">${n ? 'Desistir' : 'Fechar'}</button></div></div>`;
}
export function campDescartar() { carga = null; desenharCarga(); }
export async function campCarregar() {
  if (!carga) return; const c = carga, total = c.novas.length + c.mudam.length; let n = 0;
  const ok = await fazer(async () => { try { for (const i of c.novas) { conta(await tabelaCampanhas().insert({ ...i, foto: i.foto || null }).select('id')); n++; } for (const { ja, codigo: _, foto: f, ...i } of c.mudam) { await mudar(ja, f ? { ...i, foto: f } : i); n++; } } catch (e) { throw dito(`Carreguei ${n} de ${total} e parei. Escolhe o arquivo de novo: o que já entrou não duplica.`); } finally { carga = null; } }, '');
  if (ok) showToast(`${plural(n, 'campanha carregada', 'campanhas carregadas')} como rascunho. Revisa e programa.`, 'success', 6000);
}
addEventListener('beforeunload', e => { if (campo('camp-editor') && mexeu()) { e.preventDefault(); e.returnValue = ''; } });
Object.assign(window, { renderCampanhas, campRitmo, campProgramar, campProgramarTodas, campPausar, campPausarTudo, campCancelar, campApagar, campAntes, campLiberar, campSaiu, campNova, campEditar, campPrevia, campFoto, campSemFoto, campFechar, campGuardar, campArquivo, campDescartar, campCarregar });
