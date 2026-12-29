// Sala: senha. "Esqueci minha senha": pedir o link, chegar por ele, criar a senha nova e entrar.
import { S } from './estado.js';
import { _sb, chegada } from './config.js';
import { abrirApp } from './login.js';
import { registrarLog } from './admin.js';
import { showToast } from './utilidades.js';

// Guarda de quem e a senha a trocar: recarregar a pagina no meio nao pode abrir o CRM sem a senha nova.
const MARCA = 'crm-senha-nova';
const marca = {
  ler() { try { return sessionStorage.getItem(MARCA); } catch(e) { return null; } },
  por(id) { try { sessionStorage.setItem(MARCA, id); } catch(e) { console.warn('marca:', e); } },
  tirar() { try { sessionStorage.removeItem(MARCA); } catch(e) { console.warn('marca:', e); } },
};
const el = id => document.getElementById(id);
const comPrazo = p => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000))]);
function dizer(id, texto, ok) { const m = el(id); m.textContent = texto; m.classList.toggle('ok', !!ok); }

let donoDaSenha = null;   // id de quem chegou pelo link

export function mostrarPainelLogin(painel) {
  ['lg-entrar', 'lg-pedir', 'lg-abrindo', 'lg-nova'].forEach(id => { el(id).hidden = id !== painel; });
  el('login-screen').classList.remove('hidden');
}

export function abrirEsqueci(aviso) {
  const digitado = el('login-user').value.trim();
  if(digitado) el('es-email').value = digitado;
  mostrarPainelLogin('lg-pedir');
  dizer('es-msg', aviso || '');
  el('es-email').focus();
}

export async function pedirLinkSenha() {
  const email = el('es-email').value.trim(), btn = el('es-btn');
  if(btn.disabled) return;
  if(!/^\S+@\S+\.\S+$/.test(email)) { dizer('es-msg', '⚠️ Digite o e-mail que você usa para entrar.'); return; }
  dizer('es-msg', '');
  btn.disabled = true; btn.textContent = '⏳ Enviando...';
  try {
    const { error } = await comPrazo(_sb.auth.resetPasswordForEmail(email, { redirectTo: new URL('./', location.href).href }));
    if(error) { console.error('pedirLinkSenha:', error); dizer('es-msg', erroDoPedido(error)); }
    // A resposta boa e a mesma com ou sem conta: o texto nao pode prometer que o e-mail saiu.
    else dizer('es-msg', '✅ Se este e-mail tem conta no CRM, o link chega em alguns minutos. Procure “Reset Your Password”, de Supabase Auth, e veja também o spam. Use sempre o e-mail mais recente.', true);
  } catch(e) {
    console.error('pedirLinkSenha:', e);
    dizer('es-msg', '❌ Não consegui enviar o link. Verifique sua internet e tente novamente.');
  }
  btn.disabled = false; btn.textContent = 'Enviar link';
}
function erroDoPedido(error) {
  const seg = /after (\d+) second/.exec(error.message || '');
  if(seg) return `⚠️ O link acabou de ser pedido. Espere ${seg[1]} segundos para pedir outro.`;
  if(error.status === 429) return '⚠️ Muitos pedidos seguidos. Veja se o link já chegou ou tente daqui a uma hora.';
  if(error.code === 'email_address_not_authorized') return '❌ O link não pode ser enviado para este e-mail. Fale com o João Lucas.';
  return '❌ Não consegui enviar o link. Verifique sua internet e tente novamente.';
}

// Abre a sessao do link. So vale a sessao devolvida aqui: a que ja estava no aparelho pode ser de outra conta.
export async function abrirLinkDaSenha() {
  marca.tirar();
  if(!chegada.access_token) { abrirEsqueci('⚠️ Esse link venceu ou já foi usado. Peça outro aqui.'); return; }
  mostrarPainelLogin('lg-abrindo');
  dizer('al-msg', '⏳ Abrindo o link...', true);
  el('al-btn').hidden = true;
  // Se demorar, oferece repetir, mas a resposta atrasada ainda serve.
  const demora = setTimeout(linkSemRede, 15000);
  const { data, error } = await _sb.auth.setSession({ access_token: chegada.access_token, refresh_token: chegada.refresh_token })
    .catch(e => ({ data: null, error: e }));
  clearTimeout(demora);
  if(donoDaSenha) return;   // outra tentativa ja abriu
  if(data?.session) { marca.por(data.session.user.id); mostrarSenhaNova(data.session.user); return; }
  console.error('abrirLinkDaSenha:', error?.name, error?.status);
  if(error?.name === 'AuthRetryableFetchError') linkSemRede();
  else abrirEsqueci('⚠️ Esse link venceu ou já foi usado. Peça outro aqui.');
}
function linkSemRede() {
  dizer('al-msg', '❌ Não consegui abrir o link. Verifique sua internet e tente de novo.');
  el('al-btn').hidden = false;
}

