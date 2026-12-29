// Sala: email. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { doMercado } from './mercado.js';
import { S } from './estado.js';
import { esc, escObj, showToast } from './utilidades.js';
import { apagarModelo, enviarEmail, guardarModelo, lerEnviados, lerFoto, lerModelos, pausa, resumoDe, resumoLote, telaAcesa } from './envio.js';
import { lerMarcas, porNome, quemSaiu } from './reativacao.js';
import { mercadoDe } from './mercado.js';
import { goTo } from './utilidades.js';
import { amigoDe, juntarNomes, nomeCerto } from './nomes.js';



export const EM2_TEMPLATE_KEY = 'crm_em2_template';
export const EM2_DEFAULT_TEMPLATE = `{saudacao}, {nome}!

Ainda ontem estava lembrando {tratamento} e resolvi te enviar esse e-mail.

Tudo bem com você e a família?

Tenho um imóvel que pode ser exatamente o que você procura — negociação facilitada, estuda permuta aqui na região como parte do pagamento e ainda há possibilidade de parcelamento direto com o proprietário.

🏠 {imovel}
📍 {local}

Segue o link com fotos e todos os detalhes:
👉 {link}

Fico à disposição para qualquer dúvida!

Abraço,
João Lucas
Corretor de Imóveis — CRECI/SC 49.088-F
www.joaolucasjurere.com.br`;

export function em2GetTemplate() {
  return localStorage.getItem(EM2_TEMPLATE_KEY) || EM2_DEFAULT_TEMPLATE;
}
export function em2ResetTemplate() {
  if(!confirm('Restaurar o modelo padrão? O texto atual será perdido.')) return;
  localStorage.removeItem(EM2_TEMPLATE_KEY);
  document.getElementById('em2-corpo').value = EM2_DEFAULT_TEMPLATE;
  em2UpdatePreview();
  showToast('Modelo padrão restaurado!', 'success');
}

// Saudação automática por horário
export function em2Saudacao() {
  const h = new Date().getHours();
  if(h >= 5 && h < 12) return 'Bom dia';
  if(h >= 12 && h < 18) return 'Boa tarde';
  return 'Boa noite';
}

// Detectar gênero pelo nome (heurística PT-BR)
export function em2Tratamento(nome) {
  if(!nome) return 'você';
  const primeiro = nome.trim().split(' ')[0].toLowerCase();
  const masc = ['lucas','joão','pedro','carlos','paulo','marcos','andré','rafael','bruno','felipe','gabriel','gustavo','henrique','igor','jorge','leandro','marcelo','mateus','matheus','michael','miguel','nelson','otávio','ricardo','rodrigo','sergio','thiago','victor','wagner','alex','alan','antonio','roberto','daniel','diego','eduardo','fabio','fernando','francisco','gianluca','guilherme','hugo','ivan','jose','julio','kevin','leonardo','luis','luiz','mario','murilo','natan','nicolas','oscar','otavio','patrick','renan','renato','ruan','samuel','tiago','vinicius','vitor','willian','william','anderson','andre','augusto','caio','celso','cesar','claudio','davi','david','davi','denis','eder','eliton','eric','erick','evandro','ezequiel','fabiano','flavio','frederico','gilberto','gilmar','giovanni','glauco','glauber','heber','helio','heraldo','higor','humberto','italo','jairo','jeferson','jefferson','joaquim','jonatan','jonathan','jorge','josemar','josias','josue','junior','laercio','lazaro','leandro','levi','luan','lucio','magno','manoel','manuel','mauro','maxi','maximiliano','meison','moises','murilo','neilton','neto','newton','nilton','noel','oberlan','olimpio','orestes','osvaldo','otaviano'];
  const fem = ['ana','maria','julia','luiza','leticia','camila','fernanda','beatriz','isabela','jessica','amanda','larissa','mariana','patricia','sandra','sonia','adriana','aline','alicia','alice','angelica','bruna','carla','carolina','claudia','cristina','daniela','deborah','denise','elaine','elisa','elza','emilia','erica','fabiana','flavia','francine','francesca','gabriela','giovanna','giovana','gisele','gislaine','graziela','helen','helena','iara','ingrid','irene','isis','ivana','ivone','jaqueline','jeniffer','jennifer','josiane','josiely','juliana','karina','katia','kelly','lara','laura','ligia','lilian','liliane','livia','lorena','lucia','luciana','luiza','lydia','magda','magali','maira','manoela','marcela','margarida','marina','marlene','marta','melissa','micheli','michele','mirela','miriam','monique','nadia','natalia','natasha','nathalia','nayara','nicole','noeli','noemie','olivia','pamela','paula','priscila','rachel','rafaela','raquel','rebeca','renata','roberta','rosana','rosangela','rose','roseli','rosemeire','rosimara','ruth','sabrina','samara','sara','silvia','simone','solange','soraia','stefania','stephanie','sueli','suellen','tamiris','tamires','tatiana','thais','thamires','tiffany','valeria','vanessa','vera','veronica','viviane','wanessa','wendy','yasmim','yasmin'];
  if(masc.includes(primeiro)) return 'do senhor';
  if(fem.includes(primeiro)) return 'da senhora';
  // Heurística por terminação
  if(primeiro.endsWith('a') || primeiro.endsWith('ela') || primeiro.endsWith('ina')) return 'da senhora';
  return 'do senhor';
}

