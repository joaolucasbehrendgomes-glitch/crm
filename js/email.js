// Sala: email. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { escObj, showToast } from './utilidades.js';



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
  return template
    .replace(/{saudacao}/g, saud)
    .replace(/{nome}/g, contato.nome || 'cliente')
    .replace(/{tratamento}/g, trat)
    .replace(/{imovel}/g, contato.imovel || 'imóvel exclusivo')
    .replace(/{local}/g, contato.local || 'nossa região')
    .replace(/{link}/g, contato.link || 'www.joaolucasjurere.com.br');
}

// Inicializar email ao abrir aba
export function initEmail() {
  // Carregar template salvo
  document.getElementById('em2-corpo').value = em2GetTemplate();
  // Sincronizar contatos do CRM
  em2SyncCRM();
  em2RenderAll();
}

// Sincronizar leads do CRM
export function em2SyncCRM() {
  const antes = new Map(S.em2Contacts.crm.map(c => [c.id, c.checked]));
  S.em2Contacts.crm = S.DB.filter(c => c.email).map(c => ({
    id: 'crm_' + c.id, nome: c.nome || '', email: c.email,
    imovel: c.imovelAtual || '', local: c.local || '',
    link: '', src: 'crm', checked: antes.get('crm_' + c.id) ?? true
  }));
}

// Renderizar lista de uma fonte
export function em2RenderList(src) {
  const el = document.getElementById('em2-' + src + '-list');
  if(!el) return;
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

export function em2RenderAll() {
  em2RenderList('crm');
  em2RenderList('csv');
  em2RenderList('manual');
  em2UpdateCount();
  em2UpdatePrevSel();
  em2UpdatePreview();
}

export function em2Toggle(src, idx) {
  S.em2Contacts[src][idx].checked = !S.em2Contacts[src][idx].checked;
  em2UpdateCount();
  em2UpdatePrevSel();
}

export function em2UpdateCount() {
  const total = em2GetSelected().length;
  document.getElementById('em2-sel-cnt').textContent = `${total} selecionado${total !== 1 ? 's' : ''}`;
  document.getElementById('em2-cnt-badge').textContent = total ? `(${total})` : '';
}

export function em2GetSelected() {
  const vistos = new Set();
  return [...S.em2Contacts.crm, ...S.em2Contacts.csv, ...S.em2Contacts.manual].filter(c => {
    if(!c.checked) return false;
    const k = (c.email || '').trim().toLowerCase();
    if(k && vistos.has(k)) return false;
    if(k) vistos.add(k);
    return true;
  });
}

export function em2SelAll(v) {
  ['crm','csv','manual'].forEach(src => S.em2Contacts[src].forEach(c => c.checked = v));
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
  if(cur) sel.value = cur;
  em2UpdatePreview();
}

export function em2InsertVar(v) {
  const ta = document.getElementById('em2-corpo');
  const s = ta.selectionStart, e = ta.selectionEnd;
  ta.value = ta.value.slice(0,s) + v + ta.value.slice(e);
  ta.selectionStart = ta.selectionEnd = s + v.length;
  ta.focus();
  // Salvar template editado
  localStorage.setItem(EM2_TEMPLATE_KEY, ta.value);
  em2UpdatePreview();
}

export function em2UpdatePreview() {
  // Salvar template ao editar
  const corpo = document.getElementById('em2-corpo');
  if(corpo) localStorage.setItem(EM2_TEMPLATE_KEY, corpo.value);

  const id = document.getElementById('em2-prev-sel').value;
  const assunto = document.getElementById('em2-assunto').value;
  const template = corpo ? corpo.value : '';
  if(!id) {
    document.getElementById('em2-prev-to').textContent = 'Para: —';
    document.getElementById('em2-prev-subj').textContent = 'Assunto: —';
    document.getElementById('em2-prev-body').textContent = 'Selecione um destinatário acima para visualizar...';
    return;
  }
  const all = [...S.em2Contacts.crm, ...S.em2Contacts.csv, ...S.em2Contacts.manual];
  const c = all.find(x => x.id === id);
  if(!c) return;
  document.getElementById('em2-prev-to').textContent = `Para: ${c.nome || '—'} <${c.email}>`;
  document.getElementById('em2-prev-subj').textContent = em2ApplyVars(assunto, c) || '(sem assunto)';
  document.getElementById('em2-prev-body').textContent = em2ApplyVars(template, c) || '(sem mensagem)';
}

export function em2EnviarEmails() {
  const assunto = document.getElementById('em2-assunto').value.trim();
  const corpo = document.getElementById('em2-corpo').value.trim();
  if(!assunto) { showToast('Preencha o assunto', 'error'); return; }
  if(!corpo) { showToast('Preencha a mensagem', 'error'); return; }
  const selecionados = em2GetSelected().filter(c => c.email);
  if(!selecionados.length) { showToast('Selecione ao menos um destinatário com e-mail', 'error'); return; }
  if(selecionados.length > 20) {
    if(!confirm(`Você está prestes a abrir ${selecionados.length} abas do Gmail. Isso pode demorar. Continuar?`)) return;
  }
  let n = 0;
  selecionados.forEach(c => {
    const sub = encodeURIComponent(em2ApplyVars(assunto, c));
    const body = encodeURIComponent(em2ApplyVars(corpo, c));
    setTimeout(() => window.open(`https://mail.google.com/mail/?view=cm&to=${encodeURIComponent(c.email)}&su=${sub}&body=${body}`, '_blank'), n * 900);
    n++;
  });
  showToast(`${n} e-mail(s) sendo preparados no Gmail...`, 'success', 5000);
}

// Compatibilidade com código antigo
export function renderDests() { em2SyncCRM(); em2RenderList('crm'); }
export function selAll(v) { em2SelAll(v); }

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { EM2_TEMPLATE_KEY, EM2_DEFAULT_TEMPLATE, em2GetTemplate, em2ResetTemplate, em2Saudacao, em2Tratamento, em2ApplyVars, initEmail, em2SyncCRM, em2RenderList, em2RenderAll, em2Toggle, em2UpdateCount, em2GetSelected, em2SelAll, em2SelComEmail, em2Tab, em2LoadFile, em2AddManual, em2UpdatePrevSel, em2InsertVar, em2UpdatePreview, em2EnviarEmails, renderDests, selAll });
