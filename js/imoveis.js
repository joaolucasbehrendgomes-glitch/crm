// Sala: imoveis. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.
import { doMercado, mercadoDe, mercadoPadrao } from './mercado.js';
import { S } from './estado.js';

import { soMudou, avClr, buildWA, esc, escObj, showConfirm, showToast, valorBR } from './utilidades.js';
import { travarFicha, comPrazo, esquecerPergunta, guardarFicha } from './ficha.js';
import { tabelaImoveis, tabelaProprietarios } from './tabelas.js';
import { contarDocumentos, quantosDocumentos } from './documentos.js';
import { cabeNoValor, combinaTipo } from './perfil.js';
import { abrirFotos, apagarFotos, fotosTiradas, manterFotos, lendoFotos, pintarFotos, subirFotos } from './fotos.js';




// ======= MATCHING LEAD ↔ IMÓVEL =======

// Valor escrito do jeito brasileiro: "R$ 1.400.000,00", "1 500 000", "800 mil", "800k", "1,5M", "1 milhão e meio".
// Campo livre pode ter outros numeros (apto, codigo): vale o maior entre os marcados com R$ ou mil/milhao; sem marca, o maior.
export function parseVal(s) {
  // ha um preco em R$ escrito por extenso (sem MM)? entao um "10mm" solto e medida, nao milhao
  const precoCheio = /R\$\s*\d[\d.,]*(?![\d.,]|[ \u00a0]?mm)/i.test(String(s));
  const texto = String(s)
    .replace(/(?<![\d.,A-Za-z])\d{1,3}(?:[ \u00a0]\d{3})+(?!\d|\.\d)/g, m => m.replace(/\s/g,''))
    .replace(/(?<![\d.,])(\d{1,3}(?:[.,]\d+)?)[ \u00a0]?[Mm][Mm](?![A-Za-z0-9²])/g,   // "1,2 MM" ou "1.2 mm" = milhao (campo de valor)
      (m, n, i, t) => precoCheio && !/R\$\s*$/i.test(t.slice(0, i)) ? m : n + ' milhão')   // "VIDRO 10MM, R$ 900.000"
    .replace(/(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)M(?![A-Za-z0-9²])/g, '$1 milhão')   // so M maiusculo: "120 m" e metro
    .toLowerCase();
  const achados = [...texto.matchAll(/(r\$\s*)?(\d[\d.,]*)(?:\s*(?:(milh[aãoõ]+e?s?|mi(?![a-z]))(?:\s+e\s+(?:(meio)|(\d{1,3})\s*mil(?![a-z])))?|(mil(?![a-z])|k(?![a-z]))))?/g)];
  const nums = achados.map(([, rs, bruto, grande, meio, milhares, pequeno]) => {
    const sufixo = grande || pequeno;
    let t = bruto.replace(/[.,]+$/,'');
    if(/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g,'').replace(',','.');
    else if(/^\d{1,3}(,\d{3}){2,}$/.test(t)) t = t.replace(/,/g,'');
    else t = t.replace(',','.');
    const vezes = !sufixo ? 1 : (sufixo === 'mil' || sufixo === 'k') ? 1e3 : 1e6;
    return { v: parseFloat(t) * vezes + (meio ? vezes/2 : 0) + (milhares ? milhares*1e3 : 0), marcado: !!(rs || sufixo) || /^\d{1,3}(\.\d{3}){2,}/.test(bruto) };
  }).filter(n => !isNaN(n.v));
  const marcados = nums.filter(n => n.marcado);
  const uso = (marcados.length ? marcados : nums).map(n => n.v);
  return uso.length ? Math.max(...uso) : null;
}

