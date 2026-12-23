# Refatoração do CRM (branch `refactor/modulos-es`)

Objetivo: dividir o `index.html` de ~3600 linhas em módulos ES nativos (sem build), sem mudar o comportamento.
**A `main` e o site publicado não são tocados por este branch.** Publicar na `main` depende de decisão do João Lucas.

## O que tem aqui
- `index.html` – só HTML/CSS e `<script type="module" src="js/main.js">`.
- `js/` – uma sala por arquivo: `login`, `clientes`, `painel`, `agenda`, `email`, `imoveis`, `atendimento`, `admin`, `utilidades`, mais `config` (cliente Supabase), `estado` (variáveis compartilhadas, antes `let` globais), `tabelas` (uma função por tabela do banco) e `main` (inicialização).
- `tests/` – testes de caracterização (Playwright): registram o comportamento de ANTES. Passam no `index.html` original (`tools/index.antes-da-divisao.html`) e nos módulos. **Nenhuma chamada sai para o Supabase real**: o SDK vem de `node_modules` e toda a rede é interceptada com dados falsos; escritas são só registradas.
- `tools/dividir.js` – o script que fez a divisão (mover trechos, trocar `let` global por `S.nome`, gerar import/export). `tools/tabelas.py` trocou `_sb.from('x')` por `tabelaX()`.
- `tools/grafo.sh` – gera o grafo do código com o Graphify (`graphifyy==0.9.125`, só AST local, sem chave, sem log de consultas) e mostra quem usa cada tabela.
- `.github/workflows/testes.yml` – roda ESLint e os testes no push de `refactor/**` e em PR para `main`. Actions fixadas por SHA.

## Rodar
```
npm ci --ignore-scripts && npx playwright install chromium
npx eslint js && npx playwright test
```

## Provar que os testes valem para o ANTES
`bash tools/rodar-original.sh` copia os testes para uma pasta temporária com o `index.html` original e roda a suíte lá (deve dar 24 passados, igual aos módulos).

## Comportamentos que já eram assim (mantidos de propósito, cobertos por teste)
- Salvar cliente sem nome lança erro (`nome` é `const` e é reatribuído) e nada é gravado.
- `initials("Maria da Silva")` devolve `MD` (duas primeiras palavras); coberto em `tests/40-agenda-e-utilidades.spec.js`.
- A janela `window` continua com todas as funções e variáveis de antes (o HTML usa `onclick="..."`).

## Limites conhecidos
- O teste de "ping" a cada 15 s (`fetch` direto em `/rest/v1/clientes`) não passa por `tabelaClientes()`, então o grafo não o mostra.
- Os testes não cobrem tudo (e-mail em massa, exportar Excel/PDF, PWA, admin de usuários): o que não tem teste não está protegido.

## Observação
- O site real carrega `supabase-js@2` solto do CDN; os testes usam a 2.121.0 fixa.
