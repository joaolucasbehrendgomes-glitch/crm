import './estado.js';
import './config.js';
import './mercado.js';
import './login.js';
import './clientes.js';
import './painel.js';
import './agenda.js';
import './email.js';
import './imoveis.js';
import './atendimento.js';
import './admin.js';
import './utilidades.js';
import { S } from './estado.js';
import { _sb } from './config.js';
import { atualizarIndicador, closeDetail, closeModal, initData, openModal } from './clientes.js';
import { closeConfirm, isIOS, isStandalone, showPWABanner } from './utilidades.js';
import { addNote } from './atendimento.js';
import { closeImovelModal, openImovelModal } from './imoveis.js';
import { aplicarPermissoes, atualizarUserBadge, buildSessFromProfile, closeUserMenu, loadProfile } from './login.js';

// Efeitos de inicializacao, na mesma ordem do script original.


// Listener de mudança de sessão (mantém _sbSession e currentUser sempre atualizados)
_sb.auth.onAuthStateChange((event, session) => {
  S._sbSession  = session;
  S.currentUser = session?.user || null;
  if(event === 'SIGNED_OUT') {
    S.currentProfile = null;
  }
});
document.addEventListener('click',e=>{if(!e.target.closest('.btn-theme')&&!e.target.closest('.theme-dropdown'))document.getElementById('theme-dropdown').classList.add('hidden');});

// ======= MODAL OUTSIDE CLICK =======
document.getElementById('modal-overlay').addEventListener('click',e=>{if(e.target===document.getElementById('modal-overlay'))closeModal();});

// Android/Chrome — captura evento de instalação nativo
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  S.deferredPrompt = e;
  showPWABanner();
});
if(isIOS && !isStandalone) {
  showPWABanner();
}

// Enter + Ctrl/Cmd para salvar nota rapidamente
document.addEventListener('keydown', e => {
  if((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    const active = document.activeElement;
    if(active && active.classList.contains('nota-textarea')) {
      const cid = active.dataset.clientId;
      if(cid) addNote(cid);
    }
  }
});

document.getElementById('confirm-overlay').addEventListener('click', e => {
  if(e.target === document.getElementById('confirm-overlay')) closeConfirm();
});

// ======= ATALHOS DE TECLADO =======
document.addEventListener('keydown', e => {
  const tag = document.activeElement.tagName.toLowerCase();
  const typing = ['input','textarea','select'].includes(tag);
  const modalOpen = document.getElementById('modal-overlay').classList.contains('open') ||
                    document.getElementById('imovel-modal-overlay').classList.contains('open') ||
                    document.getElementById('confirm-overlay').classList.contains('open');

  // ESC — fechar modais
  if(e.key === 'Escape') {
    if(document.getElementById('confirm-overlay').classList.contains('open')) { closeConfirm(); return; }
    if(document.getElementById('imovel-modal-overlay').classList.contains('open')) { closeImovelModal(); return; }
    if(document.getElementById('modal-overlay').classList.contains('open')) { closeModal(); return; }
    if(window.innerWidth <= 700) closeDetail();
    document.getElementById('kbd-hint').classList.remove('show');
    return;
  }

  if(typing || modalOpen) return;

  switch(e.key.toLowerCase()) {
    case 'n': e.preventDefault(); openModal(); break;
    case 'i': e.preventDefault(); openImovelModal(); break;
    case 'f': e.preventDefault();
      const s = document.getElementById('global-search');
      if(s) { s.focus(); s.select(); }
      break;
    case '?': case '/':
      e.preventDefault();
      document.getElementById('kbd-hint').classList.toggle('show');
      break;
  }
});

document.getElementById('imovel-modal-overlay').addEventListener('click', e => {
  if(e.target === document.getElementById('imovel-modal-overlay')) closeImovelModal();
});
document.addEventListener('click', e => {
  const badge = document.getElementById('user-badge');
  if(badge && !badge.contains(e.target)) closeUserMenu();
});


// ======= INIT =======

// Apply saved theme/layout
document.body.classList.remove('dark','light','layout-a','layout-b','layout-c');
document.body.classList.add(S.curPalette,'layout-'+S.curLayout);
document.getElementById('vc-a').style.display=S.curLayout==='a'?'block':'none';
document.getElementById('vc-b').style.display=S.curLayout==='b'?'flex':'none';
document.getElementById('vc-c').style.display=S.curLayout==='c'?'flex':'none';
['a','b','c'].forEach(x=>document.getElementById('td-'+x).classList.toggle('active',x===S.curLayout));
['dark','light'].forEach(x=>document.getElementById('pal-'+x).classList.toggle('active',x===S.curPalette));
export const logos={'a':'<div class="logo-pf">Realtor Pro<small>CRM — João Lucas</small></div>','b':'<div class="logo-sy">REALTOR<em>PRO</em><small>CRM</small></div>','c':'<div class="logo-dm">Realtor Pro<small>CRM — João Lucas</small></div>'};
document.getElementById('logo-area').innerHTML=logos[S.curLayout];

// ======= CHECK DE SESSÃO =======
(async function checkSession() {
  const { data: { session } } = await _sb.auth.getSession();
  if(session) {
    S._sbSession  = session;
    S.currentUser = session.user;
    const profile = await loadProfile(session.user.id);
    S.currentProfile = profile;
    const sess = buildSessFromProfile(session.user, profile);
    // Já logado — esconder tela de login e entrar
    document.getElementById('login-screen').classList.add('hidden');
    aplicarPermissoes(sess);
    atualizarUserBadge(sess);
    await initData();
    // Garantir que indicador atualiza
    if(typeof atualizarIndicador==='function') atualizarIndicador();
  } else {
    // Não logado — mostrar tela de login, focar campo
    setTimeout(()=>{ const el=document.getElementById('login-user'); if(el) el.focus(); }, 100);
  }
})();

