// FERRAMENTA DE USO UNICO (ja foi usada; a tabela SALAS usa as linhas do index.html ORIGINAL, tools/index.antes-da-divisao.html).
// Divide o <script> unico do index.html em modulos ES nativos (sem build).
// Uso: node tools/dividir.js tools/index.antes-da-divisao.html saida/   (so grava na pasta de saida)
// Regras: nada de reescrever a logica. So (1) mover cada instrucao de nivel superior para o modulo da sua sala,
// (2) trocar as variaveis `let` globais por propriedades de um objeto S (estado.js), (3) gerar import/export,
// (4) expor tudo em window, como era antes, porque o HTML usa onclick="..." e os testes chamam funcoes pelo nome.
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const eslintScope = require('eslint-scope');

const entrada = process.argv[2]; const saida = process.argv[3];
if (!entrada || !saida) { console.error('uso: node tools/dividir.js index.html saida/'); process.exit(2); }
const html = fs.readFileSync(entrada, 'utf8');
const MARCA = '<script>\n// ======= SUPABASE CONFIG';
const ini = html.indexOf(MARCA); const fim = html.lastIndexOf('</script>');
if (ini < 0 || fim < 0) { console.error('nao achei o script principal'); process.exit(2); }
const inicioJs = ini + '<script>'.length;
const js = html.slice(inicioJs, fim);
const linhaBase = html.slice(0, inicioJs).split('\n').length - 1; // linha do html = linha do js + linhaBase

// sala de cada trecho, pela linha (do index.html) em que a instrucao comeca. [ate_a_linha, modulo]
const SALAS = [
  [1303, 'config'],        // _sb e variaveis de sessao
  [1337, 'login'],         // loadProfile, buildSessFromProfile
  [1385, 'clientes'],      // fromSB, toSB
  [1406, 'agenda'],        // visToSB, visFromSB
  [1415, 'estado'],        // variaveis globais (viram S)
  [1428, 'clientes'],      // sbSaveClient/sbDeleteClient
  [1439, 'agenda'],        // sbSaveVis/sbDeleteVis
  [1560, 'clientes'],      // nota popup, irParaClientes, initData
  [1622, 'utilidades'],    // calculos (score, classificacao...)
  [1836, 'clientes'],      // render A/B/C, detalhe, filtros
  [1905, 'painel'],        // dashboard
  [1977, 'agenda'],        // visitas
  [2283, 'email'],         // e-mail antigo e e-mail em massa
  [2343, 'clientes'],      // modal de cliente, saveClient
  [2399, 'utilidades'],    // navegacao, tema, toast
  [2408, 'efeitos'],       // clique fora do modal (efeito)
  [2477, 'utilidades'],    // PWA
  [2609, 'utilidades'],    // exportar
  [2711, 'imoveis'],       // matching lead x imovel
  [2902, 'atendimento'],   // historico de interacoes e notas rapidas
  [2938, 'utilidades'],    // confirmacao
  [2972, 'efeitos'],       // atalhos de teclado
  [3168, 'imoveis'],       // imoveis
  [3290, 'login'],         // login, logout, badge, permissoes, menu
  [3557, 'admin'],         // usuarios, log, perfil, goToAdmin
  [9999, 'efeitos'],       // inicializacao
];
const salaDaLinha = l => SALAS.find(([ate]) => l <= ate)[1];

const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'module', ranges: true, locations: true });
const mgr = eslintScope.analyze(ast, { ecmaVersion: 2022, sourceType: 'module' });
const escopoMod = mgr.scopes.find(s => s.type === 'module');

// instrucoes de nivel superior -> trechos (com os comentarios que vem antes)
const trechos = []; let prev = 0;
for (const n of ast.body) {
  trechos.push({ n, ini: prev, fim: n.end, linha: n.loc.start.line + linhaBase });
  prev = n.end;
}
const resto = js.slice(prev); // comentarios finais
const efeito = n => !(n.type === 'FunctionDeclaration' || n.type === 'VariableDeclaration');
for (const t of trechos) {
  t.tipo = t.n.type === 'VariableDeclaration' ? t.n.kind : t.n.type;
  t.sala = efeito(t.n) ? 'efeitos' : salaDaLinha(t.linha);
  // let = estado
  if (t.tipo === 'let' || t.tipo === 'var') t.sala = 'estado';
}

