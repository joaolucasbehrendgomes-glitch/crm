// Sala: reativacao da base antiga. Prepara o lote do dia; so envia quando o corretor clica em Enviar (js/envio.js, Gmail dele pelo servidor).
// Guarda so o andamento, na tabela follow_ups, uma linha por pessoa e etapa: chave_externa = reativacao|<etapa>|<cliente>|<e-mail>.
// cliente_id fica vazio de proposito: apagar o lead nao pode apagar o "nao quero receber".
import { S } from './estado.js';
import { noMercado } from './mercado.js';
import { buildWA, esc, showToast } from './utilidades.js';
import { calcNota, temTelefone } from './nota.js';
import { apagarModelo, enviarEmail, guardarModelo, lerModelos, pausa, resumoLote, telaAcesa } from './envio.js';
import { tabelaClientes, tabelaFollowUps, tabelaInteracoes } from './tabelas.js';

export const LOTE_DO_DIA = 30;
export const MESES = [0, 3, 6, 12];          // quando sai cada e-mail, contado do primeiro
const DESCANSO_DIAS = 90;                    // quem teve contato ha menos que isso nao entra
const DIA = 86400000;
const PREFIXO = 'reativacao|';

const ASSINATURA = ['João Lucas', 'Corretor de Imóveis, CRECI/SC 49.088-F', 'www.joaolucasjurere.com.br'];
const SAIDA = 'Se preferir não receber mais meus e-mails, é só responder SAIR.';
export const TEXTOS = [
  { assunto: 'Um oi do João Lucas', titulo: 'Passando para dar um oi', linhas: ['Tudo bem com você e com a família?', 'Trabalho com imóveis. Se comprar, vender ou investir estiver nos seus planos, me conta como está hoje.', 'É só responder este e-mail.'] },
  { assunto: 'Está pensando em imóvel?', titulo: 'Está pensando em imóvel?', linhas: ['Passando para saber se você procura imóvel ou pensa em vender algum.', 'Se quiser, me responda com três coisas: cidade ou bairro, tipo de imóvel e para quando. Com isso eu procuro com calma para você.'] },
  { assunto: 'Posso te ajudar com algum imóvel?', titulo: 'Posso te ajudar?', linhas: ['Às vezes a dúvida não é qual imóvel comprar, e sim se é hora de comprar, vender ou esperar.', 'Se quiser conversar sobre isso, sem compromisso, me responda por aqui e a gente marca um horário.'] },
  { assunto: 'Ainda faz sentido a gente conversar?', titulo: 'Ainda faz sentido?', linhas: ['Este é o último e-mail que mando sobre este assunto, para não incomodar.', 'Se imóvel ainda estiver nos seus planos, me responda e eu retomo com você. Se não, fica o meu abraço e o contato à disposição.'] },
];