// Valor que vai para o banco (coluna de numero). Mais rigoroso que parseVal: na duvida devolve undefined e a tela pede para reescrever.
// Aceita "850.000", "R$ 1.400.000,00", "US$ 250,000", "850 mil", "1,5 milhão", "1 milhão e 200 mil". Vazio = null.
// Menos de 100 e engano ("1,5" querendo dizer milhao); "500 m" tambem.
export function valorDigitado(s) {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  if(!t) return null;
  if(t.length > 60) return undefined;
  const m = t.match(/^(?:r\$|us\$|u\$s|usd|g\$|gs\.?|₲|\$)? ?(\d[\d., ]*?) ?(mil|k|milh(?:ão|ao|ões|oes)|mi|mm|m)?(?: (?:e )?(?:(meio)|(\d{1,3}) ?mil))? ?(?:(?:de )?(?:reais|d[óo]lares|guaran[ií]es)|usd|us\$|r\$)?$/i);
  if(!m) return undefined;
  const [, n, sufixo, meio, milhares] = m;
  let v;
  if(sufixo) {
    const mil = /^(mil|k)$/i.test(sufixo), vezes = mil ? 1e3 : 1e6;
    if(!/^\d{1,4}([.,]\d{1,2})?$/.test(n) || (mil && (meio || milhares))) return undefined;
    const base = parseFloat(n.replace(',', '.'));
    if(/^m$/i.test(sufixo) && base >= 100) return undefined;
    v = Math.round((base * vezes + (meio ? vezes / 2 : 0) + (milhares ? milhares * 1e3 : 0)) * 100) / 100;
  } else {
    if(meio || milhares) return undefined;
    if(/^\d+([.,]\d{1,2})?$/.test(n)) v = parseFloat(n.replace(',', '.'));
    else if(/^\d{1,3}([. ]\d{3})+(,\d{1,2})?$/.test(n)) v = parseFloat(n.replace(/[. ]/g, '').replace(',', '.'));
    else if(/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(n)) v = parseFloat(n.replace(/,/g, ''));
  }
  return v >= 100 ? v : undefined;
}

export const vendido = im => im.situacao === 'Vendido';
export function calcMatch(lead, imovel) {
  let score = 0;
  const reasons = [];

  // --- Tipo --- (procura casa: fazenda nem aparece)
  const tipo = combinaTipo(lead.procuraTipos, imovel.tipo);
  if(tipo === 'outro') return { score: 0, reasons };
  if(tipo) { score += tipo === 'igual' ? 20 : 10; reasons.push('🏠 ' + imovel.tipo); }

  // --- Localização --- (a regiao que procura; sem ela, o Local da ficha)
  const leadLocal = (lead.procuraRegiao || lead.local || '').toLowerCase();
  const imBairro  = (imovel.bairro || '').toLowerCase();
  if(leadLocal && imBairro && (leadLocal.includes(imBairro) || imBairro.includes(leadLocal) ||
    leadLocal.split(',').some(l => l.trim() && imBairro.includes(l.trim())))) {
    score += 35;
    reasons.push('📍 Localização');
  } else if(leadLocal && imBairro) {
    // Cidades próximas SC
    const bc = ['balneário camboriú','balneario camboriu','bc'];
    const camb = ['camboriú','camboriu'];
    const itajai = ['itajaí','itajai'];
    const grupoBC  = [...bc,...camb];
    const grpItajai = [...itajai];
    const inGroup = (str, grp) => grp.some(g => str.includes(g));
    if(inGroup(leadLocal, grupoBC) && inGroup(imBairro, grupoBC)) { score += 20; reasons.push('🗺 Região BC'); }
    else if(inGroup(leadLocal, grpItajai) && inGroup(imBairro, grpItajai)) { score += 20; reasons.push('🗺 Região Itajaí'); }
  }

  // --- Valor ---
  if((lead.procuraValorMin != null || lead.procuraValorMax != null) && parseVal(imovel.valor)) {
    const cabe = cabeNoValor(lead, parseVal(imovel.valor));
    if(cabe === 'fora') return { score: 0, reasons: [] };   // mais de 20% fora da faixa: nao oferece
    if(cabe === 'cabe') { score += 30; reasons.push('💰 Faixa de valor'); }
    else if(cabe === 'perto') { score += 10; reasons.push('💰 Valor próximo'); }
  } else if(lead.imovelAtual && imovel.valor) {
    const vLead = parseVal(lead.imovelAtual);
    const vIm   = parseVal(imovel.valor);
    if(vLead && vIm) {
      const ratio = vIm / vLead;
      if(ratio >= 0.7 && ratio <= 1.4) { score += 30; reasons.push('💰 Faixa de valor'); }
      else if(ratio >= 0.5 && ratio <= 1.8) { score += 10; reasons.push('💰 Valor próximo'); }
    }
  }

  // --- Dormitórios ---
  if((lead.procuraDormsMin != null || lead.procuraDormsMax != null) && imovel.dorms) {
    const d = parseInt(imovel.dorms), min = lead.procuraDormsMin ?? 0, max = lead.procuraDormsMax ?? 99;
    if(d >= min && d <= max) { score += 20; reasons.push('🛏 Dormitórios'); }
    else if(d >= min - 1 && d <= max + 1) { score += 10; reasons.push('🛏 Um dormitório de diferença'); }
  } else if(lead.imovelOrigem && imovel.dorms) {
    const parseNum = s => parseInt(String(s).replace(/\D/g,'')) || 0;
    const dLead = parseNum(lead.imovelOrigem);
    const dIm   = parseNum(imovel.dorms);
    if(dLead && dIm && Math.abs(dLead - dIm) <= 1) { score += 20; reasons.push('🛏 Dormitórios'); }
  }

  // --- Permuta / Parcelamento (bônus) ---
  if(imovel.permuta && imovel.permuta.toLowerCase().includes('aceita')) { score += 5; reasons.push('🔄 Aceita permuta'); }
  if(imovel.parcelamento && imovel.parcelamento.length > 3)             { score += 5; reasons.push('💳 Parcelamento'); }

  return { score: Math.min(score, 100), reasons };
}