// quem declara cada nome de nivel superior
const dono = {}; const nomesLet = new Set();
for (const t of trechos) {
  if (t.n.type === 'FunctionDeclaration') dono[t.n.id.name] = t.sala;
  if (t.n.type === 'VariableDeclaration') for (const d of t.n.declarations) {
    if (d.id.type !== 'Identifier') { console.error('declaracao com desestruturacao no topo (nao suportada) linha', t.linha); process.exit(3); }
    dono[d.id.name] = t.sala; if (t.sala === 'estado') nomesLet.add(d.id.name);
  }
}
// const dentro de "efeitos"? (efeito so vem de instrucoes que nao sao declaracao) ok.

// referencias a nomes de nivel superior
const salaPorPos = pos => { for (const t of trechos) if (pos >= t.ini && pos < t.fim) return t; return null; };
const refs = []; // {nome, ini, fim, trecho, ehDeclaracao, atalho}
const idsDeclaracao = new Set();
for (const t of trechos) if (t.n.type === 'VariableDeclaration') for (const d of t.n.declarations) idsDeclaracao.add(d.id.start);
// pai de cada no (para detectar atalho de objeto {DB})
const pai = new Map();
(function andar(no, p) {
  if (!no || typeof no.type !== 'string') return;
  pai.set(no, p);
  for (const k of Object.keys(no)) { const v = no[k]; if (Array.isArray(v)) v.forEach(x => andar(x, no)); else if (v && typeof v.type === 'string') andar(v, no); }
})(ast, null);
const porIni = new Map();
(function coletar(no) {
  if (!no || typeof no.type !== 'string') return;
  if (no.type === 'Identifier') porIni.set(no.start, no);
  for (const k of Object.keys(no)) { const v = no[k]; if (Array.isArray(v)) v.forEach(coletar); else if (v && typeof v.type === 'string') coletar(v); }
})(ast);
for (const sc of mgr.scopes) for (const r of sc.references) {
  const v = r.resolved; if (!v || v.scope !== escopoMod) continue;
  const id = r.identifier; const t = salaPorPos(id.start);
  const ehDecl = idsDeclaracao.has(id.start);
  const p = pai.get(id);
  const atalho = p && p.type === 'Property' && p.shorthand && p.value === id;
  refs.push({ nome: v.name, ini: id.start, fim: id.end, trecho: t, ehDecl, atalho });
}
const naoResolvidas = [...new Set(escopoMod.through.map(r => r.identifier.name))].sort();

// monta cada modulo
const corpo = {}; const usos = {}; // sala -> set de nomes de outras salas
const sala = s => (corpo[s] = corpo[s] || []);
const exportaveis = {}; // sala -> nomes declarados
const estadoInit = []; // [nome, texto]
for (const t of trechos) {
  let texto = js.slice(t.ini, t.fim);
  const base = t.ini;
  // substituicoes de referencias dentro do trecho
  const subs = refs.filter(r => r.trecho === t && !r.ehDecl && nomesLet.has(r.nome))
    .map(r => ({ a: r.ini - base, b: r.fim - base, novo: r.atalho ? r.nome + ': S.' + r.nome : 'S.' + r.nome }));
  subs.sort((x, y) => y.a - x.a);
  for (const s of subs) texto = texto.slice(0, s.a) + s.novo + texto.slice(s.b);
  if (t.sala === 'estado') {
    // let a, b = x;  ->  S.a = ...; (vai para estado.js)
    for (const d of t.n.declarations) {
      const ini0 = d.init ? d.init.start - base : -1;
      const refsNoInit = refs.filter(r => r.trecho === t && d.init && r.ini >= d.init.start && r.fim <= d.init.end && !r.ehDecl);
      if (refsNoInit.length) { console.error('inicializador de estado depende de outro nome de topo:', d.id.name, refsNoInit.map(r => r.nome)); process.exit(3); }
      estadoInit.push([d.id.name, d.init ? js.slice(d.init.start, d.init.end) : 'undefined', t.linha]);
    }
    continue;
  }
  // exportar declaracoes
  if (t.n.type === 'FunctionDeclaration' || t.n.type === 'VariableDeclaration') {
    const m = texto.match(/^([\s\S]*?)((?:async\s+)?function\b|const\b)/);
    if (!m) { console.error('nao achei function/const no trecho da linha', t.linha); process.exit(3); }
    texto = m[1] + 'export ' + texto.slice(m[1].length);
    const nomes = t.n.type === 'FunctionDeclaration' ? [t.n.id.name] : t.n.declarations.map(d => d.id.name);
    (exportaveis[t.sala] = exportaveis[t.sala] || []).push(...nomes);
  }
  sala(t.sala).push(texto);
  // usos
  for (const r of refs.filter(r => r.trecho === t && !r.ehDecl)) {
    const dn = dono[r.nome];
    (usos[t.sala] = usos[t.sala] || {});
    if (nomesLet.has(r.nome)) usos[t.sala].__S = true;
    else if (dn !== t.sala) { (usos[t.sala][dn] = usos[t.sala][dn] || new Set()).add(r.nome); }
  }
}