export function em2ApplyVars(template, contato) {
  const saud = em2Saudacao();
  const trat = em2Tratamento(contato.nome);
  return porAmigo(porNome(template.replace(/{saudacao}/g, saud), contato.nome), contato.nome)
    .replace(/{tratamento}/g, () => trat)
    .replace(/{imovel}/g, () => contato.imovel || 'imóvel exclusivo')
    .replace(/{local}/g, () => contato.local || 'nossa região')
    .replace(/{link}/g, () => contato.link || 'www.joaolucasjurere.com.br');
}

// {Meu amigo} = "Meu amigo" ou "Minha amiga". Sem certeza, a marca sai com a virgula e a frase comeca em maiuscula
const AMIGO = /\{meu amigo\}/i;
function porAmigo(t, nome) { const a = amigoDe(nome); return a ? t.replace(/\{meu amigo\}/gi, a) : t.replace(/\{meu amigo\}[ \t]*,?[ \t]*(\p{L}?)/giu, (_, l) => l.toUpperCase()); }
// texto pessoal, com a marca {Meu amigo}: nome que nao e nome (empresa, codigo) tambem nao entra no "Oi, {nome}" nem no assunto
const comNome = (c, corpo) => AMIGO.test(corpo) ? { ...c, nome: nomeCerto(c.nome) } : c;

// Inicializar email ao abrir aba
export function initEmail() {
  // Carregar template salvo
  const corpo = document.getElementById('em2-corpo'); if (!carregado) corpo.value = em2GetTemplate(); corpo.dataset.pronto = '1';   // com modelo aberto, a tela ja tem o texto certo
  // Sincronizar contatos do CRM
  em2SyncCRM();
  em2RenderAll();
  em2LerModelos();
}

// Sincronizar leads do CRM
const marcados = new Map();   // ninguem vem marcado: o corretor escolhe. Lembra a escolha mesmo enquanto a chave do mercado o esconde
export function em2SyncCRM() {
  S.em2Contacts.crm.forEach(c => marcados.set(c.id, c.checked));
  S.em2Contacts.crm = doMercado(S.DB).filter(c => c.email).map(c => ({
    id: 'crm_' + c.id, nome: c.nome || '', email: c.email,
    imovel: c.imovelAtual || '', local: c.local || '',
    link: '', src: 'crm', leadId: c.id, mercado: mercadoDe(c), origem: c.origem || '', status: c.status || '', telefone: c.telefone || '', checked: marcados.get('crm_' + c.id) ?? false
  }));
}

// Renderizar lista de uma fonte
export function em2RenderList(src) {
  const el = document.getElementById('em2-' + src + '-list');
  if(!el) return;
  if(src === 'crm') return em2RenderEscolhidos(el);
  const items = S.em2Contacts[src];
  if(!items.length) {
    const msgs = { crm: 'Nenhum lead com e-mail cadastrado.', csv: 'Nenhum arquivo carregado ainda.', manual: 'Nenhum contato adicionado ainda.' };
    el.innerHTML = `<div style="padding:12px;font-size:12px;color:var(--text3)">${msgs[src]}</div>`;
    return;
  }
  const srcLabel = { crm: 'CRM', csv: 'CSV', manual: 'Manual' };
  const srcClass = { crm: 'em2-src-crm', csv: 'em2-src-csv', manual: 'em2-src-manual' };
  el.innerHTML = items.map(escObj).map((c, i) => `
    <div class="em2-contact-item">
      <input type="checkbox" id="em2cb-${c.id}" ${c.checked ? 'checked' : ''} onchange="em2Toggle('${src}',${i})">
      <div class="em2-contact-name">${c.nome || '—'}</div>
      <div class="em2-contact-email">${c.email}</div>
      <span class="em2-contact-src ${srcClass[src]}">${srcLabel[src]}</span>
    </div>`).join('');
  em2UpdateCount();
  em2UpdatePrevSel();
}

const LINHAS = 300;                                                    // desenha ate aqui; a busca acha o resto e "marcar todos" vale para todos os filtrados
function em2RenderEscolhidos(el) {
  const sai = quemSaiu(), ids = S.em2Contacts.crm.map((c, i) => [c, i]).filter(([c]) => c.checked && !saiu(sai, c));
  el.innerHTML = ids.length ? ids.slice(0, LINHAS).map(([c]) => { const e = escObj(c); return `<div class="em2-contact-item"><div class="em2-contact-name">${e.nome || '—'}</div><div class="em2-contact-email">${e.email}</div><button class="em2-tirar" aria-label="Tirar ${e.nome || e.email}" data-id="${e.id}" onclick="em2Tirar(this.dataset.id)">✕</button></div>`; }).join('') + (ids.length > LINHAS ? `<div class="em2-vazio">e mais ${ids.length - LINHAS}</div>` : '')
    : `<div class="em2-vazio">${S.em2Contacts.crm.length ? 'Nenhum lead do CRM escolhido. Clique em "Adicionar leads".' : 'Nenhum lead com e-mail cadastrado.'}</div>`;
  em2UpdateCount(); em2UpdatePrevSel();
}
const mail = c => (c.email || '').trim().toLowerCase();
const saiu = (s, c) => s.get('e' + mail(c)) || (c.leadId !== undefined && s.get('i' + c.leadId)) || '';   // o motivo, ou vazio
// toda marca passa por aqui: durante um envio, quem for tirado nao recebe
function marcar(c, v) { c.checked = v; if (em2Enviando) em2Enviando.tirados[v ? 'delete' : 'add'](mail(c)); }
const doCrm = id => S.em2Contacts.crm.find(c => c.id === id);
export function em2Tirar(id) { const c = doCrm(id); if (c) marcar(c, false); em2RenderList('crm'); }

