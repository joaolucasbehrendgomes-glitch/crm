// Sala: admin. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { S } from './estado.js';
import { _sb } from './config.js';
import { closeSidebar, showToast } from './utilidades.js';
import { atualizarUserBadge, buildSessFromProfile, closeUserMenu } from './login.js';
import { tabelaDadosFinanceiros, tabelaLogAtividades, tabelaProfiles } from './tabelas.js';

 // id do registro em dados_financeiros do usuário logado (null = ainda não existe)

export async function loadUsuarios() {
  const { data, error } = await tabelaProfiles().select('*').order('created_at', { ascending: true });
  if(error) { console.error('loadUsuarios:', error.message); return; }
  S._usuarios = data || [];
  renderUsuarios();
  renderLog();
}

export function renderUsuarios() {
  const tbody = document.getElementById('users-tbody');
  const count = document.getElementById('admin-users-count');
  if(!tbody) return;

  const ativos = S._usuarios.filter(u => u.ativo);
  if(count) count.textContent = `${ativos.length} usuário(s) ativo(s) · ${S._usuarios.length} total`;

  tbody.innerHTML = S._usuarios.map(u => {
    const nivelBadge = `<span class="nivel-badge nivel-${u.nivel}">${u.nivel}</span>`;
    const statusBadge = u.ativo
      ? '<span style="color:#4ade80;font-size:11px">● Ativo</span>'
      : '<span style="color:#6b7280;font-size:11px">● Inativo</span>';
    return `<tr>
      <td><strong>${u.nome}</strong><br><span style="font-size:11px;color:var(--text3)">${u.creci||'—'}</span></td>
      <td>${nivelBadge}</td>
      <td style="font-size:12px;color:var(--text3)">${u.telefone||'—'}</td>
      <td>${statusBadge}</td>
      <td>
        <button onclick="editarUsuario('${u.id}')" style="background:none;border:1px solid var(--border);border-radius:6px;padding:4px 10px;cursor:pointer;font-size:12px;color:var(--text2);margin-right:4px">✏️ Editar</button>
        <button onclick="toggleUsuarioAtivo('${u.id}',${!u.ativo})" style="background:none;border:1px solid var(--border);border-radius:6px;padding:4px 10px;cursor:pointer;font-size:12px;color:var(--text2)">${u.ativo?'⏸ Desativar':'▶️ Ativar'}</button>
      </td>
    </tr>`;
  }).join('');
}

export async function renderLog() {
  const el = document.getElementById('log-list');
  if(!el) return;
  const { data, error } = await tabelaLogAtividades().select('*').order('created_at', { ascending: false }).limit(30);
  if(error) { el.innerHTML = '<div style="color:var(--text3);padding:12px 0">Erro ao carregar atividades.</div>'; return; }
  if(!data?.length) { el.innerHTML = '<div style="color:var(--text3);padding:12px 0">Nenhuma atividade registrada.</div>'; return; }
  el.innerHTML = data.map(l => {
    const dt = new Date(l.created_at).toLocaleString('pt-BR');
    return `<div style="padding:8px 0;border-bottom:1px solid var(--border);display:flex;gap:12px;align-items:baseline">
      <span style="font-size:11px;color:var(--text3);min-width:130px">${dt}</span>
      <span style="color:var(--text2)">${l.detalhe||l.acao}</span>
    </div>`;
  }).join('');
}

export async function registrarLog(acao, detalhe) {
  if(!S.currentUser) return;
  const { error } = await tabelaLogAtividades().insert({
    id: crypto.randomUUID(),
    user_id: S.currentUser.id,
    acao,
    detalhe: detalhe || null,
    created_at: new Date().toISOString()
  });
  if(error) console.warn('registrarLog:', error.message);
}

// Criação de usuário: deve ser feita pelo painel Supabase → Authentication → Users → Add user.
// O trigger on_auth_user_created cria o profile automaticamente.
export function openModalNovoUsuario() {
  showToast('Para criar um usuário: acesse Supabase → Authentication → Users → Add user.', 'error');
}

export function editarUsuario(id) {
  const u = S._usuarios.find(x => x.id === id);
  if(!u) return;
  document.getElementById('modal-usuario-title').textContent = '✏️ Editar Usuário';
  document.getElementById('mu-id').value    = u.id;
  document.getElementById('mu-nome').value  = u.nome||'';
  document.getElementById('mu-nivel').value = u.nivel||'corretor';
  document.getElementById('mu-tel').value   = u.telefone||'';
  document.getElementById('mu-creci').value = u.creci||'';
  const perm = u.permissoes || {};
  document.getElementById('perm-deletar').checked = perm.deletar !== false;
  document.getElementById('perm-exportar').checked = perm.exportar !== false;
  document.getElementById('perm-email').checked    = perm.email_massa !== false;
  document.getElementById('perm-imoveis').checked  = perm.imoveis !== false;
  document.getElementById('modal-usuario').style.display = 'flex';
}

export function closeModalUsuario() {
  document.getElementById('modal-usuario').style.display = 'none';
}