export function renderMatches(clientId) {
  const container = document.getElementById('match-list-' + clientId);
  if(!container) return;
  if(!S.IMOVEIS.length) {
    container.innerHTML = '<div class="match-empty">Nenhum imóvel cadastrado no portfólio ainda.</div>';
    document.getElementById('match-badge-' + clientId).textContent = '0';
    return;
  }
  const lead = S.DB.find(x => x.id === clientId);
  if(!lead) return;

  const scored = S.IMOVEIS.filter(im => mercadoDe(im) === mercadoDe(lead) && !vendido(im)).map(im => {   // lead do Paraguai so ve imovel do Paraguai
    const { score, reasons } = calcMatch(lead, im);
    return { im, score, reasons };
  }).filter(x => x.score >= 20)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

  document.getElementById('match-badge-' + clientId).textContent = scored.length;

  if(!scored.length) {
    container.innerHTML = '<div class="match-empty">Nenhuma combinação encontrada. Cadastre mais imóveis ou complete o perfil do lead.</div>';
    return;
  }

  container.innerHTML = scored.map(({ im: bruto, score, reasons }) => {
    const im = escObj(bruto);
    const scoreColor = score >= 70 ? 'var(--green)' : score >= 40 ? 'var(--amber)' : 'var(--text3)';
    return `<div class="match-card" onclick="goTo('imoveis')">
      <div class="match-card-icon">🏠</div>
      <div class="match-card-body">
        <div class="match-card-name">${im.nome || '—'}</div>
        <div class="match-card-info">
          ${im.bairro ? `<span class="match-tag">${im.bairro}</span>` : ''}
          ${im.valor  ? `<span class="match-tag">R$ ${esc(valorBR(bruto.valor))}</span>` : ''}
          ${im.dorms  ? `<span class="match-tag">🛏 ${im.dorms}</span>` : ''}
          ${im.suites ? `<span class="match-tag">🛁 ${im.suites}</span>` : ''}
          ${reasons.map(r => `<span class="match-tag hit">${r}</span>`).join('')}
        </div>
      </div>
      <div class="match-card-score">
        <div class="match-score-val" style="color:${scoreColor}">${score}</div>
        <div class="match-score-lbl">match</div>
      </div>
    </div>`;
  }).join('');
}


const imParaSB = im => ({
    id: im.id,
    user_id: im.userId || S.currentUser?.id || null,
    nome: im.nome||null,
    tipo: im.tipo||null,
    unidade: im.unidade||null,
    torre: im.torre||null,
    codigo: im.codigo||null,
    bairro: im.bairro||null,
    valor: im.valor||null,
    dorms: im.dorms||null,
    banheiros: im.banheiros||null,
    suites: im.suites||null,
    vagas: im.vagas||null,
    permuta: im.permuta||null,
    parcelamento: im.parcelamento||null,
    mobiliado: im.mobiliado||null,
    origem_prop: im.origemProp||null,
    obs: im.obs||null,
    mercado: mercadoDe(im),
    area_m2: im.area ?? null,
    situacao: im.situacao||null,
    link: im.link||null,
    fotos: im.fotos?.length ? im.fotos : null,
    created_at: im.createdAt||new Date().toISOString()
  });
