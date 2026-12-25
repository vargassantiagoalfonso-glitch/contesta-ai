#!/usr/bin/env bash
# Comprueba que Codigo.gs es exactamente la versión 5 publicada más v5-a-v6.patch, y que Stripe, consumo e informes no cambian.
set -euo pipefail
cd "$(dirname "$0")"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
patch -s -R -o "$tmp/v5.gs" Codigo.gs v5-a-v6.patch
cmp -s "$tmp/v5.gs" ../publicacion-v5/Codigo.gs || { echo "FALLA: al quitar el cambio no queda la versión 5"; exit 1; }
desde() { sed -n '/3\. Stripe/,$p' "$1"; }
[ -n "$(desde Codigo.gs)" ] || { echo "FALLA: no se encuentra la parte de Stripe"; exit 1; }
diff <(desde "$tmp/v5.gs") <(desde Codigo.gs) || { echo "FALLA: cambió algo fuera de las llamadas"; exit 1; }
echo "OK: versión 5 + llamadas confirmadas; Stripe, consumo e informes sin cambios"