// Pagina recarregada antes de salvar. true = a tela de senha tomou conta e o CRM nao deve abrir.
export function retomarSenhaNova(session) {
  if(session && marca.ler() === session.user.id) { mostrarSenhaNova(session.user); return true; }
  marca.tirar();
  return false;
}

function mostrarSenhaNova(user) {
  donoDaSenha = user.id;
  el('ns-email').value = user.email || '';
  el('ns-conta').textContent = user.email || '';
  mostrarPainelLogin('lg-nova');
  dizer('ns-msg', '');
  el('ns-senha').focus();
}

export function verSenhaNova() {
  const ver = el('ns-senha').type === 'password';
  ['ns-senha', 'ns-repete'].forEach(id => { el(id).type = ver ? 'text' : 'password'; });
  el('ns-ver').textContent = ver ? 'Esconder senha' : 'Mostrar senha';
}

export async function salvarSenhaNova() {
  const senha = el('ns-senha').value, btn = el('ns-btn');
  if(btn.disabled) return;
  if(senha.length < 6) { dizer('ns-msg', '⚠️ A senha precisa ter ao menos 6 caracteres.'); return; }
  if(senha !== el('ns-repete').value) { dizer('ns-msg', '⚠️ As duas senhas não são iguais.'); return; }
  dizer('ns-msg', '');
  btn.disabled = true; btn.textContent = '⏳ Salvando...';
  let session = null;
  try {
    // Outra aba pode ter trocado de conta ou saido enquanto esta tela estava aberta.
    session = (await comPrazo(_sb.auth.getSession())).data.session;
    if(!session || session.user.id !== donoDaSenha) { pedirOutro(false); return; }
    const { error } = await comPrazo(_sb.auth.updateUser({ password: senha }));
    // same_password: a senha digitada ja e a da conta (ou a resposta da tentativa anterior se perdeu). Pode entrar.
    if(error && error.code !== 'same_password') {
      console.error('salvarSenhaNova:', error);
      if(error.code === 'weak_password') dizer('ns-msg', '⚠️ Senha fraca. Use uma mais comprida, com letras e números.');
      else if([401, 403].includes(error.status) || error.name === 'AuthSessionMissingError') await pedirOutro(true);
      else dizer('ns-msg', '❌ Não consegui salvar. Verifique sua conexão e toque em salvar de novo.');
      return;
    }
  } catch(e) {
    console.error('salvarSenhaNova:', e);
    dizer('ns-msg', '❌ Não consegui salvar. Verifique sua conexão e toque em salvar de novo.');
    return;
  } finally {
    btn.disabled = false; btn.textContent = 'Salvar e entrar';
  }
  marca.tirar();
  limparSenhas();
  showToast('✅ Senha confirmada', 'success', 4000);
  await abrirApp(session);
  registrarLog('login', `${S.currentProfile?.nome || session.user.email} criou uma senha nova e entrou`).catch(e => console.warn('registrarLog:', e));
}
function limparSenhas() { ['ns-senha', 'ns-repete'].forEach(id => { el(id).value = ''; }); }
// Sai so deste aparelho. O SDK apaga a sessao daqui mesmo sem resposta; a rede nao pode prender a tela.
async function sairDaqui() {
  try { await Promise.race([_sb.auth.signOut({ scope: 'local' }), new Promise(ok => setTimeout(ok, 2000))]); }
  catch(e) { console.warn('sairDaqui:', e); }
}
// sair = a sessao guardada ainda e a do link: tirar, senao "Voltar" abriria o CRM sem a senha nova.
async function pedirOutro(sair) {
  marca.tirar(); limparSenhas();
  if(sair) await sairDaqui();
  abrirEsqueci('⚠️ O tempo deste link acabou. Peça outro aqui.');
}

// Voltar ao login. Quem veio do link e desiste sai so deste aparelho; quem ja estava no CRM volta para ele.
export async function voltarAoLogin(desistir) {
  if(desistir) { marca.tirar(); limparSenhas(); await sairDaqui(); mostrarPainelLogin('lg-entrar'); return; }
  const { data: { session } } = await _sb.auth.getSession();
  if(session) { await abrirApp(session); return; }
  mostrarPainelLogin('lg-entrar');
}

Object.assign(window, { abrirLinkDaSenha, mostrarPainelLogin, abrirEsqueci, pedirLinkSenha, verSenhaNova, salvarSenhaNova, voltarAoLogin });