// escreve
fs.mkdirSync(path.join(saida, 'js'), { recursive: true });
const ordem = ['config', 'login', 'clientes', 'painel', 'agenda', 'email', 'imoveis', 'atendimento', 'admin', 'utilidades'];
const cab = (s) => {
  let c = '';
  if (usos[s] && usos[s].__S) c += "import { S } from './estado.js';\n";
  for (const [dn, set] of Object.entries(usos[s] || {})) {
    if (dn === '__S') continue;
    c += `import { ${[...set].sort().join(', ')} } from './${dn}.js';\n`;
  }
  return c;
};
for (const s of Object.keys(corpo)) {
  if (s === 'efeitos') continue;
  const nomes = exportaveis[s] || [];
  let txt = `// Sala: ${s}. Gerado por tools/dividir.js a partir do index.html original; a logica nao foi reescrita.\n` + cab(s) + '\n' + corpo[s].join('') + '\n';
  txt += `\n// Como antes da divisao, o HTML (onclick="...") e os testes chamam estas funcoes pelo nome global.\nObject.assign(window, { ${nomes.join(', ')} });\n`;
  fs.writeFileSync(path.join(saida, 'js', s + '.js'), txt);
}
// estado.js
{
  let txt = '// Estado compartilhado (antes eram variaveis `let` globais do script unico).\nexport const S = {};\n';
  for (const [n, init, l] of estadoInit) txt += `S.${n} = ${init}; // original: linha ${l}\n`;
  txt += `\n// Como antes: as variaveis continuam visiveis como window.NOME (o codigo antigo e os testes leem DB, VIS, currentUser...).\n`;
  txt += `for (const k of Object.keys(S)) Object.defineProperty(window, k, { get() { return S[k]; }, set(v) { S[k] = v; }, configurable: true });\n`;
  fs.writeFileSync(path.join(saida, 'js', 'estado.js'), txt);
}
// main.js (efeitos na ordem original)
{
  const tudo = new Set(); let usaS = false;
  for (const [dn, set] of Object.entries(usos.efeitos || {})) { if (dn === '__S') usaS = true; }
  let c = "import './estado.js';\n";
  for (const s of ordem) if (corpo[s]) c += `import './${s}.js';\n`;
  c += cab('efeitos') + '\n';
  c += '// Efeitos de inicializacao, na mesma ordem do script original.\n' + (corpo.efeitos || []).join('') + '\n' + resto;
  fs.writeFileSync(path.join(saida, 'js', 'main.js'), c);
}
// index.html novo
const novoHtml = html.slice(0, ini) + '<script type="module" src="js/main.js"></script>\n' + html.slice(fim + '</script>'.length);
fs.writeFileSync(path.join(saida, 'index.html'), novoHtml);
console.log('salas:', Object.keys(corpo).map(s => s + '=' + (corpo[s].length)).join(' '), '| estado:', estadoInit.map(x => x[0]).join(','));
console.log('nomes nao resolvidos (globais do navegador esperadas):', naoResolvidas.join(' '));