// ---- janela "Adicionar leads" ----
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const campo = id => document.getElementById(id);
let em2Antes = null;
export function em2AbrirLeads() {
  em2SyncCRM(); em2Antes = document.activeElement;
  for (const [id, k, todos] of [['em2-f-mercado', 'mercado', 'Todos os mercados'], ['em2-f-origem', 'origem', 'Todas as origens'], ['em2-f-status', 'status', 'Todas as situações']]) {
    const cur = campo(id).value, vals = [...new Set(S.em2Contacts.crm.map(c => c[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    campo(id).innerHTML = `<option value="">${todos}</option>` + vals.map(v => `<option value="${esc(v)}">${esc(v)}</option>`).join(''); campo(id).value = vals.includes(cur) ? cur : '';
  }
  campo('em2-leads').classList.add('open'); em2FiltrarLeads(); campo('em2-busca').focus();
}
export function em2FecharLeads() { campo('em2-leads').classList.remove('open'); em2RenderAll(); em2Antes?.focus?.(); }
function filtrados() {
  const q = semAcento(campo('em2-busca').value).split(/\s+/).filter(Boolean), m = campo('em2-f-mercado').value, o = campo('em2-f-origem').value, s = campo('em2-f-status').value, so = campo('em2-f-marcados').checked;
  return S.em2Contacts.crm.map((c, i) => [c, i]).filter(([c]) => (!m || c.mercado === m) && (!o || c.origem === o) && (!s || c.status === s) && (!so || c.checked) && (!q.length || (t => q.every(x => t.includes(x)))(semAcento([c.nome, c.email, c.telefone, c.origem, c.local, c.imovel].join(' ')))));
}
export function em2FiltrarLeads() {
  const l = filtrados(), sai = quemSaiu(), podem = l.filter(([c]) => !saiu(sai, c)), todos = campo('em2-todos');
  campo('em2-leads-lista').innerHTML = l.slice(0, LINHAS).map(([c]) => { const e = escObj(c), fora = saiu(sai, c);
    return `<label class="em2-lead${fora ? ' fora' : ''}"><input type="checkbox" ${c.checked && !fora ? 'checked' : ''} ${fora ? 'disabled' : ''} data-id="${e.id}" onchange="em2Marcar(this.dataset.id,this.checked)"><span class="em2-lead-txt"><b>${e.nome || 'Sem nome'}</b><span>${e.email}</span><small>${[e.mercado, e.origem, e.status].filter(Boolean).join(' · ')}${fora ? ' · ' + fora : ''}</small></span></label>`; }).join('')
    + (l.length > LINHAS ? `<div class="em2-vazio">Mostrando ${LINHAS} de ${l.length}. Use a busca para achar os outros.</div>` : '') || '<div class="em2-vazio">Nenhum lead com e-mail nesta busca.</div>';
  const marcadosAqui = podem.filter(([c]) => c.checked).length;
  todos.checked = podem.length > 0 && marcadosAqui === podem.length; todos.indeterminate = marcadosAqui > 0 && marcadosAqui < podem.length; todos.disabled = !podem.length;
  campo('em2-todos-txt').textContent = podem.length === 1 ? 'Marcar este' : `Marcar todos os ${podem.length} desta lista`;
  contarLeads();
}
function contarLeads() { const sai = quemSaiu(), n = S.em2Contacts.crm.filter(c => c.checked && !saiu(sai, c)).length; campo('em2-pronto').textContent = n ? `Pronto, ${n} marcado${n > 1 ? 's' : ''}` : 'Pronto'; }
export function em2Marcar(id, v) { const c = doCrm(id); if (c) marcar(c, v); em2FiltrarLeadsTopo(); }
function em2FiltrarLeadsTopo() {                                       // so o "marcar todos" e a conta: redesenhar a lista perderia a rolagem
  const sai = quemSaiu(), podem = filtrados().filter(([c]) => !saiu(sai, c)), n = podem.filter(([c]) => c.checked).length, todos = campo('em2-todos');
  todos.checked = podem.length > 0 && n === podem.length; todos.indeterminate = n > 0 && n < podem.length; contarLeads();
}
export function em2MarcarTodos(v) { const sai = quemSaiu(); filtrados().forEach(([c]) => { if (!saiu(sai, c)) marcar(c, v); }); em2FiltrarLeads(); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && campo('em2-leads')?.classList.contains('open')) em2FecharLeads(); });

// botao "Enviar e-mail" da ficha: abre a tela com so esta pessoa marcada
export function em2Para(id) {
  const c = S.DB.find(x => String(x.id) === String(id)); if (!c?.email) return;
  if (campo('nav-email').style.display === 'none') { location.href = 'mailto:' + c.email; return; }   // sem permissao de e-mail em massa: como antes
  if (em2Enviando) { showToast('Já estou enviando. Aguarde terminar.', 'error'); return; }
  goTo('email'); em2SelAll(false);
  const x = S.em2Contacts.crm.find(l => l.leadId === c.id); if (!x) { showToast('Este lead está escondido pela chave de mercado do topo.', 'error'); return; }
  const fora = saiu(quemSaiu(), x); if (fora) { showToast(`Esta pessoa está fora dos e-mails: ${fora}.`, 'error', 5000); return; }
  x.checked = true; em2RenderAll(); campo('em2-prev-sel').value = x.id; em2UpdatePreview(); campo('em2-topo').scrollIntoView({ block: 'start' });
  showToast(`Só ${c.nome || c.email} está marcado. Confira e clique em Enviar.`, 'success', 4000);
}

// ---- modelos guardados e foto ----
const MASSA = 'massa|', LISTA = 'lista|'; let modelosMassa = {}, listas = {}, foto = null, pedidoModelo = 0, abrindoModelo = false;
// carregado = o modelo como abriu (null: o texto da tela e dele); rascunho = o que estava na tela antes do primeiro modelo. Sem modelo aberto nunca ha rascunho
let carregado = null, rascunho = null;
const tela = () => ({ assunto: campo('em2-assunto').value, corpo: campo('em2-corpo').value, foto });
const mudou = () => { const x = tela(); return !!carregado && ['assunto', 'corpo', 'foto'].some(k => x[k] !== carregado[k]); };
const abrir = (nome, m) => { if (!carregado) rascunho = tela(); por(m); carregado = { nome, ...tela() }; campo('em2-modelo').value = nome; em2UpdatePreview(); };
const voltar = () => { if (rascunho) por(rascunho); rascunho = carregado = null; };
const por = m => { campo('em2-assunto').value = m.assunto; campo('em2-corpo').value = m.corpo; porFoto(m.foto || null); };
const PRONTOS = { 'pronto|Boas Festas': { assunto: 'Boas festas, {nome}!', corpo: `Olá, {nome}!

Passando para desejar boas festas para você e a sua família. Que o novo ano chegue com saúde, paz e boas conquistas.

Se comprar, vender ou investir em um imóvel estiver nos seus planos, é só responder este e-mail.

Abraço,
João Lucas
Corretor de Imóveis, CRECI/SC 49.088-F
www.joaolucasjurere.com.br` },
'pronto|Ano Novo 2027': { foto: 'img/ano-novo-2027.jpg', assunto: '{nome}, um 2027 de grandes conquistas!', corpo: `Oi, {nome}, tudo bem? Estava lembrando de ti. Como tu estás? Tudo bem contigo e com a família?

Espero que o teu Natal tenha sido maravilhoso. Quero te desejar um 2027 cheio de saúde, boas conquistas, boas energias, muito amor, paz e união.

{Meu amigo}, aproveitando e falando de imóveis: se quiseres, te mantenho atualizado sobre o mercado imobiliário em 2027. Pode ser uma boa oportunidade de compra, para alavancar ou alugar. Ou, se pensas em vender, a melhor forma de vender mais rápido, com um material à altura do teu imóvel.

É só responder este e-mail com um alô, dizendo o que gostarias de saber. Vou ser cirúrgico: te mando só o que pedires, sem encher a tua caixa de mensagens.

Se preferires, me chama no WhatsApp. Fica à vontade, podes contar comigo.

{foto}

Um grande abraço para ti e para a família, e um feliz e próspero Ano Novo!

João Lucas
Especialista em imóveis de alto padrão
WhatsApp: (48) 9 9134-6113
CRECI-SC 49088` } };
const fotoDoSite = async caminho => {
  const r = await fetch(caminho); if (!r.ok) throw new Error('foto'); const b = await r.blob();
  return new Promise((ok, erro) => { const l = new FileReader(); l.onload = () => ok('data:image/jpeg;base64,' + String(l.result).split(',')[1]); l.onerror = erro; l.readAsDataURL(b); });
};
const nomeDe = v => v.slice(v.indexOf('|') + 1);
export async function em2LerModelos() {
  try { const l = Object.entries(await lerModelos()), so = p => Object.fromEntries(l.filter(([n]) => n.startsWith(p))); modelosMassa = so(MASSA); listas = so(LISTA); juntarNomes(l.find(([n]) => n === 'nomes|raros')?.[1].corpo); } catch (e) { /* ficam os que ja tinha lido, os prontos e o texto que esta na tela */ }
  desenharProntos(); contarEnviados();
  const sel = campo('em2-modelo'), cur = sel.value;
  sel.innerHTML = '<option value="">Texto da tela</option>' + [...Object.keys(modelosMassa), ...Object.keys(PRONTOS)].map(n => `<option value="${esc(n)}">${esc(nomeDe(n))}${PRONTOS[n] ? ' (pronto)' : ''}</option>`).join(''); const quer = carregado?.nome || cur; sel.value = modelosMassa[quer] || PRONTOS[quer] ? quer : '';
  if (carregado && !sel.value) { if (mudou()) { rascunho = carregado = null; em2UpdatePreview(); } else voltar(); }   // o modelo aberto foi apagado em outro aparelho
  campo('em2-apagar').hidden = !modelosMassa[sel.value];
}
// envio pronto = linha "lista|<nome>" em email_modelos: assunto = o modelo a abrir, corpo = os ids das fichas. Abrir so prepara a tela: quem envia e o corretor, no botao de sempre
const idsDe = n => listas[n].corpo.split(/[\s,]+/).filter(Boolean);
let enviados = [];                                                      // { para, assunto, criado_em } dos e-mails em massa que sairam. Vazio se nao deu para ler: quem impede repetir e a funcao de envio
async function contarEnviados() { try { enviados = await lerEnviados(); } catch (e) { return; } desenharProntos(); }
// quem ja recebeu ESTE e-mail: mesmo assunto (o trecho sem nome) e saiu depois de o lote ser montado
function receberam(n) {
  const l = listas[n], m = PRONTOS[l.assunto] || modelosMassa[l.assunto], trecho = m ? m.assunto.split(/\{[^}]*\}/).map(t => t.replace(/^[^\p{L}\d]+/u, '').trim().toLowerCase()).sort((x, y) => y.length - x.length)[0] : '';
  return new Set(trecho ? enviados.filter(x => x.criado_em >= (l.atualizado_em || '') && String(x.assunto).toLowerCase().includes(trecho)).map(x => String(x.para).trim().toLowerCase()) : []);
}
function desenharProntos() {
  const el = campo('em2-prontos'), ns = Object.keys(listas), aberto = el.querySelector('details')?.open; el.hidden = !ns.length;
  const cartoes = ns.map(n => { const ids = new Set(idsDe(n)), sai = quemSaiu(), rec = receberam(n), gente = S.DB.filter(d => ids.has(String(d.id)) && d.email), foram = gente.filter(d => rec.has(mail(d))).length, fim = foram > 0 && gente.every(d => rec.has(mail(d)) || saiu(sai, { email: d.email, leadId: d.id }));
    return { fim, html: `<div class="em2-box em2-pronta"><div><b>${fim ? '✅' : '📨'} ${esc(nomeDe(n))}</b><div class="reat-sub">${fim ? `Enviado: ${foram} de ${ids.size} pessoas.` : `E-mail pronto para ${ids.size} pessoas.${foram ? ` Já foram ${foram}.` : ''} Nada sai antes de você clicar em Enviar.`}</div></div><div class="reat-bts">${fim ? '' : `<button class="em2-sel-btn reat-enviar" data-n="${esc(n)}" onclick="em2AbrirPronto(this.dataset.n)">Abrir e conferir</button>`}<button class="em2-sel-btn" data-n="${esc(n)}" onclick="em2TirarPronto(this.dataset.n)">Tirar este aviso</button></div></div>` }; });
  const [vez, ...resto] = [...cartoes.filter(c => !c.fim), ...cartoes.filter(c => c.fim)].map(c => c.html);   // o proximo a enviar fica a vista; os outros, um por dia, ficam dobrados
  el.innerHTML = (vez || '') + (resto.length ? `<details class="em2-box em2-resto"${aberto ? ' open' : ''}><summary>Ver os outros ${resto.length} lotes (um por dia)</summary>${resto.join('')}</details>` : '');
}
export async function em2AbrirPronto(n) {
  if (!listas[n]) return; if (em2Enviando) { showToast('Já estou enviando. Aguarde terminar.', 'error'); return; }
  const modelo = listas[n].assunto, ids = new Set(idsDe(n)); if (!PRONTOS[modelo] && !modelosMassa[modelo]) { showToast('O modelo deste envio não existe mais.', 'error'); return; }
  if (!await lerMarcas()) { showToast('Não consegui ler quem pediu para não receber. Tente de novo.', 'error', 5000); return; }
  if (em2Enviando) { showToast('Já estou enviando. Aguarde terminar.', 'error'); return; }   // clicou em Enviar durante a leitura
  if (carregado?.nome === modelo && mudou()) { if (!confirm('Você mudou este texto e não guardou como modelo. Abrir o original mesmo assim?')) return; voltar(); }
  await em2UsarModelo(modelo); if (carregado?.nome !== modelo || em2Enviando) return;   // ele preferiu ficar com o texto que estava na tela, ou a foto nao abriu
  em2SyncCRM(); em2SelAll(false); const sai = quemSaiu(), rec = receberam(n); let k = 0, ja = 0;
  for (const c of S.em2Contacts.crm) if (ids.has(String(c.leadId)) && !saiu(sai, c)) { if (rec.has(mail(c))) ja++; else { c.checked = true; k++; } }
  em2RenderAll(); campo('em2-conferir').scrollIntoView({ block: 'start' });
  showToast(k + ja === ids.size ? `${k} pessoas marcadas. ${ja ? `${ja} já receberam. ` : ''}Confira e clique em Enviar.` : `${k} de ${ids.size} pessoas marcadas: as outras ${ja ? 'já receberam, ' : ''}saíram da lista ou estão escondidas pela chave de mercado do topo.`, k ? 'success' : 'error', 5000);
}
export async function em2TirarPronto(n) {
  if (!listas[n] || !confirm(`Tirar o aviso "${nomeDe(n)}"? Nenhum lead é apagado.`)) return;
  try { await apagarModelo(n); } catch (e) { showToast('Não consegui tirar.', 'error'); return; }
  delete listas[n]; desenharProntos();
}
export async function em2UsarModelo(nome) {
  const vez = ++pedidoModelo; abrindoModelo = false;
  if (mudou() && !confirm('Você mudou este texto e não guardou como modelo. Trocar mesmo assim?')) nome = campo('em2-modelo').value = carregado.nome;
  campo('em2-apagar').hidden = !modelosMassa[nome]; if (carregado?.nome === nome) return;
  if (!nome) { voltar(); return; }                                     // "Texto da tela" traz de volta o que ele tinha escrito
  const p = PRONTOS[nome]; if (p && !p.foto) { abrir(nome, p); return; }
  const m = p || modelosMassa[nome]; if (!m) return; abrindoModelo = true;
  let f; try { f = await (p ? fotoDoSite(p.foto) : lerFoto(nome)); if (f && !FOTO_OK.test(f)) throw new Error('foto'); } catch (e) { if (vez !== pedidoModelo) return; abrindoModelo = false; voltar(); showToast('Não consegui abrir este modelo.', 'error'); campo('em2-modelo').value = ''; campo('em2-apagar').hidden = true; return; }
  if (vez !== pedidoModelo) return;                                    // escolheu outro no meio
  abrindoModelo = false;
  abrir(nome, { ...m, foto: f });
}
export async function em2GuardarModelo() {
  const assunto = campo('em2-assunto').value.trim(), corpo = campo('em2-corpo').value.trim(); if (!assunto || !corpo) { showToast('Preencha o assunto e a mensagem.', 'error'); return; }
  const n = (prompt('Nome deste modelo:', nomeDe(campo('em2-modelo').value)) || '').trim().slice(0, 50); if (!n) return;
  if (modelosMassa[MASSA + n] && !confirm(`Já existe o modelo "${n}". Trocar pelo que está na tela?`)) return;
  const vez = ++pedidoModelo, guardado = { nome: MASSA + n, ...tela() }; abrindoModelo = false;
  try { await guardarModelo(MASSA + n, assunto, corpo, foto); } catch (e) { showToast('Não consegui guardar o modelo.', 'error'); return; }
  modelosMassa[MASSA + n] = { assunto, corpo };
  if (vez === pedidoModelo) { if (!carregado) rascunho = { assunto: guardado.assunto, corpo: guardado.corpo, foto: guardado.foto }; carregado = guardado; }   // o que foi guardado, nao o que ele digitou depois
  await em2LerModelos(); if (vez === pedidoModelo) { campo('em2-modelo').value = MASSA + n; campo('em2-apagar').hidden = false; } showToast('Modelo guardado.', 'success');
}
export async function em2ApagarModelo() {
  const n = campo('em2-modelo').value; if (!modelosMassa[n] || !confirm(`Apagar o modelo "${nomeDe(n)}"?${rascunho ? ' O texto da tela volta ao que era antes de abrir o modelo.' : ''}`)) return;
  try { await apagarModelo(n); } catch (e) { showToast('Não consegui apagar.', 'error'); return; }
  delete modelosMassa[n]; campo('em2-modelo').value = ''; voltar(); await em2LerModelos(); showToast('Modelo apagado.', 'success');
}
const FOTO_OK = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;
function porFoto(f) { foto = f; campo('em2-foto-img').src = f || ''; campo('em2-foto-img').hidden = !f; campo('em2-foto-tirar').hidden = !f; campo('em2-foto-bt').textContent = f ? '🖼️ Trocar a foto' : '🖼️ Colocar uma foto'; em2UpdatePreview(); }
export function em2TirarFoto() { porFoto(null); }
export async function em2EscolherFoto(ev) {                            // reduz no aparelho: 1200 px e no maximo uns 500 KB
  const arq = ev.target.files[0]; ev.target.value = ''; if (!arq) return;
  try {
    const url = URL.createObjectURL(arq), img = new Image(); try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
    const cv = document.createElement('canvas'), k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)); cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
    let f; for (const q of [.85, .7, .55, .4]) { f = cv.toDataURL('image/jpeg', q); if (f.length <= 690000) break; }
    if (!f.startsWith('data:image/jpeg') || f.length > 690000) throw new Error('foto'); porFoto(f);
  } catch (e) { showToast('Não consegui abrir esta foto. Tente uma em JPG ou PNG.', 'error', 5000); }
}

