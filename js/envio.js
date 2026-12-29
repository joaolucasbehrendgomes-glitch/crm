// Sala: envio. Manda UM e-mail pela funcao enviar-email (Gmail do corretor, no servidor). Nada abre no navegador.
import { _sb } from './config.js';
import { tabelaEnviados, tabelaModelos } from './tabelas.js';

const PARA_TUDO = ['sem_login', 'nao_e_dono', 'sem_config', 'limite', 'senha', 'banco', 'rede'];   // insistir com a pessoa seguinte nao adianta
export const pausa = () => new Promise(r => setTimeout(r, window.__pausaEnvio ?? 3000));          // um de cada vez, com folga

// -> { ok, feito, duvida, motivo, mensagem, parar }. duvida = pode ter saido: nunca dizer "nao saiu". feito = esta pessoa ja recebeu (agora ou antes)
export async function enviarEmail({ para, assunto, texto, html, chave, foto = null, cliente = '' }) {
  let r;
  try {
    const { data, error } = await _sb.functions.invoke('enviar-email', { body: { para, assunto, texto, html, chave, ...(foto ? { foto } : {}), ...(cliente ? { cliente: String(cliente) } : {}) } });
    r = data;
    if (error) r = error.context && typeof error.context.json === 'function' ? await error.context.json().catch(() => null) : { motivo: 'incerto', mensagem: 'A conexão caiu no meio. Clique de novo: se já saiu, o CRM não repete.' };
  } catch (e) { r = null; }
  if (!r || !r.motivo) r = { motivo: 'rede', mensagem: 'O envio não respondeu. Tente de novo em instantes.' };
  return { ok: r.ok === true, feito: r.ok === true || r.motivo === 'ja_enviado', motivo: r.motivo, duvida: ['duvida', 'em_duvida', 'incerto'].includes(r.motivo), mensagem: r.mensagem || '', parar: PARA_TUDO.includes(r.motivo) || r.motivo === 'incerto' };
}

// no telefone a tela apaga sozinha e o envio para no meio: enquanto envia, ela fica acesa. -> funcao que devolve o normal
export function telaAcesa() {
  const travas = []; let fim = false;
  const pedir = async () => { try { const t = await navigator.wakeLock?.request('screen'); if (fim) await t?.release(); else if (t) travas.push(t); } catch (e) { /* aparelho sem isso ou com pouca bateria: segue igual */ } };
  const voltou = () => { if (document.visibilityState === 'visible') pedir(); };   // o aparelho solta a trava quando a pessoa sai da pagina
  document.addEventListener('visibilitychange', voltou); pedir();
  return () => { fim = true; document.removeEventListener('visibilitychange', voltou); travas.forEach(t => t.release().catch(() => {})); };
}

export async function reduzirFoto(arq) {                               // reduz no aparelho: 1200 px e no maximo uns 500 KB. -> data:image/jpeg ou erro
  const url = URL.createObjectURL(arq), img = new Image(); try { img.src = url; await img.decode(); } finally { URL.revokeObjectURL(url); }
  const cv = document.createElement('canvas'), k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight)); cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
  let f; for (const q of [.85, .7, .55, .4]) { f = cv.toDataURL('image/jpeg', q); if (f.length <= 690000) break; }
  if (!f.startsWith('data:image/jpeg') || f.length > 690000) throw new Error('foto'); return f;
}

export async function resumoDe(texto) {                                // identifica o conteudo de um envio em massa
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].slice(0, 8).map(x => x.toString(16).padStart(2, '0')).join('');
}

export async function lerModelos() {                                   // {} quando nao ha ou nao deu para ler
  const { data, error } = await tabelaModelos().select('nome,assunto,corpo,atualizado_em').order('nome');
  if (error) throw error;
  return Object.fromEntries(data.map(m => [m.nome, m]));
}
export async function lerEnviados() {                                  // e-mails em massa que sairam
  const tudo = [];
  for (let de = 0; ; de += 1000) {                                     // o Supabase devolve no maximo 1000 por vez
    const { data, error } = await tabelaEnviados().select('id,para,assunto,criado_em').eq('status', 'enviado').like('chave', 'massa|%').order('id').range(de, de + 999);
    if (error) throw error;
    tudo.push(...data); if (data.length < 1000) return tudo;
  }
}
export async function lerFoto(nome) {
  const { data, error } = await tabelaModelos().select('foto').eq('nome', nome).maybeSingle();
  if (error) throw error;
  return data?.foto || null;
}
export async function guardarModelo(nome, assunto, corpo, foto = null) {
  const { error } = await tabelaModelos().upsert({ nome, assunto, corpo, foto, atualizado_em: new Date().toISOString() }, { onConflict: 'user_id,nome' });
  if (error) throw error;
}
export async function apagarModelo(nome) { const { error } = await tabelaModelos().delete().eq('nome', nome); if (error) throw error; }

// frase final de um envio em lote. Duvida e contada a parte e vem primeiro: e a que pede atencao
export function resumoLote(enviados, naoFoi, duvidas, curto = false) {
  const p = [`${enviados} enviado(s)`]; if (duvidas.length) p.push(`${duvidas.length} em dúvida`); if (naoFoi.length) p.push(`${naoFoi.length} não saiu`);
  return p.join(', ') + '.' + (curto ? '' : (duvidas.length ? ` Em dúvida, olhe os Enviados do Gmail: ${duvidas.join(' | ')}` : '') + (naoFoi.length ? ` Não saiu: ${naoFoi.join(' | ')}` : ''));
}
