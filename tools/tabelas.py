# Troca _sb.from('tabela') por tabelaX() (js/tabelas.js), para o grafo mostrar quem usa cada tabela. Mesmo comportamento.
import re, glob, sys
TAB = {}
for f in sorted(glob.glob('js/*.js')):
    if f.endswith(('tabelas.js', 'config.js')): continue
    t = open(f, encoding='utf-8').read()
    def sub(m):
        nome = m.group(1); fn = 'tabela' + ''.join(p.capitalize() for p in nome.split('_'))
        TAB[nome] = fn; return fn + '()'
    novo, n = re.subn(r"_sb\s*\.from\('([a-z_]+)'\)", sub, t)
    if not n: continue
    usadas = sorted({m for m in re.findall(r'\btabela[A-Z][A-Za-z]*\b', novo)})
    imp = "import { %s } from './tabelas.js';\n" % ', '.join(usadas)
    # coloca depois da ultima linha import
    linhas = novo.split('\n'); ult = max(i for i, l in enumerate(linhas) if l.startswith('import ')) if any(l.startswith('import ') for l in linhas) else -1
    linhas.insert(ult + 1, imp.rstrip('\n')); novo = '\n'.join(linhas)
    # _sb ainda usado alem do import?
    corpo = re.sub(r"^import .*$", '', novo, flags=re.M)
    if not re.search(r'\b_sb\b', corpo):
        novo = re.sub(r"import \{([^}]*)\} from './config.js';", lambda m: ("import { %s } from './config.js';" % ', '.join(x.strip() for x in m.group(1).split(',') if x.strip() != '_sb')) if [x for x in m.group(1).split(',') if x.strip() != '_sb'] else '', novo)
    open(f, 'w', encoding='utf-8').write(novo); print(f, n)
src = "// Uma funcao por tabela do banco. Todo acesso a uma tabela passa por aqui, entao \"quem usa a tabela X\" = \"quem chama tabelaX()\".\nimport { _sb } from './config.js';\n\n"
for nome, fn in sorted(TAB.items()): src += "export const %s = () => _sb.from('%s');\n" % (fn, nome)
src += "\nObject.assign(window, { %s });\n" % ', '.join(fn for _, fn in sorted(TAB.items()))
open('js/tabelas.js', 'w', encoding='utf-8').write(src); print(sorted(TAB))