// antes = como estava ao abrir a ficha: grava so o que mudou. Devolve o erro, ou null; a linha como ficou vai em im.
export const sbSaveImovel = async (im, antes) => {
  if(!antes) {
    const { error } = await comPrazo(tabelaImoveis().upsert(imParaSB(im), { onConflict: 'id' }));
    if(error) { console.error('sbSaveImovel:', error.message); return error; }
    return null;
  }
  const muda = soMudou(imParaSB(antes), imParaSB(im), S.tentouImovel);
  if(!Object.keys(muda).length) return null;
  const { data, error } = await comPrazo(tabelaImoveis().update(muda).eq('id', im.id).select('*'));
  if(error?.prazo) S.tentouImovel = new Set([...(S.tentouImovel||[]), ...Object.keys(muda)]);
  if(error) { console.error('sbSaveImovel:', error.message); return error; }
  if(!data?.length) return { message: 'ele já não existe. Veja na Lixeira' };
  if(data[0].id === im.id) Object.assign(im, imDeSB(data[0]));
  return null;
};

export const sbDeleteImovel = async (id) => {
  const { data, error } = await tabelaImoveis().delete().eq('id', id).select('id');
  if(error) { console.error('sbDeleteImovel:', error.message); return error; }
  if(!data || data.length === 0) return { message: 'sem permissão para excluir este imóvel, ou ele já não existe' };
  return null;
};

// quem pode alterar: o corretor que cadastrou, ou o admin
export const podeEditarImovel = im => !!S.currentUser && !!im &&
  (im.userId === S.currentUser.id || S.currentProfile?.nivel === 'admin');

const imDeSB = r => ({
      id: r.id, nome: r.nome||'', tipo: r.tipo||'', unidade: r.unidade||'',
      torre: r.torre||'', codigo: r.codigo||'', bairro: r.bairro||'',
      valor: r.valor||'', dorms: r.dorms||'', banheiros: r.banheiros||'',
      suites: r.suites||'', vagas: r.vagas||'', permuta: r.permuta||'',
      parcelamento: r.parcelamento||'', mobiliado: r.mobiliado||'',
      origemProp: r.origem_prop||'', obs: r.obs||'',
      mercado: mercadoDe(r),
      area: r.area_m2 == null ? null : Number(r.area_m2), situacao: r.situacao||'Disponível', link: r.link||'', fotos: r.fotos||[],
      userId: r.user_id||null,
      createdAt: r.created_at||new Date().toISOString()
    });
export async function loadImoveis() {
  // juntos: a lista nao aparece antes do proprietario
  const [{ data, error }, p] = await Promise.all([tabelaImoveis().select('*').order('created_at', { ascending: false }), tabelaProprietarios().select('imovel_id,nome,telefone').range(0, 9999)]);
  if(!error && data) {
    S.IMOVEIS = data.map(imDeSB);
    S.sbOnline = true;
  } else {
    if(error) console.error('loadImoveis:', error.message);
  }
  if(p.error) console.error('proprietarios:', p.error.message); else S.PROPRIETARIOS = new Map(p.data.map(r => [r.imovel_id, { nome: r.nome||'', telefone: r.telefone||'' }]));
  const pintar = () => { if(document.getElementById('view-imoveis').classList.contains('active')) renderImoveis(); };
  pintar();
  contarDocumentos().then(pintar);   // so o numero no botao: nunca segura a lista
}

// "1.200", "113,26", "12 ha" (hectare = 10.000 m2). Vazio = null; nao entendeu = undefined
export function areaDigitada(s) {
  const m = String(s ?? '').trim().match(/^(\d[\d.,]*) ?(m2|m²|mts?|ha|hectares?)?$/i);
  if(!String(s ?? '').trim()) return null;
  if(!m) return undefined;
  const n = /^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(m[1]) ? m[1].replace(/\./g,'').replace(',','.') : /^\d+([.,]\d{1,2})?$/.test(m[1]) ? m[1].replace(',','.') : NaN;
  const v = Math.round(Number(n) * (/^h/i.test(m[2]||'') ? 1e4 : 1) * 100) / 100;
  return v > 0 && v < 1e10 ? v : undefined;
}
// so endereco de site. "www.x.com/1" ganha https; vazio = ''; o que nao for site = undefined
export function linkDigitado(s) {
  const t = String(s ?? '').trim(); if(!t) return '';
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : 'https://' + t); return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && u.href.length <= 1000 ? u.href : undefined; } catch(e) { return undefined; }
}