export function em2RenderAll() {
  em2RenderList('crm');
  em2RenderList('csv');
  em2RenderList('manual');
  em2UpdateCount();
  em2UpdatePrevSel();
  em2UpdatePreview();
}

export function em2Toggle(src, idx) {
  const c = S.em2Contacts[src][idx]; marcar(c, !c.checked);
  em2UpdateCount();
  em2UpdatePrevSel();
}

export function em2UpdateCount() {
  const total = em2GetSelected().length;
  document.getElementById('em2-sel-cnt').textContent = `${total} selecionado${total !== 1 ? 's' : ''}`;
  document.getElementById('em2-cnt-badge').textContent = total ? `(${total})` : '';
}

export function em2GetSelected() {
  const vistos = new Set(), sai = quemSaiu();
  return [...S.em2Contacts.crm, ...S.em2Contacts.csv, ...S.em2Contacts.manual].filter(c => {
    if(!c.checked || saiu(sai, c)) return false;
    const k = (c.email || '').trim().toLowerCase();
    if(k && vistos.has(k)) return false;
    if(k) vistos.add(k);
    return true;
  });
}

export function em2SelAll(v) {
  ['crm','csv','manual'].forEach(src => S.em2Contacts[src].forEach(c => marcar(c, v)));
  if(!v && em2Enviando) em2Enviando.todos?.forEach(k => em2Enviando.tirados.add(k));   // no meio do envio, vale ate para quem esta escondido
  if(!v) marcados.clear();                                             // tira tambem quem a chave do mercado esconde
  em2RenderAll();
}

