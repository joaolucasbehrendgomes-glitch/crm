// Sala: segundo. O segundo e-mail automatico: prazo, texto e o liga/desliga. Quem envia e a funcao segundo-email, no servidor; esta tela nunca envia nada.
import { _sb } from './config.js';
import { S } from './estado.js';
import { esc, showToast } from './utilidades.js';
import { marcaErrada, nomeCerto, porTrato } from './nomes.js';
import { EM2_SAIDA, em2Html, porNome } from './texto.js';
import { tabelaEnviados, tabelaRespostas, tabelaSegundo } from './tabelas.js';

// texto do Joao (29/12/2026). "Feliz Ano Novo" (assunto) e "Feliz 2027" sao de epoca: trocar quando passar o comeco do ano
export const SEGUNDO_TEXTO = { assunto: 'Feliz Ano Novo, espero que esteja tudo bem contigo e a família', corpo: `Oi, {nome}, tudo bem? {como vai}

Escrevi faz uns dias e fiquei lembrando de ti.

Quando tu procuraste a gente, a ideia era sobre um imóvel, né? Fiquei curioso para saber como ficou: se já compraste, se ainda procuras algo, se hoje pensas em vender algo. Como é que está tudo? Conseguiste resolver essa questão?

Então, fica à vontade para me responder, tanto por aqui quanto pelo WhatsApp. Tem o meu contato aí embaixo, com o link do WhatsApp, tudo bem?

E para qualquer coisa a mais que esteja ao meu alcance, se quiseres tirar alguma dúvida ou me sugerir algo, enfim, me dá um alô, pode contar comigo.

Feliz 2027 e um grande abraço para {o senhor} e toda a família.

João Lucas
Especialista em imóveis de alto padrão
WhatsApp: (48) 9 9134-6113
CRECI-SC 49088` };
const campo = id => document.getElementById(id);
const COMO = { nao: 'receberia', respondeu: 'já respondeu', voltou: 'o e-mail voltou', sem_certeza: 'sem certeza: fica fora' };
const MOTIVO = { gmail: 'Não consegui ler o seu Gmail agora. Sem ler, ninguém recebe.', incompleto: 'Preencha o prazo e o texto e clique em Guardar.', ninguem: 'Hoje ninguém receberia: ou o prazo ainda não venceu, ou todos já responderam.', sem_login: 'Entre de novo no CRM.', nao_e_dono: 'Este usuário não pode usar esta função.', sem_config: 'O envio ainda não foi ligado no servidor.' };
let cfg = null, lido = false, ocupado = false, pedido = 0;
const hojeISO = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const dia = t => new Date(t).toLocaleDateString('pt-BR');