export function filtrarSituacao(s) { S.filtroSituacao = s; renderImoveis(); }
export function renderImoveis() {
  const todos = doMercado(S.IMOVEIS), daSituacao = s => todos.filter(im => !s || (s === 'Vendido') === vendido(im)), lista = daSituacao(S.filtroSituacao);
  document.getElementById('im-situacoes').innerHTML = [['','Todos'],['Disponível','Disponíveis'],['Vendido','Vendidos']].map(([s,t]) => `<button class="fchip${S.filtroSituacao===s?' on':''}" aria-pressed="${S.filtroSituacao===s}" onclick="filtrarSituacao('${s}')">${t} (${daSituacao(s).length})</button>`).join('');
  if(todos.length && !lista.length) {
    document.getElementById('im-list').innerHTML = '<div class="cx-vazio">Nenhum imóvel aqui.</div>';
    document.getElementById('im-count').textContent = '0 imóvel(eis)';
    return;
  }
  if(!lista.length) {
    document.getElementById('im-list').innerHTML = `<div style="padding:30px;text-align:center;color:var(--text3)">Nenhum imóvel cadastrado${S.mercado==='Todos'?'':' em '+S.mercado}. Clique em "+ Novo Imóvel".</div>`;
    document.getElementById('im-count').textContent = '0 imóvel(eis)';
    return;
  }
  document.getElementById('im-count').textContent = `${lista.length} imóvel(eis)`;
  document.getElementById('im-list').innerHTML = lista.map(bruto => {
    const im = escObj(bruto);
    const av = avClr(bruto.nome||'?'), prop = S.PROPRIETARIOS.get(bruto.id), wl = prop && buildWA(prop.telefone);
    return `<div class="im-card" style="background:var(--card-bg);border:1px solid var(--border);border-radius:12px;padding:16px;display:flex;gap:12px;align-items:flex-start">
      ${bruto.fotos?.length?`<button class="im-capa" onclick="verFotos('${im.id}')" aria-label="Ver ${bruto.fotos.length} foto(s)"><img alt="" data-foto="${esc(bruto.fotos[0])}"><span>📷 ${bruto.fotos.length}</span></button>`:`<div style="width:42px;height:42px;border-radius:10px;background:${av}20;color:${av};display:flex;align-items:center;justify-content:center;font-size:18px;flex-shrink:0">🏠</div>`}
      <div style="flex:1;min-width:0">
        <div style="font-weight:600;color:var(--text);font-size:15px;margin-bottom:4px">${im.nome||'Sem nome'}${vendido(bruto)?' <span class="im-vendido">Vendido</span>':''}</div>
        <div style="font-size:12px;color:var(--text2);display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px">
          ${im.tipo?`<span style="background:var(--bg3);padding:2px 7px;border-radius:5px">${im.tipo}</span>`:''}
          ${mercadoDe(bruto)==='Paraguai'?'<span>🌎 Paraguai</span>':''}
          ${im.bairro?`<span>📍 ${im.bairro}</span>`:''}
          ${im.unidade?`<span>Unid. ${im.unidade}</span>`:''}
          ${im.torre?`<span>Torre ${im.torre}</span>`:''}
          ${im.codigo?`<span style="color:var(--gold)">Cód. ${im.codigo}</span>`:''}
        </div>
        <div style="font-size:12px;color:var(--text2);display:flex;flex-wrap:wrap;gap:10px">
          ${im.valor?`<span style="color:var(--green);font-weight:600">${mercadoDe(bruto)==='Paraguai'?'Valor:':'R$'} ${esc(valorBR(bruto.valor))}</span>`:''}
          ${bruto.area?`<span>📐 ${valorBR(bruto.area)} m²</span>`:''}
          ${im.dorms?`<span>🛏 ${im.dorms} dorms</span>`:''}
          ${im.suites?`<span>🛁 ${im.suites} suítes</span>`:''}
          ${im.banheiros?`<span>🚿 ${im.banheiros} banh</span>`:''}
          ${im.vagas?`<span>🚗 ${im.vagas} vagas</span>`:''}
          ${im.mobiliado?`<span style="color:var(--amber)">🪑 ${im.mobiliado}</span>`:''}
        </div>
        ${im.permuta?`<div style="font-size:11px;color:var(--text3);margin-top:4px">Permuta: ${im.permuta}</div>`:''}
        ${im.parcelamento?`<div style="font-size:11px;color:var(--text3)">Parcelamento: ${im.parcelamento}</div>`:''}
        ${im.origemProp?`<div style="font-size:11px;color:var(--text3)">Origem proprietário: ${im.origemProp}</div>`:''}
        ${prop?`<div class="im-prop">👤 Proprietário: ${esc([prop.nome,prop.telefone].filter(Boolean).join(' · '))}${wl?` <a class="wa-pill" href="${wl}" target="_blank" rel="noopener">💬 WhatsApp</a>`:''}</div>`:''}
        ${/^https?:\/\//i.test(bruto.link||'')?`<a class="im-link" href="${im.link}" target="_blank" rel="noopener noreferrer">🔗 Abrir anúncio</a>`:''}
        ${im.obs?`<div style="font-size:11px;color:var(--gold);margin-top:6px;font-style:italic">"${im.obs}"</div>`:''}
      </div>
      <div style="display:flex;flex-direction:column;gap:4px">
        ${podeEditarImovel(im) ? `<button class="act-btn" onclick="openImovelModal('${im.id}')">✏️</button>
        <button class="act-btn im-docs" title="Documentos" aria-label="Documentos (${quantosDocumentos(im.id)})" onclick="verDocumentos('${im.id}')">📎${quantosDocumentos(im.id) || ''}</button>
        <button class="del-btn" onclick="deleteImovel('${im.id}')">🗑</button>` :
        `<span title="Cadastrado por outro corretor. Só ele pode alterar." style="font-size:11px;color:var(--text3);white-space:nowrap">🔒 só leitura</span>`}
      </div>
    </div>`;
  }).join('');
  pintarFotos(document.getElementById('im-list'));
}

