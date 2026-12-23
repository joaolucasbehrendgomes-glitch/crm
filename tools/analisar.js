// Analise somente leitura do script do index.html: lista as instrucoes de nivel superior e o que e declarado duas vezes.
const fs = require('fs'); const acorn = require('acorn');
const html = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const ini = html.indexOf('<script>\n// ======= SUPABASE CONFIG'); const fim = html.lastIndexOf('</script>');
const js = html.slice(ini + '<script>'.length, fim);
const base = html.slice(0, ini + '<script>'.length).split('\n').length - 1;
const ast = acorn.parse(js, { ecmaVersion: 'latest', sourceType: 'script', locations: true });
const nomes = {};
for (const n of ast.body) {
  const linha = n.loc.start.line + base;
  let tipo = n.type, nome = '';
  if (n.type === 'FunctionDeclaration') nome = n.id.name;
  else if (n.type === 'VariableDeclaration') { tipo = n.kind; nome = n.declarations.map(d => d.id.type === 'Identifier' ? d.id.name : '{' + d.id.type + '}').join(','); 
    tipo += ':' + n.declarations.map(d => d.init ? d.init.type.replace('Expression','').replace('Declaration','') : 'sem').join(','); }
  else nome = js.slice(n.start, n.start + 60).replace(/\s+/g, ' ');
  for (const x of nome.split(',')) if (['FunctionDeclaration','VariableDeclaration'].includes(n.type)) (nomes[x] = nomes[x] || []).push(linha);
  console.log(linha + '\t' + tipo + '\t' + nome);
}
console.log('\n== declarados mais de uma vez:'); for (const [k, v] of Object.entries(nomes)) if (v.length > 1) console.log(k, v.join(','));
