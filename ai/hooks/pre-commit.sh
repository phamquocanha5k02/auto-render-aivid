#!/usr/bin/env bash
set -euo pipefail

root="$(git rev-parse --show-toplevel)"
cd "$root"

backend_changed=0
frontend_changed=0
while IFS= read -r path; do
  case "$path" in
    backend/*) backend_changed=1 ;;
    frontend/*) frontend_changed=1 ;;
  esac
done < <(git diff --cached --name-only --diff-filter=ACMR)

if (( backend_changed )); then
  ruff check backend
  pytest backend
fi

if (( frontend_changed )); then
  (cd frontend && npm run lint && npx tsc --noEmit)
fi
