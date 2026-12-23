#!/bin/bash
# Gera o grafo do codigo (so AST local, sem chave de API, sem rede, sem log de consultas) e responde "quem usa cada tabela".
# Pre-requisito: uv tool install graphifyy==0.9.125
set -eu
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"; SAIDA="${1:-$RAIZ/grafo-out}"
mkdir -p "$SAIDA/fonte"; /usr/bin/rsync -a --delete "$RAIZ/js/" "$SAIDA/fonte/js/"
G="env -i PATH=$HOME/.local/bin:/usr/bin:/bin HOME=$HOME GRAPHIFY_QUERY_LOG_DISABLE=1 $HOME/.local/bin/graphify"
$G extract "$SAIDA/fonte" --code-only --out "$SAIDA" >/dev/null
for t in $(grep -o "^export const tabela[A-Za-z]*" "$RAIZ/js/tabelas.js" | awk '{print $3}'); do
  echo "== $t"
  $G explain "$t()" --all --graph "$SAIDA/graphify-out/graph.json" 2>&1 | grep -E "calls|<--|--" | head -30
done