export function openImovelModal(id) {
  S.fichaImovel++;
  S.editImovelId = id||null; S.idImovelNovo = crypto.randomUUID(); S.tentouImovel = null; S.relerImoveis = false;
  document.getElementById('imovel-modal-title').textContent = id ? 'Editar Imóvel' : 'Novo Imóvel';
  const fields = ['im-nome','im-tipo','im-unidade','im-torre','im-codigo','im-bairro','im-valor','im-dorms','im-banheiros','im-suites','im-vagas','im-permuta','im-parcelamento','im-mobiliado','im-origemprop','im-obs','im-area','im-link','im-propnome','im-proptel'];
  fields.forEach(f => { const el=document.getElementById(f); if(el) el.value=''; });
  document.getElementById('im-mercado').value = mercadoPadrao();
  document.getElementById('im-situacao').value = 'Disponível';
  abrirFotos([]);
  if(id) {
    const im = S.antesImovel = S.IMOVEIS.find(x=>x.id===id);
    if(im) {
      document.getElementById('im-nome').value = im.nome||'';
      document.getElementById('im-tipo').value = im.tipo||'';
      document.getElementById('im-unidade').value = im.unidade||'';
      document.getElementById('im-torre').value = im.torre||'';
      document.getElementById('im-codigo').value = im.codigo||'';
      document.getElementById('im-bairro').value = im.bairro||'';
      document.getElementById('im-valor').value = valorBR(im.valor);
      document.getElementById('im-dorms').value = im.dorms||'';
      document.getElementById('im-banheiros').value = im.banheiros||'';
      document.getElementById('im-suites').value = im.suites||'';
      document.getElementById('im-vagas').value = im.vagas||'';
      document.getElementById('im-permuta').value = im.permuta||'';
      document.getElementById('im-parcelamento').value = im.parcelamento||'';
      document.getElementById('im-mobiliado').value = im.mobiliado||'';
      document.getElementById('im-origemprop').value = im.origemProp||'';
      document.getElementById('im-obs').value = im.obs||'';
      document.getElementById('im-mercado').value = mercadoDe(im);
      document.getElementById('im-area').value = im.area ? valorBR(im.area) : '';
      document.getElementById('im-situacao').value = im.situacao||'Disponível';
      document.getElementById('im-link').value = im.link||'';
      document.getElementById('im-propnome').value = S.PROPRIETARIOS.get(id)?.nome||'';
      document.getElementById('im-proptel').value = S.PROPRIETARIOS.get(id)?.telefone||'';
      abrirFotos(im.fotos);
    }
  }
  document.getElementById('imovel-modal-overlay').classList.add('open');
  guardarFicha('imovel-modal-overlay');
}

