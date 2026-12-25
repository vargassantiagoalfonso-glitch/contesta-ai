#!/usr/bin/env bash
# Comprueba que Codigo.gs es exactamente la versión 4 publicada más v4-a-v5.patch, y que ese cambio solo toca el formulario.
set -euo pipefail
cd "$(dirname "$0")"
V4=ffc54088cdb05a7aa8e53c76b0b34632bc2d7937f29b0c09b4185e0f87d893c9
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
patch -s -R -o "$tmp/v4.gs" Codigo.gs v4-a-v5.patch
[ "$(sha256sum < "$tmp/v4.gs" | cut -d' ' -f1)" = "$V4" ] || { echo "FALLA: al quitar el cambio no queda la versión 4"; exit 1; }
# Desde "2. Llamadas de Retell" hasta el final (Retell, Stripe, consumo e informes) solo se añade sinDatos_.
desde() { sed -n '/2\. Llamadas de Retell/,$p' "$1"; }
[ -n "$(desde Codigo.gs)" ] || { echo "FALLA: no se encuentra la parte de Retell"; exit 1; }
diff <(desde "$tmp/v4.gs") <(sed '/^function sinDatos_(/,/^}/d' <(desde Codigo.gs)) || { echo "FALLA: cambió algo fuera del formulario"; exit 1; }
echo "OK: versión 4 + formulario; Retell, Stripe y consumo sin cambios"