export function em2SelComEmail() {
  ['crm','csv','manual'].forEach(src => S.em2Contacts[src].forEach(c => c.checked = !!c.email));
  em2RenderAll();
}

export function em2Tab(tab, btn) {
  S.em2ActiveTab = tab;
  document.querySelectorAll('.em2-tab').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.querySelectorAll('.em2-tab-panel').forEach(p => p.classList.remove('active'));
  document.getElementById('em2-panel-' + tab).classList.add('active');
}

// Upload CSV/TXT
export function em2LoadFile(event) {
  const file = event.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = (e) => {
    const lines = e.target.result.split(/\r?\n/).filter(l => l.trim());
    const parsed = [];
    lines.forEach((line, i) => {
      // Tentar detectar separador: vírgula, ponto-e-vírgula, tab
      const sep = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
      const parts = line.split(sep).map(p => p.trim().replace(/^"|"$/g, ''));
      // Ignorar linha de cabeçalho
      if(i === 0 && (parts[0].toLowerCase() === 'nome' || parts[0].toLowerCase() === 'name')) return;
      // Detectar qual coluna é email
      let nome = '', email = '';
      parts.forEach(p => { if(p.includes('@')) email = p; else if(!nome) nome = p; });
      if(email) parsed.push({ id: 'csv_' + Date.now() + '_' + i, nome, email, imovel: '', local: '', link: '', src: 'csv', checked: true });
    });
    S.em2Contacts.csv = parsed.slice(0, 1000); // máximo 1000
    em2RenderList('csv');
    showToast(`${S.em2Contacts.csv.length} contatos carregados do arquivo! 📂`, 'success');
  };
  reader.readAsText(file, 'UTF-8');
}