// ---- contas puras (testaveis sem tela) ----
export function primeiroNome(nome) {
  const p = String(nome || '').trim().split(/\s+/)[0];
  return /^\p{L}[\p{L}'’-]+$/u.test(p) ? p[0].toUpperCase() + p.slice(1).toLowerCase() : '';
}
export const emailValido = e => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/.test(String(e || '').trim());
const normal = e => String(e || '').trim().toLowerCase();
const chave = (c, etapa) => PREFIXO + [etapa, c.id, normal(c.email)].join('|');
const somaMeses = (d, n) => { const r = new Date(d), dia = r.getDate(); r.setDate(1); r.setMonth(r.getMonth() + n); r.setDate(Math.min(dia, new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; };
const mesmoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

// linhas de follow_ups -> consulta por lead: junta o que ha pelo id e pelo e-mail (lead apagado, repetido ou com e-mail corrigido)
export function andamento(linhas, agora = new Date()) {
  const m = new Map(); let feitosHoje = 0;
  const por = k => m.get(k) || m.set(k, { feitos: 0, proximas: [], saiu: false, respondeu: false }).get(k);
  for (const l of linhas) {
    const x = /^reativacao\|(\w+)\|([^|]*)\|(.*)$/.exec(l.chave_externa || ''); if (!x) continue;
    const feito = l.status === 'concluido', n = Number(x[1]);
    if (n && feito && l.concluido_em && mesmoDia(l.concluido_em, agora)) feitosHoje++;
    for (const a of [x[2] && por('i' + x[2]), x[3] && por('e' + x[3])].filter(Boolean)) {   // sem e-mail nao junta ninguem
      if (x[1] === 'saiu' || x[1] === 'respondeu') a[x[1]] ||= feito;
      else if (feito) a.feitos = Math.max(a.feitos, n);
      else if (l.status === 'pendente') a.proximas.push({ n, quando: Date.parse(l.agendado_para) });
    }
  }
  const nada = { feitos: 0, proximas: [], saiu: false, respondeu: false };
  const de = (...leads) => {
    const as = leads.flatMap(c => [m.get('i' + c.id) || nada, (normal(c.email) && m.get('e' + normal(c.email))) || nada]);
    const feitos = Math.max(...as.map(a => a.feitos)), depois = as.flatMap(a => a.proximas).filter(p => p.n > feitos).map(p => p.quando);
    return { feitos, proxima: depois.length ? Math.max(...depois) : null, saiu: as.some(a => a.saiu), respondeu: as.some(a => a.respondeu) };
  };
  return { de, feitosHoje };
}

// Quem recebe hoje: primeiro quem ja comecou e chegou a data; depois gente nova, pela maior nota. Um e-mail = uma pessoa.
export function loteDeHoje(clientes, linhas, interacoes = [], { agora = new Date(), tamanho = LOTE_DO_DIA, donoId = null, mostrar = () => true } = {}) {
  const and = andamento(linhas, agora), limite = agora.getTime() - DESCANSO_DIAS * DIA;
  const recente = new Set(interacoes.filter(i => Date.parse(i.created_at) > limite).map(i => i.cliente_id));   // editar a ficha nao e falar com a pessoa
  const grupos = new Map();
  for (const c of clientes) if ((!donoId || !c.userId || c.userId === donoId) && emailValido(c.email)) grupos.set(normal(c.email), [...(grupos.get(normal(c.email)) || []), c]);
  const devidos = [], novos = [];
  for (const g of grupos.values()) {
    const a = and.de(...g);
    if (a.saiu || a.respondeu || g.some(desligado) || g.some(c => c.status !== 'Novo Lead' || recente.has(c.id))) continue;   // ja em atendimento ou encerrado: e com o corretor
    const visiveis = g.filter(mostrar); if (!visiveis.length) continue;   // a chave do mercado so esconde: as travas acima olham todos
    const nota = c => calcNota(c, agora)?.nota ?? 0, c = visiveis.sort((x, y) => nota(y) - nota(x) || String(x.id).localeCompare(String(y.id)))[0];
    if (!a.feitos) novos.push({ c, etapa: 1, nota: nota(c) });
    else if (a.feitos < MESES.length && a.proxima && a.proxima <= agora.getTime()) devidos.push({ c, etapa: a.feitos + 1, quando: a.proxima });
  }
  devidos.sort((x, y) => x.quando - y.quando);
  novos.sort((x, y) => y.nota - x.nota || String(x.c.nome).localeCompare(String(y.c.nome)));
  return { lote: [...devidos, ...novos].slice(0, Math.max(0, tamanho - and.feitosHoje)), esperando: novos.length, devidos: devidos.length, feitosHoje: and.feitosHoje };
}

// modelo = { assunto, corpo } editado pelo corretor; {nome} vira o primeiro nome. Saudacao, assinatura e o aviso de SAIR entram sempre.
export const corpoPadrao = etapa => TEXTOS[etapa - 1].linhas.join('\n\n');
// {nome} = primeiro nome. Sem nome (ou nome estranho): no comeco da frase leva junto a virgula seguinte e poe maiuscula; no meio, a virgula anterior. Nunca engole quebra de linha
export function porNome(s, nome) { const n = primeiroNome(nome); return (n ? String(s).replaceAll('{nome}', () => n) : String(s).replace(/(^|\n|[.!?][ \t]+)\{nome\}[ \t]*[,!:]?[ \t]*(\p{L}?)/gu, (_, a, l) => a + l.toUpperCase()).replace(/,?[ \t]*\{nome\}/g, '')).trim(); }
export function montarEmail(c, etapa, modelo = null) {
  const t = TEXTOS[etapa - 1], n = primeiroNome(c.nome), oi = n ? `Olá, ${n}!` : 'Olá!';
  const por = s => porNome(s, c.nome);
  const assunto = por(modelo?.assunto || t.assunto).replace(/\s+/g, ' ') || t.assunto, titulo = assunto === t.assunto ? t.titulo : assunto;
  const linhas = por(modelo?.corpo || corpoPadrao(etapa)).split(/\n\s*\n/).map(l => l.trim()).filter(Boolean);
  const texto = [oi, ...linhas, 'Abraço,\n' + ASSINATURA.join('\n'), SAIDA].join('\n\n');
  const p = 'margin:0 0 16px;font:16px/1.6 Arial,sans-serif;color:#2b2b2b';
  // so tabela e cor: o Gmail descarta estilo de pagina e imagem embutida
  const html = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;border:1px solid #e3ddd0"><tr><td bgcolor="#14213d" style="background:#14213d;padding:28px 32px"><div style="font:12px Arial,sans-serif;letter-spacing:2px;color:#d9b45b">JOÃO LUCAS · CORRETOR DE IMÓVEIS</div><div style="font:26px/1.3 Georgia,serif;color:#ffffff;margin-top:8px">${esc(titulo)}</div></td></tr><tr><td bgcolor="#ffffff" style="background:#ffffff;padding:28px 32px"><p style="${p}">${esc(oi)}</p>${linhas.map(l => `<p style="${p}">${esc(l).replace(/\n/g, '<br>')}</p>`).join('')}<p style="${p};margin-bottom:0">Abraço,<br><b>${ASSINATURA[0]}</b><br>${ASSINATURA[1]}<br><a href="https://${ASSINATURA[2]}" style="color:#8a6a1f">${ASSINATURA[2]}</a></p></td></tr><tr><td bgcolor="#f6f3ec" style="background:#f6f3ec;padding:14px 32px;font:12px/1.5 Arial,sans-serif;color:#5c5c5c">${SAIDA}</td></tr></table>`;
  return { para: c.email.trim(), assunto, texto, html, cliente: c.id, chave: PREFIXO + etapa + '|' + normal(c.email) };   // por endereco: o gemeo nao recebe de novo
}

// linhas a gravar quando o corretor diz "ja enviei"
export function linhasDeEnvio(c, etapa, donoId, agora = new Date(), inicio = agora) {
  const base = { user_id: donoId, cliente_id: null };
  const saida = [{ ...base, chave_externa: chave(c, etapa), motivo: `Reativação: e-mail ${etapa} de ${MESES.length}`, status: 'concluido', agendado_para: agora.toISOString(), concluido_em: agora.toISOString() }];
  if (etapa < MESES.length) {
    // conta do primeiro envio, mas nunca menos de 60 dias depois deste (se um atrasar, o seguinte nao vem colado)
    const quando = new Date(Math.max(somaMeses(inicio, MESES[etapa]).getTime(), agora.getTime() + 60 * DIA));
    saida.push({ ...base, chave_externa: chave(c, etapa + 1), motivo: `Reativação: e-mail ${etapa + 1} de ${MESES.length}`, status: 'pendente', agendado_para: quando.toISOString(), concluido_em: null });
  }
  return saida;
}

// ---- tela ----
let lidas = false, resultado = '';                                                     // como terminou o ultimo lote: fica na tela, um aviso nao cobre o outro
let modelos = {}, modelosLidos = false, aberto = null, lote = null;                          // aberto = pessoa na previa; lote = { total, feitos, parar } durante o envio de todos
let linhas = [], interacoes = [], pedido = 0, atual = [], gravando = false, redesenhar = false, desenhadoEm = 0, ultimo = null;
const esperar = () => showToast('Um instante: ainda estou gravando a anterior. Clique de novo.', 'error');
async function lerTudo(tabela, colunas, filtro = q => q) {
  const tudo = [];
  for (let de = 0; ; de += 1000) {                                   // o Supabase devolve no maximo 1000 por vez
    const { data, error } = await filtro(tabela().select(colunas)).order('id').range(de, de + 999);
    if (error) throw error;
    tudo.push(...data); if (data.length < 1000) return tudo;
  }
}
async function ler() {                                                // devolve false se falhou ou se outra leitura/gravacao passou na frente
  const meu = ++pedido, eu = S.currentUser?.id;
  const [f, i] = await Promise.all([lerTudo(tabelaFollowUps, 'id,chave_externa,motivo,status,agendado_para,concluido_em', q => q.eq('user_id', eu).like('chave_externa', PREFIXO + '%')), lerTudo(tabelaInteracoes, 'id,cliente_id,created_at')]);
  if (meu !== pedido) return false;
  linhas = f; interacoes = i; lidas = true; return true;
}
export async function renderReativacao() {
  const el = document.getElementById('reat-corpo'); if (!el) return;
  if (gravando || lote) { redesenhar = true; return; }                         // uma leitura nova aqui faria a gravacao em curso desistir
  const meu = pedido + 1;
  try { modelos = await lerModelos(); modelosLidos = true; } catch (e) { modelosLidos = false; }
  try { if (await ler()) desenhar(); else if (gravando) redesenhar = true; }
  catch (e) { if (meu === pedido) { atual = []; el.innerHTML = '<div class="reat-vazio">Não consegui ler o andamento agora. Para não repetir e-mail para ninguém, a lista não aparece. Tente abrir de novo.</div>'; } }
}
// antes de copiar, abrir ou marcar: le de novo, porque outra aba ou o celular pode ter mexido
async function aindaVale(x, ficha = true) {                          // ficha=false ao marcar: o e-mail pode ja ter saido, e isso tem de ficar anotado
  try {
    if (!await ler()) { showToast('A lista estava mudando. Clique de novo.', 'error'); return false; }
    // a ficha tambem pode ter mudado em outro lugar (atendimento, perdido, e-mail corrigido, apagada)
    const eu = S.currentUser?.id, ids = ficha ? S.DB.filter(d => normal(d.email) === normal(x.c.email) && (!d.userId || d.userId === eu)).map(d => d.id) : [], minha = pedido;
    const { data, error } = !ficha ? { data: [] } : await tabelaClientes().select('id,status,email').in('id', ids);
    if (error) throw error;
    if (minha !== pedido) { showToast('A lista estava mudando. Clique de novo.', 'error'); return false; }
    const real = new Map(data.map(d => [d.id, d]));
    if (!ids.every(id => real.get(id)?.status === 'Novo Lead' && normal(real.get(id).email) === normal(x.c.email))) {
      for (const d of S.DB) { const n = ids.includes(d.id) && real.get(d.id); if (n) { d.status = n.status; d.email = n.email; } }
      showToast('A ficha desta pessoa mudou. Atualize a página antes de continuar.', 'error'); desenhar(); desenhadoEm = Date.now(); return false;
    }
  } catch (e) { showToast('Não consegui conferir o andamento. Tente de novo.', 'error'); return false; }
  if (loteDeHoje(S.DB, linhas, interacoes, { donoId: S.currentUser?.id, tamanho: Infinity, mostrar: c => c.id === x.c.id }).lote.some(y => y.c.id === x.c.id && y.etapa === x.etapa)) return true;
  showToast('Esta pessoa já foi marcada em outro lugar. Atualizei a lista.', 'error'); desenhar(); desenhadoEm = Date.now(); return false;
}
function desenhar() {
  const el = document.getElementById('reat-corpo');
  const r = loteDeHoje(S.DB, linhas, interacoes, { donoId: S.currentUser?.id, mostrar: noMercado });
  atual = r.lote;
  const dias = Math.ceil(r.esperando / LOTE_DO_DIA), and = andamento(linhas);
  const meus = S.DB.filter(c => (!c.userId || c.userId === S.currentUser?.id) && noMercado(c)), resp = meus.filter(c => { const a = and.de(c); return a.respondeu && !a.saiu; });
  const topo = `<div class="reat-num">${r.esperando} pessoas ainda não receberam o primeiro e-mail (cerca de ${dias} ${dias === 1 ? 'dia' : 'dias'}, ${LOTE_DO_DIA} por dia) · ${r.devidos} com retorno vencendo · ${r.feitosHoje} enviados hoje${ultimo && !lote ? ' <button class="em2-sel-btn" onclick="reatDesfazer()">Desfazer a última marca</button>' : ''}</div>`;
  const geral = lote ? `<div class="reat-lote" role="status">Enviando ${Math.min(lote.feitos + 1, lote.total)} de ${lote.total}. Deixe esta página aberta. <button class="em2-sel-btn" onclick="reatParar()">${lote.parar ? 'Parando...' : 'Parar'}</button></div>`
    : atual.length ? `<button class="em2-send-btn reat-todos" onclick="reatEnviarTodos()">📨 Enviar ${atual.length === 1 ? 'o e-mail' : `os ${atual.length} e-mails`} de hoje</button>` : '';
  const lista = atual.length ? atual.map(({ c, etapa }, i) => `<div class="reat-item"><div><b>${esc(c.nome || c.email)}</b><div class="reat-sub">${esc(c.email)} · e-mail ${etapa} de ${MESES.length}</div></div><div class="reat-bts">
    <button class="em2-sel-btn" onclick="reatVer(${i})">Ver e editar</button><button class="em2-sel-btn reat-enviar" onclick="reatEnviar(${i})">Enviar</button><button class="em2-sel-btn" onclick="reatMarcar(${i},'enviado')">Já enviei por fora</button><button class="em2-sel-btn" onclick="reatMarcar(${i},'saiu')">Não quer receber</button></div></div>`).join('')
    : `<div class="reat-vazio">${r.feitosHoje >= LOTE_DO_DIA ? 'O lote de hoje terminou. Amanhã tem mais.' : 'Ninguém para hoje.'}</div>`;
  const enviados = meus.filter(c => { const a = and.de(c); return (a.feitos || a.respondeu) && !a.saiu; });
  el.innerHTML = topo + (resultado && !lote ? `<div class="reat-lote" role="status">${esc(resultado)}</div>` : '') + geral + lista + `<div class="reat-tit">Alguém respondeu?</div><div class="reat-bts"><select id="reat-quem" aria-label="Quem respondeu"><option value="">Escolha a pessoa...</option>${enviados.map(c => `<option value="${esc(c.id)}">${esc(c.nome || c.email)}</option>`).join('')}</select><button class="em2-sel-btn" onclick="reatRetorno('respondeu')">Respondeu</button><button class="em2-sel-btn" onclick="reatRetorno('saiu')">Pediu para sair</button></div>`
    + resp.map(c => `<div class="reat-item"><div><b>${esc(c.nome || c.email)}</b><div class="reat-sub">respondeu ao e-mail</div></div>${temTelefone(c) && buildWA(c.telefone) ? `<a class="wa-pill" target="_blank" rel="noopener" href="${esc(buildWA(c.telefone))}">💬 WhatsApp</a>` : ''}</div>`).join('');
}
const caixa = () => document.getElementById('reat-previa');
const nomeModelo = etapa => 'reativacao-' + etapa;
const editado = () => ({ assunto: document.getElementById('reat-assunto').value.trim(), corpo: document.getElementById('reat-texto').value.trim() });
export function reatVer(i) {
  const x = atual[i]; if (!x) return; aberto = x;
  const m = modelos[nomeModelo(x.etapa)], assunto = m?.assunto || TEXTOS[x.etapa - 1].assunto, corpo = m?.corpo || corpoPadrao(x.etapa);
  caixa().innerHTML = `<div class="reat-tit">E-mail ${x.etapa} para ${esc(x.c.nome || x.c.email)}</div><div class="reat-sub">Para: ${esc(x.c.email.trim())}</div>
    <label class="reat-sub" for="reat-assunto">Assunto</label><input class="fi" id="reat-assunto" maxlength="200" oninput="reatPrevia()" value="${esc(assunto)}">
    <label class="reat-sub" for="reat-texto">Texto (o "Olá", a sua assinatura e o aviso de SAIR entram sozinhos; {nome} vira o nome da pessoa)</label><textarea class="fi" id="reat-texto" rows="7" maxlength="8000" oninput="reatPrevia()">${esc(corpo)}</textarea>
    <div class="reat-bts"><button class="em2-sel-btn reat-enviar" onclick="reatEnviarAberto()">Enviar só para esta pessoa</button><button class="em2-sel-btn" onclick="reatGuardar()">Guardar este texto para todos</button>${m ? '<button class="em2-sel-btn" onclick="reatPadrao()">Voltar ao texto original</button>' : ''}<button class="em2-sel-btn" onclick="reatFechar()">Fechar</button></div><div id="reat-arte"></div>`;
  reatPrevia(); caixa().scrollIntoView({ block: 'nearest' });
}
export function reatPrevia() { if (aberto) document.getElementById('reat-arte').innerHTML = montarEmail(aberto.c, aberto.etapa, editado()).html; }
export function reatFechar() { aberto = null; caixa().innerHTML = ''; }
export async function reatGuardar() {
  if (!aberto) return; const m = editado(), nome = nomeModelo(aberto.etapa);
  if (!m.assunto || !m.corpo) { showToast('Escreva o assunto e o texto.', 'error'); return; }
  try { await guardarModelo(nome, m.assunto, m.corpo); modelos[nome] = { nome, ...m }; showToast(`Guardado: todos os próximos e-mails ${aberto.etapa} saem com este texto.`, 'success'); }
  catch (e) { showToast('Não consegui guardar o texto.', 'error'); }
}
export async function reatPadrao() {
  if (!aberto) return; const x = aberto, nome = nomeModelo(x.etapa);
  try { await apagarModelo(nome); delete modelos[nome]; const i = atual.indexOf(x); if (i >= 0) reatVer(i); else reatFechar(); showToast('Voltou ao texto original.', 'success'); } catch (e) { showToast('Não consegui voltar ao original.', 'error'); }
}
// envia e anota. A conferencia, o envio e a anotacao ficam sob a mesma trava. -> { feito, parar, motivo }
async function enviarPara(x, modelo, noLote = false) {
  let r = { feito: false, parar: false, motivo: 'mudou' };
  const gravou = await gravar(async () => {
    if (!await aindaVale(x)) return null;
    r = await enviarEmail(montarEmail(x.c, x.etapa, modelo));
    if (!r.feito) { showToast(r.mensagem, 'error', 6000); return null; }
    return linhasDeEnvio(x.c, x.etapa, S.currentUser.id, new Date(), inicioDe(x.c));
  }, { noLote, semDesfazer: true });
  if (r.feito && !gravou) { r = { ...r, parar: true, semNota: true }; showToast('O e-mail saiu, mas não consegui anotar. Clique em Enviar de novo: o CRM só anota, não repete.', 'error', 8000); }
  return r;
}
const semModelos = () => { if (modelosLidos) return false; showToast('Não consegui ler os seus textos guardados. Atualize a página antes de enviar.', 'error'); return true; };
export async function reatEnviar(i) {
  const x = atual[i]; if (!x) return; if (gravando || lote) return esperar(); if (semModelos()) return;
  const r = await enviarPara(x, modelos[nomeModelo(x.etapa)]);
  if (r.feito && !r.semNota) { if (aberto?.c.id === x.c.id) reatFechar(); showToast(r.ok ? `Enviado para ${x.c.nome || x.c.email}.` : 'Este já tinha sido enviado. Só anotei.', 'success'); }
}
export async function reatEnviarAberto() {
  if (!aberto) return; if (gravando || lote) return esperar(); const x = aberto, m = editado();
  if (!m.assunto || !m.corpo) { showToast('Escreva o assunto e o texto.', 'error'); return; }
  const r = await enviarPara(x, m);
  if (r.feito && !r.semNota) { reatFechar(); showToast(r.ok ? `Enviado para ${x.c.nome || x.c.email}.` : 'Este já tinha sido enviado. Só anotei.', 'success'); }
}
// quem fica de fora de qualquer e-mail -> motivo. Chaves: "e" + endereco e "i" + ficha. A ficha marcada leva junto o endereco que ela usa hoje: a gemea tambem fica de fora
export const desligado = c => /marcado como desligado no cadastro/i.test(c.obs || '');
export function quemSaiu() {
  const s = new Map(), m = 'pediu para não receber';
  for (const l of linhas) { const x = /^reativacao\|saiu\|([^|]*)\|(.*)$/.exec(l.chave_externa || ''); if (x && l.status === 'concluido') { if (x[1]) s.set('i' + x[1], m); if (x[2]) s.set('e' + normal(x[2]), m); } }
  for (const d of S.DB) { const por = s.get('i' + d.id) || (desligado(d) && 'desligado no cadastro antigo'); if (por) { if (!s.has('i' + d.id)) s.set('i' + d.id, por); if (normal(d.email) && !s.has('e' + normal(d.email))) s.set('e' + normal(d.email), por); } }
  return s;
}
// as marcas precisam ter sido lidas ao menos uma vez antes de qualquer envio
export async function lerMarcas() {
  for (let i = 0; i < 50 && !lidas; i++) { try { if (await ler()) break; } catch (e) { return false; } if (!lidas) await new Promise(r => setTimeout(r, 100)); }
  return lidas;
}
export function reatParar() { if (lote) { lote.parar = true; desenhar(); } }
export async function reatEnviarTodos() {
  if (gravando || lote) return esperar(); if (!atual.length || semModelos()) return;
  const fila = [...atual]; let semNota = false;
  if (!confirm(`Enviar agora ${fila.length} e-mail(s) pelo seu Gmail, um por um? Cada pessoa recebe só o dela.`)) return;
  if (lote || gravando) return; lote = { total: fila.length, feitos: 0, parar: false }; let enviados = 0; const naoFoi = [], duvidas = []; resultado = '';
  const segurar = e => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', segurar); const apagarTela = telaAcesa();
  try {
    reatFechar(); desenhar();
    for (const x of fila) {
      if (lote.parar) break;
      const r = await enviarPara(x, modelos[nomeModelo(x.etapa)], true);
      if (r.feito) enviados++; else (r.duvida ? duvidas : naoFoi).push(`${x.c.nome || x.c.email}: ${r.mensagem || 'a ficha ou a marca mudou.'}`);
      if (r.semNota) semNota = true;
      lote.feitos++; if (r.parar) break; desenhar();
      if (r.ok && lote.feitos < lote.total && !lote.parar) await pausa();
    }
  } finally { window.removeEventListener('beforeunload', segurar); apagarTela(); lote = null;
    resultado = resumoLote(enviados, naoFoi, duvidas) + (semNota ? ' Parei: o último saiu, mas não consegui anotar. Clique em Enviar de novo: o CRM só anota, não repete.' : '');
    desenhar(); if (redesenhar) { redesenhar = false; renderReativacao(); }
  }
  showToast(resumoLote(enviados, naoFoi, duvidas, true), naoFoi.length || duvidas.length || semNota ? 'error' : 'success', 6000);
}
const soltar = () => { gravando = false; if (redesenhar && !lote) { redesenhar = false; renderReativacao(); } };
// montar(): devolve as linhas a gravar, ou null para desistir. A leitura e a gravacao ficam juntas, com a trava ligada.
async function gravar(montar, { noLote = false, semDesfazer = false } = {}) {
  // a lista sobe depois de cada marca: um clique duplo cairia na pessoa seguinte
  if (gravando || (lote && !noLote) || (!noLote && Date.now() - desenhadoEm < 700)) return esperar(); gravando = true;
  try {
    const novas = await montar(); if (!novas) return;
    pedido++;                                                         // leitura que comecou antes nao pode apagar esta marca
    const { error } = await tabelaFollowUps().upsert(novas, { onConflict: 'user_id,chave_externa' });
    if (error) { showToast('Não consegui gravar. Nada mudou na lista.', 'error'); return; }
    ultimo = semDesfazer ? null : { novas, antes: linhas.filter(l => novas.some(n => n.chave_externa === l.chave_externa)) };
    linhas = [...linhas.filter(l => !novas.some(n => n.chave_externa === l.chave_externa)), ...novas]; pedido++;
    desenhar(); desenhadoEm = Date.now();
    return true;
  } finally { soltar(); }
}
export async function reatDesfazer() {
  if (gravando || lote) return esperar(); if (!ultimo) return; gravando = true;
  try {
    const { novas, antes, tentou } = ultimo, falhou = () => showToast('Não consegui desfazer.', 'error');
    try { if (!await ler()) return falhou(); } catch (e) { return falhou(); }
    // so desfaz o que ainda esta como esta tela deixou: a marca feita em outra aba fica
    // (ou como um desfazer interrompido no meio deixou: ja devolvido, ou ja tirado)
    const mesma = (l, n) => l && l.status === n.status && Date.parse(l.concluido_em || 0) === Date.parse(n.concluido_em || 0);
    const igual = n => { const l = linhas.find(y => y.chave_externa === n.chave_externa), a = antes.find(y => y.chave_externa === n.chave_externa); return mesma(l, n) || (a ? mesma(l, a) : !l && tentou); };
    if (!novas.every(igual)) { ultimo = null; showToast('Isto mudou em outro lugar. Não desfiz nada.', 'error'); desenhar(); return; }
    pedido++; ultimo.tentou = true;
    const tirar = novas.map(n => n.chave_externa).filter(k => !antes.some(a => a.chave_externa === k));
    // primeiro devolve o que havia; so depois tira o que entrou: falha no meio nunca faz repetir e-mail
    if (antes.length) { const { error } = await tabelaFollowUps().upsert(antes.map(({ id, ...a }) => ({ ...a, cliente_id: null, user_id: S.currentUser.id })), { onConflict: 'user_id,chave_externa' }); if (error) return falhou(); }
    for (const k of tirar) { const { error } = await tabelaFollowUps().delete().eq('user_id', S.currentUser.id).eq('chave_externa', k); if (error) return falhou(); }
    linhas = [...linhas.filter(l => !novas.some(n => n.chave_externa === l.chave_externa)), ...antes]; ultimo = null; pedido++;
    desenhar(); desenhadoEm = Date.now();
  } finally { soltar(); }
}
function linhasDeFim(c, tipo) {
  const agora = new Date().toISOString(), dono = S.currentUser.id, base = { user_id: dono, cliente_id: null };
  const doLead = k => { const [, , id, ...mail] = k.split('|'); return id === String(c.id) || (!!normal(c.email) && mail.join('|') === normal(c.email)); };
  return [{ ...base, chave_externa: chave(c, tipo), motivo: tipo === 'saiu' ? 'Reativação: pediu para não receber' : 'Reativação: respondeu', status: 'concluido', agendado_para: agora, concluido_em: agora },
    ...linhas.filter(l => l.status === 'pendente' && doLead(l.chave_externa)).map(l => ({ ...base, chave_externa: l.chave_externa, motivo: 'Reativação: encerrada', status: 'cancelado', agendado_para: l.agendado_para, concluido_em: null }))];
}
const inicioDe = c => {                                              // dia do primeiro e-mail desta pessoa (ou hoje)
  const ts = linhas.filter(l => l.chave_externa.startsWith(PREFIXO + '1|') && l.concluido_em && (l.chave_externa.split('|')[2] === String(c.id) || l.chave_externa.endsWith('|' + normal(c.email)))).map(l => Date.parse(l.concluido_em));
  return ts.length ? new Date(Math.min(...ts)) : new Date();
};
export function reatMarcar(i, tipo) {
  const x = atual[i]; if (!x) return;
  return gravar(async () => {
    if (!await aindaVale(x, false)) return null;
    if (tipo === 'saiu') return linhasDeFim(x.c, 'saiu');
    return linhasDeEnvio(x.c, x.etapa, S.currentUser.id, new Date(), inicioDe(x.c));
  });
}
export function reatRetorno(tipo) {
  const c = S.DB.find(d => String(d.id) === document.getElementById('reat-quem').value);
  if (!c) { showToast('Escolha a pessoa', 'error'); return; }
  return gravar(async () => {
    try { if (!await ler()) return null; } catch (e) { showToast('Não consegui conferir o andamento. Tente de novo.', 'error'); return null; }
    return linhasDeFim(c, tipo);
  });
}
Object.assign(window, { renderReativacao, reatVer, reatPrevia, reatFechar, reatGuardar, reatPadrao, reatEnviar, reatEnviarAberto, reatEnviarTodos, reatParar, reatMarcar, reatRetorno, reatDesfazer });