export function updateCpfCnpjLabel() {
  const tipo = document.getElementById('mu-tipopessoa').value;
  document.getElementById('mu-cpfcnpj-lbl').textContent = tipo === 'Jurídica' ? 'CNPJ' : 'CPF';
}

export async function salvarUsuario() {
  const id   = document.getElementById('mu-id').value;
  const nome = document.getElementById('mu-nome').value.trim();
  if(!id)   { showToast('Nenhum usuário selecionado para edição.','error'); return; }
  if(!nome) { showToast('Nome é obrigatório','error'); return; }

  const permissoes = {
    deletar:    document.getElementById('perm-deletar').checked,
    exportar:   document.getElementById('perm-exportar').checked,
    email_massa:document.getElementById('perm-email').checked,
    imoveis:    document.getElementById('perm-imoveis').checked,
  };

  const payload = {
    nome,
    nivel:    document.getElementById('mu-nivel').value,
    telefone: document.getElementById('mu-tel').value.trim()||null,
    creci:    document.getElementById('mu-creci').value.trim()||null,
    permissoes,
  };

  const { data, error } = await tabelaProfiles().update(payload).eq('id', id).select().single();
  if(error || !data) {
    showToast('❌ Alteração não salva: '+(error?.message||'sem resposta'),'error');
    await loadUsuarios();
    return;
  }
  S._usuarios = S._usuarios.map(u => u.id === data.id ? data : u);
  closeModalUsuario();
  registrarLog('usuario', `Editou perfil de ${nome}`).catch(e=>console.warn('registrarLog:', e));
  await loadUsuarios();
  showToast('✅ Usuário atualizado!', 'success');
}

export async function toggleUsuarioAtivo(id, ativo) {
  const { error } = await tabelaProfiles().update({ ativo }).eq('id', id);
  if(error) { showToast('❌ Erro ao alterar status: '+error.message,'error'); return; }
  await registrarLog('usuario', `${ativo ? 'Ativou' : 'Desativou'} usuário ID ${id}`);
  await loadUsuarios();
  showToast(ativo ? '✅ Usuário ativado.' : '⏸ Usuário desativado.', 'success');
}

// Modal Minha Conta (perfil)
export async function openModalPerfil() {
  closeUserMenu();
  if(!S.currentUser || !S.currentProfile) return;

  // Carregar dados financeiros (maybeSingle: null se não existir, sem erro)
  const { data: fin } = await tabelaDadosFinanceiros().select('*').eq('user_id', S.currentUser.id).maybeSingle();
  S._finDataId = fin?.id || null;

  const el = document.getElementById('perfil-content');
  el.innerHTML = `
    <div style="display:flex;align-items:center;gap:14px;margin-bottom:20px">
      <div class="perfil-avatar">${S.currentProfile.nome.charAt(0).toUpperCase()}</div>
      <div>
        <div style="font-weight:700;font-size:16px">${S.currentProfile.nome}</div>
        <div style="font-size:12px;color:var(--text3)">${S.currentProfile.nivel} · ${S.currentProfile.creci||'—'}</div>
      </div>
    </div>
    <div class="login-field"><label>Nome</label><input type="text" id="perf-nome" value="${S.currentProfile.nome}"></div>
    <div class="login-field"><label>E-mail (somente leitura)</label><input type="email" id="perf-email" value="${S.currentUser.email||''}" readonly style="opacity:.6;cursor:default"></div>
    <div class="login-field"><label>Telefone</label><input type="text" id="perf-tel" value="${S.currentProfile.telefone||''}"></div>
    <div class="login-field"><label>Nova senha (deixe em branco para manter)</label><input type="password" id="perf-senha" placeholder="Mínimo 6 caracteres"></div>
    <div style="margin-top:16px;padding:14px;background:var(--bg3);border-radius:10px;border:1px solid var(--border)">
      <div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:8px">📱 Vincular Telegram</div>
      <div class="login-field" style="margin-bottom:8px"><label>Telegram Chat ID</label><input type="text" id="perf-telegram" value="${S.currentProfile.telegram_chat_id||''}" placeholder="Ex: 123456789"></div>
      <div style="font-size:11px;color:var(--text3);line-height:1.5">
        Para descobrir seu ID: abra o Telegram e mande <strong>/meuid</strong> para o bot do CRM. Cole o número aqui.
      </div>
    </div>
    <div style="margin-top:16px;padding:14px;background:var(--bg3);border-radius:10px;border:1px solid var(--border)">
      <div style="font-size:12px;font-weight:700;color:var(--gold);margin-bottom:12px">💳 Dados Financeiros</div>
      <div class="form-row-2" style="margin-bottom:10px">
        <div class="login-field" style="margin:0"><label>Tipo de Pessoa</label>
          <select id="perf-tipopessoa" style="width:100%;padding:10px 14px;background:var(--input-bg);border:1px solid var(--border);border-radius:8px;color:var(--text);font-size:14px;font-family:inherit;outline:none">
            <option value="Física" ${(fin?.tipo_pessoa||'Física')==='Física'?'selected':''}>Física</option>
            <option value="Jurídica" ${fin?.tipo_pessoa==='Jurídica'?'selected':''}>Jurídica</option>
          </select>
        </div>
        <div class="login-field" style="margin:0"><label>CPF / CNPJ</label><input type="text" id="perf-cpfcnpj" value="${fin?.cpf_cnpj||''}" placeholder="000.000.000-00"></div>
      </div>
      <div class="login-field" style="margin-bottom:10px"><label>PIX</label><input type="text" id="perf-pix" value="${fin?.pix||''}" placeholder="CPF, e-mail ou telefone"></div>
      <div class="form-row-2" style="margin-bottom:10px">
        <div class="login-field" style="margin:0"><label>Banco</label><input type="text" id="perf-banco" value="${fin?.banco||''}" placeholder="Ex: Nubank"></div>
        <div class="login-field" style="margin:0"><label>Agência</label><input type="text" id="perf-agencia" value="${fin?.agencia||''}" placeholder="0000"></div>
      </div>
      <div class="login-field"><label>Conta Corrente</label><input type="text" id="perf-conta" value="${fin?.conta||''}" placeholder="00000-0"></div>
    </div>
  `;
  document.getElementById('modal-perfil').style.display = 'flex';
}