// Adicionar manual
export function em2AddManual() {
  const nome = document.getElementById('em2-manual-nome').value.trim();
  const email = document.getElementById('em2-manual-email').value.trim();
  if(!email || !email.includes('@')) { showToast('Digite um e-mail válido', 'error'); return; }
  S.em2Contacts.manual.push({ id: 'manual_' + Date.now(), nome, email, imovel: '', local: '', link: '', src: 'manual', checked: true });
  document.getElementById('em2-manual-nome').value = '';
  document.getElementById('em2-manual-email').value = '';
  em2RenderList('manual');
  showToast('Contato adicionado! ✅', 'success');
}

export function em2UpdatePrevSel() {
  const sel = document.getElementById('em2-prev-sel');
  const all = em2GetSelected();
  const cur = sel.value;
  sel.innerHTML = '<option value="">Selecione para visualizar...</option>' +
    all.map(escObj).map(c => `<option value="${c.id}">${c.nome || c.email} — ${c.email}</option>`).join('');
  sel.value = all.some(c => c.id === cur) ? cur : all[0]?.id || '';
  em2UpdatePreview();
}

export function em2InsertVar(v) {
  const ta = document.getElementById('em2-corpo');
  const s = ta.selectionStart, e = ta.selectionEnd;
  ta.value = ta.value.slice(0,s) + v + ta.value.slice(e);
  ta.selectionStart = ta.selectionEnd = s + v.length;
  ta.focus();
  em2UpdatePreview();                                                  // tambem guarda o texto
}