async function contar() {                                             // so numeros; se falhar, a caixa aparece sem eles
  const n = async q => { const { count, error } = await q; if (error) throw error; return count || 0; };
  try {
    const [saiu, resp] = await Promise.all([n(tabelaEnviados().select('id', { count: 'exact', head: true }).eq('user_id', S.currentUser?.id).eq('status', 'enviado').like('chave', 'segundo|%')), n(tabelaRespostas().select('envio_id', { count: 'exact', head: true }).eq('user_id', S.currentUser?.id).eq('como', 'respondeu'))]);
    return `${saiu} segundo${saiu === 1 ? '' : 's'} e-mail${saiu === 1 ? '' : 's'} enviado${saiu === 1 ? '' : 's'} · ${resp} ${resp === 1 ? 'pessoa respondeu' : 'pessoas responderam'} antes`;
  } catch (e) { return ''; }
}
export async function renderSegundo() {
  const el = campo('em2-segundo'); if (!el || ocupado || (lido && mudou())) return;     // nao apaga o que ele esta escrevendo
  const meu = ++pedido, { data, error } = await tabelaSegundo().select('ligado,dias,desde,assunto,corpo,relogio').eq('user_id', S.currentUser?.id).maybeSingle(); if (meu !== pedido) return;
  el.hidden = false;
  if (error) { lido = false; el.innerHTML = '<div class="em2-box-title">🔁 Segundo e-mail automático</div><div class="reat-sub">Não consegui ler esta parte agora. Abra a tela de novo.</div>'; return; }
  cfg = data; const numeros = await contar(); if (meu !== pedido) return; desenhar(numeros); lido = true;
}
const tela = () => ({ dias: campo('seg-dias').value.trim(), assunto: campo('seg-assunto').value.trim(), corpo: campo('seg-corpo').value.trim() });
const guardado = () => ({ dias: String(cfg?.dias || ''), assunto: cfg?.assunto || SEGUNDO_TEXTO.assunto, corpo: cfg?.corpo || SEGUNDO_TEXTO.corpo });
const mudou = () => { if (!campo('seg-corpo')) return false; const t = tela(), g = guardado(); return ['dias', 'assunto', 'corpo'].some(k => t[k] !== g[k]); };
function desenhar(numeros = '') {
  const g = guardado(), on = !!cfg?.ligado;
  campo('em2-segundo').innerHTML = `<div class="em2-box-title">🔁 Segundo e-mail automático <span class="seg-estado${on ? ' on' : ''}" id="seg-estado">${on ? 'LIGADO' : 'DESLIGADO'}</span></div>
    <div class="reat-sub">${on ? `Vale para os e-mails em massa que saíram a partir de ${dia(cfg.desde)}. Sai sozinho em dias úteis, das 9h às 18h, no máximo 30 por dia, dentro do limite de 100.` : 'Quem não responder ao seu e-mail recebe este outro depois do prazo. Nada sai enquanto estiver desligado.'}</div>
    ${numeros ? `<div class="reat-sub">${numeros}</div>` : ''}
    <div class="em2-linha seg-prazo"><label class="em2-rot" for="seg-dias">Quantos dias esperar pela resposta</label><input class="fi" id="seg-dias" type="number" inputmode="numeric" min="2" max="60" placeholder="?" value="${esc(g.dias)}"></div>
    <label class="em2-rot" for="seg-assunto">Assunto</label><input class="fi" id="seg-assunto" maxlength="200" value="${esc(g.assunto)}" oninput="segPrevia()">
    <label class="em2-rot" for="seg-corpo">Mensagem</label><div class="reat-sub">{nome} vira o nome da pessoa. {como vai} vira "Como está o amigo? Como vai o senhor..." ou "Como está a amiga? Como vai a senhora...". {o senhor} vira "o senhor" ou "a senhora". Sem certeza pelo nome, sai "Como estás?" e "ti".</div><textarea class="fi" id="seg-corpo" rows="12" maxlength="8000" oninput="segPrevia()">${esc(g.corpo)}</textarea>
    <details class="em2-dobra"><summary>Ver como a pessoa recebe</summary><div class="em2-prev-subj" id="seg-prev-assunto"></div><div class="em2-prev-body" id="seg-prev"></div></details>
    <div class="reat-bts seg-bts"><button class="em2-sel-btn" onclick="segGuardar()">Guardar</button><button class="em2-sel-btn" onclick="segVer()">Ver quem receberia</button><button class="em2-sel-btn ${on ? '' : 'reat-enviar'}" id="seg-liga" onclick="${on ? 'segDesligar()' : 'segLigar()'}">${on ? 'Desligar' : 'Ligar'}</button></div>
    <div id="seg-lista" role="status"></div>
    <div class="reat-sub">Só ficam de fora quem já respondeu e quem pediu para sair. Quem clicou no e-mail também recebe. Resposta no seu telefone que não está no CRM, ele não enxerga: marque a pessoa em "Alguém respondeu?".</div>`;
  segPrevia();
}
export function segPrevia() {
  const t = tela(), nome = nomeCerto('Maria Silva');
  campo('seg-prev-assunto').textContent = porTrato(porNome(t.assunto, nome), nome); campo('seg-prev').innerHTML = em2Html(porTrato(porNome(t.corpo, nome), nome) + '\n\n' + EM2_SAIDA, null);
}
function erroNoTexto(t, comPrazo) {
  const d = Number(t.dias);
  if ((comPrazo || t.dias) && !(Number.isInteger(d) && d >= 2 && d <= 60)) return 'Escolha o prazo, de 2 a 60 dias.';
  if (!t.assunto || !t.corpo) return 'Preencha o assunto e a mensagem.';
  if (marcaErrada(t.assunto + t.corpo)) return 'Aqui só funcionam as marcas {nome}, {como vai} e {o senhor}. Tire as outras entre chaves.';
  return '';
}
async function gravar(mais, aviso, ligar = false) {
  if (ocupado) { showToast('Ainda estou gravando. Espere um instante e tente de novo.', 'info', 4000); return false; } ocupado = true; pedido++;
  try {
    const nova = { ...mais, atualizado_em: new Date().toISOString() }, { data, error } = ligar ? await tabelaSegundo().update(nova).eq('user_id', S.currentUser?.id).select('ligado') : await tabelaSegundo().upsert(nova, { onConflict: 'user_id' });   // ligar e update: no upsert o banco confere a linha nova, que nao tem a senha do relogio, e recusaria sempre
    if (error || (ligar && data?.[0]?.ligado !== true)) { showToast('Não consegui gravar. Nada mudou.', 'error', 5000); return false; }
    cfg = { ...cfg, ...nova }; showToast(aviso, 'success', 5000); return true;
  } finally { ocupado = false; }
}
const doTexto = t => ({ dias: t.dias ? Number(t.dias) : null, assunto: t.assunto, corpo: t.corpo });
export async function segGuardar() {
  const t = tela(), erro = erroNoTexto(t, !!cfg?.ligado); if (erro) { showToast(erro, 'error', 5000); return; }
  if (await gravar(doTexto(t), cfg?.ligado ? 'Guardado. Os próximos já saem assim.' : 'Guardado. Continua desligado.')) desenhar();
}
export async function segLigar() {
  const t = tela(), erro = erroNoTexto(t, true); if (erro) { showToast(erro, 'error', 5000); if (erro.includes('prazo')) campo('seg-dias').focus(); return; }
  if (!cfg?.relogio) { showToast('O envio automático ainda não foi instalado no servidor. Dá para guardar o texto e o prazo; ligar, ainda não.', 'error', 6000); return; }
  const d = prompt(`Vale para os e-mails em massa que saíram a partir de que dia? (dia/mês/ano)`, hojeISO().split('-').reverse().join('/')); if (d === null) return;
  const x = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s*$/.exec(d), desde = x && new Date(+x[3], x[2] - 1, +x[1]); if (!desde || desde.getDate() !== +x[1] || desde.getMonth() !== x[2] - 1) { showToast('Não entendi a data. Nada foi ligado.', 'error', 5000); return; }
  if (!confirm(`LIGAR o segundo e-mail automático?\n\nA partir de agora, quem recebeu um e-mail em massa desde ${dia(desde)} e não respondeu em ${t.dias} dias recebe este segundo e-mail sozinho, sem você clicar. E-mail com mais de ${Number(t.dias) + 30} dias já não conta.\n\nVocê pode desligar aqui quando quiser.`)) return;
  if (await gravar({ ...doTexto(t), desde: desde.toISOString(), ligado: true }, 'Segundo e-mail LIGADO.', true)) desenhar();
}
export async function segDesligar() {                                 // sem pergunta: parar tem de ser facil
  // nao espera nenhuma outra gravacao: um Guardar lento ou preso nao pode segurar o Desligar (ele nunca grava "ligado")
  const bt = campo('seg-liga'); bt.disabled = true; bt.textContent = 'Desligando...'; pedido++;
  const { error } = await tabelaSegundo().upsert({ ligado: false, atualizado_em: new Date().toISOString() }, { onConflict: 'user_id' }).then(r => r, e => ({ error: e }));
  if (error) { bt.disabled = false; bt.textContent = 'Desligar'; showToast('NÃO consegui desligar: continua LIGADO. Tente de novo.', 'error', 8000); return; }
  cfg = { ...cfg, ligado: false }; showToast('Desligado. Nenhum outro segundo e-mail sai.', 'success', 5000);
  const t = tela(), sujo = mudou(); desenhar(); if (sujo) { campo('seg-dias').value = t.dias; campo('seg-assunto').value = t.assunto; campo('seg-corpo').value = t.corpo; segPrevia(); }
}
export async function segVer() {
  const el = campo('seg-lista'); if (mudou() || !cfg?.dias) { showToast('Escolha o prazo e clique em Guardar antes de ver a lista.', 'error', 5000); return; }
  el.innerHTML = '<div class="reat-sub">Lendo o seu Gmail. Nada está sendo enviado...</div>';
  let r = null; try { const { data, error } = await _sb.functions.invoke('segundo-email', { body: { modo: 'ver' } }); r = data; if (error) r = await error.context?.json?.().catch(() => null); } catch (e) { /* r fica nulo */ }
  if (!campo('seg-lista')) return; const alvo = campo('seg-lista');
  if (!r?.pessoas?.length) { alvo.innerHTML = `<div class="reat-lote">${MOTIVO[r?.motivo] || 'Não consegui ver agora. Tente de novo.'}</div>`; return; }
  const sim = r.pessoas.filter(p => p.como === 'nao').length;
  alvo.innerHTML = `<div class="reat-lote">Das ${r.pessoas.length} primeiras da fila, ${sim} ${sim === 1 ? 'receberia' : 'receberiam'}. Nada foi enviado.${r.motivo === 'gmail' ? ' O Gmail parou de responder no meio.' : ''}</div>` + r.pessoas.map(p => `<div class="reat-item"><div><b>${esc(p.nome || p.para)}</b><div class="reat-sub">${esc(p.para)}</div></div><span class="seg-como${p.como === 'nao' ? ' sim' : ''}">${COMO[p.como] || 'fica fora'}</span></div>`).join('');
}
Object.assign(window, { renderSegundo, segPrevia, segGuardar, segLigar, segDesligar, segVer });
