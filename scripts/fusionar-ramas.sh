#!/usr/bin/env bash
# Verifica con todas las pruebas y fusiona a master cada rama agendada que recibe, en orden, y
# registra las fusionadas en public/mantenimiento.json (commit local; el push lo hace quien llama).
# Una rama que no pasa las pruebas o choca con master no se fusiona, no detiene a las demás y
# sigue agendada. Debe correr en master con historial completo.
# Todo va dentro de main(): bash lee el script mientras corre y `git checkout` puede cambiarlo.
main() {
  set -uo pipefail
  local FUSIONADAS=()
  for rama in "$@"; do
    echo "::group::$rama"
    if ! git fetch origin "$rama"; then
      echo "::error title=Rama no encontrada::$rama no existe en GitHub; sigue agendada."
      echo "::endgroup::"
      continue
    fi
    git checkout -B ci-verify "origin/$rama"
    if npm ci && npm run typecheck && npm run lint && npm run test && npm run build \
      && npx playwright install --with-deps chromium && npm run test:e2e; then
      git checkout -f master
      if git merge --no-ff "origin/$rama" -m "Merge $rama (mantenimiento programado)"; then
        FUSIONADAS+=("$rama")
        echo "✅ $rama fusionada."
      else
        # Otro cambio entró a master después de agendarla: hay que traer master a la rama y resolver.
        git merge --abort
        echo "::error title=Conflicto con master::$rama choca con master. Trae master a la rama, resuelve el conflicto y vuelve a subirla; sigue agendada."
      fi
    else
      git checkout -f master
      echo "::error title=Pruebas fallidas::$rama no pasó las pruebas; sigue agendada para reintentar."
    fi
    git branch -D ci-verify
    echo "::endgroup::"
  done
  if [ ${#FUSIONADAS[@]} -gt 0 ]; then
    node scripts/mantenimiento.mjs completar "${FUSIONADAS[@]}"
    git add public/mantenimiento.json
    git commit -m "Registra mantenimiento completado: ${FUSIONADAS[*]}"
  fi
}
main "$@"; exit $?
