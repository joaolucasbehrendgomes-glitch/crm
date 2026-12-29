// Sala: login. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { _sb } from './config.js';
import { registrarLog } from './admin.js';
import { atualizarIndicador, initData } from './clientes.js';
import { tabelaProfiles } from './tabelas.js';



// Busca o profile do usuário autenticado
export async function loadProfile(userId) {
  try {
    const { data, error } = await tabelaProfiles().select('*').eq('id', userId).single();
    if(error) { console.error('loadProfile:', error.message); return null; }
    return data;
  } catch(e) { console.error('loadProfile:', e); return null; }
}

// Constrói o objeto de sessão local a partir de user + profile
export function buildSessFromProfile(user, profile) {
  return {
    id:               user.id,
    nome:             profile?.nome  || user.email,
    nivel:            profile?.nivel || 'corretor',
    gerente_id:       profile?.gerente_id       || null,
    permissoes:       profile?.permissoes        || { deletar:true, exportar:true, email_massa:true, imoveis:true },
    creci:            profile?.creci             || '',
    email:            user.email                 || '',
    telefone:         profile?.telefone          || '',
    telegram_chat_id: profile?.telegram_chat_id  || null,
  };
}


// ======= ETAPA 12 — AUTENTICAÇÃO E MULTI-USUÁRIO =======

// Login
export async function fazerLogin() {
  const emailVal = document.getElementById('login-user').value.trim();
  const senhaVal = document.getElementById('login-pass').value;
  const errEl    = document.getElementById('login-err');
  const btn      = document.querySelector('.login-btn');
  errEl.textContent = '';

  if(!emailVal || !senhaVal) { errEl.textContent = '⚠️ Preencha e-mail e senha.'; return; }

  // Feedback visual imediato — crítico para Safari mobile
  if(btn) { btn.disabled = true; btn.textContent = '⏳ Entrando...'; }

  // Timeout de 15s para evitar que o fetch fique pendurado em redes lentas
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 15000));

  try {
    const result = await Promise.race([
      _sb.auth.signInWithPassword({ email: emailVal, password: senhaVal }),
      timeout
    ]);
    const { data, error } = result;

    if(error) {
      errEl.textContent = '❌ E-mail ou senha incorretos.';
      if(btn) { btn.disabled = false; btn.textContent = 'Entrar'; }
      return;
    }

    // Atualizar sessão SDK (onAuthStateChange atualiza _sbSession, mas pode haver delay)
    S._sbSession  = data.session;
    S.currentUser = data.user;

    const profile = await loadProfile(data.user.id);
    S.currentProfile = profile;

    const sess = buildSessFromProfile(data.user, profile);

    // Log de entrada (não bloqueia o fluxo se falhar)
    registrarLog('login', `${sess.nome} entrou no sistema`).catch(e=>console.warn('registrarLog:', e));

    // Esconder tela de login e mostrar app
    document.getElementById('login-screen').classList.add('hidden');
    aplicarPermissoes(sess);
    atualizarUserBadge(sess);
    const indLogin = document.getElementById('sb-status');
    if(indLogin) indLogin.textContent = '⏳ Carregando...';
    await initData();
    if(typeof atualizarIndicador==='function') atualizarIndicador();

  } catch(e) {
    const msg = e.message === 'timeout'
      ? '❌ Conexão lenta. Verifique sua internet e tente novamente.'
      : '❌ Erro de conexão. Tente novamente.';
    errEl.textContent = msg;
    console.error('fazerLogin:', e);
    if(btn) { btn.disabled = false; btn.textContent = 'Entrar'; }
  }
}

// Entrar no CRM com uma sessao ja aberta (pagina recarregada ou senha nova criada)
export async function abrirApp(session) {
  S._sbSession  = session;
  S.currentUser = session.user;
  const profile = await loadProfile(session.user.id);
  S.currentProfile = profile;
  const sess = buildSessFromProfile(session.user, profile);
  document.getElementById('login-screen').classList.add('hidden');
  aplicarPermissoes(sess);
  atualizarUserBadge(sess);
  await initData();
  // Garantir que indicador atualiza
  if(typeof atualizarIndicador==='function') atualizarIndicador();
}

// Logout
export async function fazerLogout() {
  registrarLog('logout', `${S.currentProfile?.nome||S.currentUser?.email||'usuário'} saiu do sistema`).catch(e=>console.warn('registrarLog:', e));
  await _sb.auth.signOut();
  S.DB = []; S.VIS = []; S.IMOVEIS = [];
  location.reload();
}

// Atualizar badge do usuário no topbar
export function atualizarUserBadge(sess) {
  const badge = document.getElementById('user-badge');
  const nome  = document.getElementById('ub-nome');
  const nivel = document.getElementById('ub-nivel');
  if(!badge) return;
  badge.style.display = 'flex';
  nome.textContent  = sess.nome.split(' ')[0];
  const nivelLabels = { admin:'Admin 👑', gerente:'Gerente', corretor:'Corretor' };
  nivel.textContent = nivelLabels[sess.nivel] || sess.nivel;
  // Mostrar link admin se for admin
  const adminLink = document.getElementById('ub-admin-link');
  if(adminLink) adminLink.style.display = sess.nivel==='admin' ? 'flex' : 'none';
}

// Aplicar permissões na UI
export function aplicarPermissoes(sess) {
  // Admin nav
  const navAdmin  = document.getElementById('nav-admin');
  const bnavAdmin = document.getElementById('bnav-admin');
  if(navAdmin)  navAdmin.style.display  = sess.nivel==='admin' ? 'flex' : 'none';
  if(bnavAdmin) bnavAdmin.style.display = sess.nivel==='admin' ? 'flex' : 'none';

  // Permissões individuais
  const perm = sess.permissoes || {};
  // Esconder botão exportar se sem permissão
  if(perm.exportar === false) {
    document.querySelectorAll('.export-btn').forEach(b => b.style.display='none');
  }
  // Esconder e-mail em massa se sem permissão
  if(perm.email_massa === false) {
    const navEmail  = document.getElementById('nav-email');
    const bnavEmail = document.getElementById('bnav-email');
    if(navEmail)  navEmail.style.display  = 'none';
    if(bnavEmail) bnavEmail.style.display = 'none';
    document.getElementById('nav-campanhas').style.display = 'none';
  }
}

// Toggle user menu
export function toggleUserMenu() {
  const menu = document.getElementById('user-menu');
  if(menu) menu.classList.toggle('open');
}
export function closeUserMenu() {
  const menu = document.getElementById('user-menu');
  if(menu) menu.classList.remove('open');
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { loadProfile, buildSessFromProfile, fazerLogin, abrirApp, fazerLogout, atualizarUserBadge, aplicarPermissoes, toggleUserMenu, closeUserMenu });