export function em2UpdatePreview() {
  // Salvar template ao editar
  const corpo = document.getElementById('em2-corpo');
  if(corpo?.dataset.pronto) localStorage.setItem(EM2_TEMPLATE_KEY, rascunho && (!carregado || corpo.value === carregado.corpo) ? rascunho.corpo : corpo.value);   // modelo aberto e nao mexido: guarda o texto dele, nao o do modelo
     // antes de abrir a aba o campo esta vazio: gravar aqui apagava o texto dele

  const id = campo('em2-prev-sel').value, all = [...S.em2Contacts.crm, ...S.em2Contacts.csv, ...S.em2Contacts.manual];
  const c = all.find(x => x.id === id) || { nome: 'Maria Silva', email: 'exemplo' };     // ninguem escolhido: mostra um exemplo
  campo('em2-prev-to').textContent = c.email === 'exemplo' ? 'Exemplo (ninguém escolhido ainda)' : `Para: ${c.nome || '—'} <${c.email}>`;
  const x = comNome(c, corpo?.value || '');
  campo('em2-prev-subj').textContent = assuntoDe(campo('em2-assunto').value, x) || '(sem assunto)';
  campo('em2-prev-body').innerHTML = em2Html(em2ApplyVars(corpo ? corpo.value : '', x) + '\n\n' + EM2_SAIDA, foto).replace('src="cid:foto@crm"', () => `src="${esc(foto)}"`);
}