export function closeModalPerfil() {
  document.getElementById('modal-perfil').style.display = 'none';
}

export async function salvarPerfil() {
  if(!S.currentUser || !S.currentProfile) return;
  const nome  = document.getElementById('perf-nome').value.trim();
  const tel   = document.getElementById('perf-tel').value.trim();
  const senha = document.getElementById('perf-senha').value;
  const telegram = document.getElementById('perf-telegram')?.value.trim()||null;

  if(!nome) { showToast('Nome obrigatório','error'); return; }
  if(senha && senha.length < 6) { showToast('Senha deve ter ao menos 6 caracteres','error'); return; }

  // Atualizar profile no banco
  const { data: updatedProfile, error: profErr } = await tabelaProfiles()
    .update({ nome, telefone: tel||null, telegram_chat_id: telegram })
    .eq('id', S.currentUser.id)
    .select()
    .single();
  if(profErr) { showToast('❌ Erro ao salvar: '+profErr.message,'error'); return; }

  // Alterar senha via Supabase Auth se preenchida
  if(senha) {
    const { error: passErr } = await _sb.auth.updateUser({ password: senha });
    if(passErr) { showToast('❌ Erro ao alterar senha: '+passErr.message,'error'); return; }
  }

  // Salvar dados financeiros (insert se não existe, update se existe)
  const finPayload = {
    user_id:     S.currentUser.id,
    tipo_pessoa: document.getElementById('perf-tipopessoa')?.value || null,
    cpf_cnpj:    document.getElementById('perf-cpfcnpj')?.value.trim()  || null,
    pix:         document.getElementById('perf-pix')?.value.trim()      || null,
    banco:       document.getElementById('perf-banco')?.value.trim()    || null,
    agencia:     document.getElementById('perf-agencia')?.value.trim()  || null,
    conta:       document.getElementById('perf-conta')?.value.trim()    || null,
    updated_at:  new Date().toISOString(),
  };
  if(S._finDataId) {
    const { error: finErr } = await tabelaDadosFinanceiros().update(finPayload).eq('id', S._finDataId);
    if(finErr) { showToast('❌ Erro ao salvar dados financeiros: '+finErr.message,'error'); return; }
  } else {
    const { data: newFin, error: finErr } = await tabelaDadosFinanceiros()
      .insert({ id: crypto.randomUUID(), ...finPayload })
      .select('id').single();
    if(finErr) { showToast('❌ Erro ao salvar dados financeiros: '+finErr.message,'error'); return; }
    S._finDataId = newFin.id;
  }

  // Atualizar estado global
  S.currentProfile = updatedProfile;
  const sess = buildSessFromProfile(S.currentUser, S.currentProfile);
  atualizarUserBadge(sess);
  closeModalPerfil();
  showToast('✅ Perfil atualizado!', 'success');
}

// goTo para seção admin
export const _goToOriginal = window._goToAdminHook;
export function goToAdmin() {
  // Esconder todas as .view
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  // Mostrar sec-admin
  const sa = document.getElementById('sec-admin');
  if(sa) { sa.style.display = 'block'; sa.style.overflowY = 'auto'; }
  // Nav ativa
  document.querySelectorAll('.nav-item,.bnav-item').forEach(b => b.classList.remove('active'));
  document.getElementById('nav-admin')?.classList.add('active');
  document.getElementById('bnav-admin')?.classList.add('active');
  loadUsuarios();
  closeSidebar();
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { loadUsuarios, renderUsuarios, renderLog, registrarLog, openModalNovoUsuario, editarUsuario, closeModalUsuario, updateCpfCnpjLabel, salvarUsuario, toggleUsuarioAtivo, openModalPerfil, closeModalPerfil, salvarPerfil, _goToOriginal, goToAdmin });