export function closeImovelModal() {
  esquecerPergunta();
  document.getElementById('imovel-modal-overlay').classList.remove('open');
  S.editImovelId = null; S.fichaImovel++;
  if(S.relerImoveis) { S.relerImoveis = false; loadImoveis(); }   // desistiu depois de uma tentativa sem resposta: le como ficou no banco
}

export async function saveImovel() {
  if(S.salvandoImovel) return;
  S.salvandoImovel = true; const b = document.getElementById('im-salvar'), rotulo = b.textContent; b.disabled = true;
  try { await gravarImovel((n, total) => { b.textContent = `Enviando foto ${n} de ${total}...`; }); } finally { S.salvandoImovel = false; b.disabled = false; b.textContent = rotulo; travarFicha('imovel-modal-overlay', false); }
}
// proprietario fica em tabela separada: os outros corretores leem o imovel, mas nao o telefone dele
async function gravarProprietario(im, nome, telefone) {
  const antes = S.PROPRIETARIOS.get(im.id);
  if((antes?.nome||'') === nome && (antes?.telefone||'') === telefone && S.propIncerto !== im.id) return true;
  const { error } = await comPrazo(nome || telefone ? tabelaProprietarios().upsert({ imovel_id: im.id, user_id: im.userId, nome: nome||null, telefone: telefone||null }, { onConflict: 'imovel_id' }) : tabelaProprietarios().delete().eq('imovel_id', im.id));
  if(error) { console.error('proprietario:', error.message); S.propIncerto = im.id; return false; }
  S.propIncerto = null;
  if(nome || telefone) S.PROPRIETARIOS.set(im.id, { nome, telefone }); else S.PROPRIETARIOS.delete(im.id);
  return true;
}
// outro aparelho pode ter posto ou tirado fotos depois que esta ficha abriu: junta as duas mudancas
async function juntarFotos(im, antes, tirar) {
  if(!S.tentouImovel?.has('fotos') && soMudou({ f: antes.fotos }, { f: im.fotos }).f === undefined) return true;
  const { data, error } = await comPrazo(tabelaImoveis().select('id,fotos').eq('id', im.id));
  if(error) { console.error('fotos do imovel:', error.message); return false; }
  const l = data.find(r => r.id === im.id); if(!l) return true;   // apagado: o update avisa
  const la = l.fotos||[], eram = antes.fotos||[];
  im.fotos = [...im.fotos.filter(c => !eram.includes(c) || la.includes(c)), ...la.filter(c => !eram.includes(c) && !im.fotos.includes(c) && !tirar.includes(c))];
  return true;
}
async function gravarImovel(conta) {
  let nome = document.getElementById('im-nome').value.trim();
  if(!nome) nome = 'Imóvel sem nome';
  const valor = valorDigitado(document.getElementById('im-valor').value);
  if(valor === undefined) { showToast('Não entendi o valor. Escreva só o número, por exemplo 850.000 ou 1,5 milhão','error',5000); document.getElementById('im-valor').focus(); return; }
  const area = areaDigitada(document.getElementById('im-area').value), link = linkDigitado(document.getElementById('im-link').value);
  if(area === undefined) { showToast('Não entendi a área. Escreva só os metros, por exemplo 120 ou 1.200,50','error',5000); document.getElementById('im-area').focus(); return; }
  if(link === undefined) { showToast('O link precisa ser o endereço de um site','error',5000); document.getElementById('im-link').focus(); return; }
  if(lendoFotos()) { showToast('Espere as fotos terminarem de carregar','info',3000); return; }
  const propNome = document.getElementById('im-propnome').value.trim(), propTel = document.getElementById('im-proptel').value.trim(), eraEdicao = !!S.editImovelId;
  const now = new Date().toISOString(), ficha = S.fichaImovel;
  const imOriginal = S.editImovelId ? S.antesImovel : null;
  if(S.editImovelId && !podeEditarImovel(imOriginal)) { showToast('❌ Só quem cadastrou este imóvel pode alterá-lo','error'); return; }
  const im = {
    id: S.editImovelId||S.idImovelNovo,
    userId: imOriginal ? (imOriginal.userId || S.currentUser?.id) : S.currentUser?.id,
    nome, tipo: document.getElementById('im-tipo').value,
    unidade: document.getElementById('im-unidade').value.trim(),
    torre: document.getElementById('im-torre').value.trim(),
    codigo: document.getElementById('im-codigo').value.trim(),
    bairro: document.getElementById('im-bairro').value.trim(),
    valor,
    dorms: document.getElementById('im-dorms').value.trim(),
    banheiros: document.getElementById('im-banheiros').value.trim(),
    suites: document.getElementById('im-suites').value.trim(),
    vagas: document.getElementById('im-vagas').value.trim(),
    permuta: document.getElementById('im-permuta').value.trim(),
    parcelamento: document.getElementById('im-parcelamento').value.trim(),
    mobiliado: document.getElementById('im-mobiliado').value,
    origemProp: document.getElementById('im-origemprop').value.trim(),
    obs: document.getElementById('im-obs').value.trim(),
    mercado: document.getElementById('im-mercado').value,
    area, link, situacao: document.getElementById('im-situacao').value, fotos: [],
    createdAt: S.editImovelId ? (S.IMOVEIS.find(x=>x.id===S.editImovelId)||{}).createdAt||now : now
  };
  let novas = [];
  const tirar = fotosTiradas();
  travarFicha('imovel-modal-overlay', true);
  try { ({ caminhos: im.fotos, novas } = await subirFotos(im.id, im.userId, conta)); }
  catch(e) { showToast('❌ Uma foto não subiu, e nada foi salvo. Tente de novo.','error',5000); return; }
  if(imOriginal && !await juntarFotos(im, imOriginal, tirar)) { apagarFotos(novas); showToast('❌ Não consegui salvar. Tente de novo.','error',5000); return; }
  const imErr=await sbSaveImovel(im, imOriginal);
  if(imErr){ if(imErr.prazo) { manterFotos(im.fotos); S.relerImoveis = true; } else apagarFotos(novas); showToast('❌ Erro ao salvar imóvel: '+imErr.message,'error'); return; }
  S.IMOVEIS = S.IMOVEIS.some(x=>x.id===im.id) ? S.IMOVEIS.map(x=>x.id===im.id?im:x) : [...S.IMOVEIS, im];
  S.tentouImovel = null; S.relerImoveis = false;
  apagarFotos(tirar.filter(c => !im.fotos.includes(c)));
  const propOk = await gravarProprietario(im, propNome, propTel);
  if(!propOk) { S.editImovelId = im.id; S.antesImovel = im; renderImoveis(); showToast('Imóvel salvo, mas o proprietário não. Toque em Salvar de novo.','error',6000); abrirFotos(im.fotos); guardarFicha('imovel-modal-overlay'); return; }
  if(ficha === S.fichaImovel) closeImovelModal();
  renderImoveis();
  showToast(eraEdicao?'Imóvel atualizado!':'Imóvel salvo!','success');
}

export async function deleteImovel(id) {
  const im = S.IMOVEIS.find(x=>x.id===id);
  showConfirm(
    'Excluir imóvel?',
    `Tem certeza que deseja excluir "${im?im.nome:'este imóvel'}"? Vai para a Lixeira, onde dá para restaurar por 30 dias.`,
    '🏠',
    async () => {
      if(!podeEditarImovel(im)) { showToast('❌ Só quem cadastrou este imóvel pode excluí-lo','error'); return; }
      const delErr = await sbDeleteImovel(id);
      if(delErr) { showToast('❌ Não foi excluído: '+delErr.message,'error'); await loadImoveis(); renderImoveis(); return; }
      S.IMOVEIS = S.IMOVEIS.filter(x=>x.id!==id);
      renderImoveis();
      showToast('Imóvel deletado ✅','success');
    }
  );
}

// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.
Object.assign(window, { parseVal, valorDigitado, calcMatch, renderMatches, sbSaveImovel, sbDeleteImovel, podeEditarImovel, loadImoveis, renderImoveis, openImovelModal, closeImovelModal, saveImovel, deleteImovel, filtrarSituacao, areaDigitada, linkDigitado });