export async function em2EnviarEmails() {
  if(abrindoModelo) { showToast('O modelo ainda está abrindo. Tente de novo em um instante.', 'error'); return; }
  if(em2Enviando) { showToast('Já estou enviando. Aguarde terminar.', 'error'); return; }
  const falta = () => !document.getElementById('em2-assunto').value.replaceAll('{foto}', '').trim() ? 'Preencha o assunto' : !document.getElementById('em2-corpo').value.trim() ? 'Preencha a mensagem' : '';
  if(falta()) { showToast(falta(), 'error'); return; }
  em2Enviando = { parar: false, tirados: new Set() }; document.getElementById('em2-andamento').textContent = 'Conferindo quem pode receber...';
  const leu = await lerMarcas(); document.getElementById('em2-andamento').textContent = '';
  if(!leu) { em2Enviando = null; showToast('Não consegui ler quem pediu para não receber. Tente de novo.', 'error', 5000); return; }
  if(abrindoModelo || falta()) { em2Enviando = null; showToast(falta() || 'O modelo ainda está abrindo. Tente de novo em um instante.', 'error'); return; }
  const assunto = document.getElementById('em2-assunto').value.trim(), corpo = document.getElementById('em2-corpo').value.trim(), fotoAgora = foto;   // o que esta na tela na hora da confirmacao
  const selecionados = em2GetSelected().filter(c => c.email && !em2Enviando.tirados.has(mail(c)));
  if(!selecionados.length) { em2Enviando = null; showToast('Escolha ao menos uma pessoa em "Adicionar leads".', 'error'); return; }
  em2Enviando.todos = selecionados.map(mail);
  const de = s => selecionados.filter(c => c.src === s).length, partes = [[de('crm'), 'do CRM'], [de('csv'), 'do arquivo'], [de('manual'), 'digitados']].filter(([n]) => n).map(([n, x]) => `${n} ${x}`).join(', ');
  if(!confirm(`Enviar agora ${selecionados.length} e-mail(s) (${partes}) pelo seu Gmail, um por um? Cada pessoa recebe só o dela.${selecionados.length > 100 ? ' Saem até 100 por dia. Amanhã, envie o mesmo e-mail de novo: quem já recebeu não recebe outra vez.' : ''}`)) { em2Enviando = null; return; }
  const bt = document.getElementById('em2-enviar'), st = document.getElementById('em2-andamento'), rotulo = bt.textContent;
  const segurar = e => { e.preventDefault(); e.returnValue = ''; }; window.addEventListener('beforeunload', segurar); const apagarTela = telaAcesa();
  bt.disabled = true; let ok = 0, repetidos = 0, tirados = 0, fim = ''; const naoFoi = [], duvidas = [];
  try {
    const conteudo = await resumoDe(assunto + '\n' + corpo + (fotoAgora || ''));           // mesmo assunto e texto para a mesma pessoa nao sai duas vezes
    for(let i = 0; i < selecionados.length; i++) {
      if(em2Enviando.parar) { fim = 'Você parou.'; break; }
      if(em2Enviando.tirados.has(mail(selecionados[i]))) { tirados++; continue; }   // tirou no meio do envio
      const c = selecionados[i], x = comNome(c, corpo), para = c.email.trim(), texto = em2ApplyVars(corpo, x) + '\n\n' + EM2_SAIDA;
      st.innerHTML = `Enviando ${i + 1} de ${selecionados.length}. Deixe esta página aberta. <button class="em2-sel-btn" onclick="em2Parar()">Parar</button>`;
      const r = await enviarEmail({ para, assunto: assuntoDe(assunto, x), texto: semMarca(texto), html: em2Html(texto, fotoAgora), foto: fotoAgora, cliente: c.leadId, chave: `massa|${conteudo}|${para.toLowerCase()}` });
      if(r.ok) ok++; else if(r.feito) repetidos++; else (r.duvida ? duvidas : naoFoi).push(`${c.nome || para}: ${r.mensagem}`);
      if(r.feito) desmarcar(para);
      if(r.parar) { fim = 'Parei aqui: ' + r.mensagem; break; }
      if(r.ok && i < selecionados.length - 1) await pausa();
    }
  } finally {
    window.removeEventListener('beforeunload', segurar); apagarTela(); em2Enviando = null; bt.disabled = false; bt.textContent = rotulo; em2RenderAll(); contarEnviados();
  }
  st.textContent = resumoLote(ok, naoFoi, duvidas) + (repetidos ? ` ${repetidos} já tinham recebido este mesmo e-mail.` : '') + (tirados ? ` ${tirados} você tirou no meio.` : '') + (fim ? ' ' + fim : '');
  showToast(`${ok} e-mail(s) enviado(s).`, naoFoi.length || duvidas.length ? 'error' : 'success', 5000);
}
let em2Enviando = null;
const desmarcar = para => ['crm', 'csv', 'manual'].forEach(s => S.em2Contacts[s].forEach(c => { if((c.email || '').trim().toLowerCase() === para.toLowerCase()) c.checked = false; }));
const EM2_SAIDA = 'Se preferir não receber mais meus e-mails, é só responder SAIR.';
export function em2Parar() { if(em2Enviando) em2Enviando.parar = true; }
const IMG = '<img src="cid:foto@crm" alt="Foto" width="600" style="display:block;width:100%;max-width:600px;height:auto;margin:0 0 20px">';
// {foto} no texto diz onde a foto entra (so a primeira vale); sem a marca, a foto abre o e-mail. A marca nunca sai escrita
const MARCA = /\s*\{foto\}\s*/;
const assuntoDe = (t, c) => em2ApplyVars(t.replaceAll('{foto}', ' '), c).replace(/\s+/g, ' ').trim();   // foto nao cabe no assunto
export const semMarca = t => t.split(MARCA).filter(Boolean).join('\n\n');
const emHtml = t => esc(t).replace(/\bhttps?:\/\/[^\s<]+|\bwww\.[^\s<]+/g, u => `<a href="${u.startsWith('www.') ? 'https://' + u : u}">${u}</a>`).replace(/\r?\n/g, '<br>');
export const em2Html = (texto, comFoto) => {
  const m = comFoto && MARCA.exec(texto), antes = m ? texto.slice(0, m.index) : '', depois = m ? texto.slice(m.index + m[0].length) : texto;
  return '<div style="font:16px/1.6 Arial,sans-serif;color:#2b2b2b;background:#ffffff;max-width:600px">' + (antes ? emHtml(semMarca(antes)) + '<br><br>' : '') + (comFoto ? IMG : '') + emHtml(semMarca(depois)) + '</div>';
};

// Compatibilidade com código antigo
export function renderDests() { em2SyncCRM(); em2RenderList('crm'); }
export function selAll(v) { em2SelAll(v); }

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { em2AbrirPronto, em2TirarPronto, em2Parar, em2Tirar, em2AbrirLeads, em2FecharLeads, em2FiltrarLeads, em2Marcar, em2MarcarTodos, em2Para, em2UsarModelo, em2GuardarModelo, em2ApagarModelo, em2TirarFoto, em2EscolherFoto, EM2_TEMPLATE_KEY, EM2_DEFAULT_TEMPLATE, em2GetTemplate, em2ResetTemplate, em2Saudacao, em2Tratamento, em2ApplyVars, initEmail, em2SyncCRM, em2RenderList, em2RenderAll, em2Toggle, em2UpdateCount, em2GetSelected, em2SelAll, em2SelComEmail, em2Tab, em2LoadFile, em2AddManual, em2UpdatePrevSel, em2InsertVar, em2UpdatePreview, em2EnviarEmails, renderDests, selAll });
