#!/usr/bin/env bash
# Design-system drift audit for Loreweaver — "The Tactile Ledger".
# The token palette lives in src/index.css; every other file consumes it.
# Run from anywhere: the repo root is resolved from this script's location.
set -uo pipefail
cd "$(dirname "$0")" || exit 1

drift=0
report() {
  if [ -n "$2" ]; then
    printf '%s\n' "$2"
    drift=1
  else
    echo "  clean"
  fi
}

echo "=== Non-zero radii in TSX (0 and functional 50% circles are allowed) ==="
report "tsx-radius" "$(grep -rnoE 'borderRadius:[^0-9]*[1-9][0-9]*(px|%)' src --include='*.tsx' | grep -v '50%' || true)"

echo ""
echo "=== Non-zero radii in CSS (should be tokenised as var(--radius)) ==="
report "css-radius" "$(grep -rnoE 'border-radius:[^0-9]*[1-9][0-9]*(px|%)' src --include='*.css' | grep -v '50%' || true)"

echo ""
echo "=== Functional circles (allowed: status dots, timeline markers, map handles) ==="
grep -rn 'borderRadius: "50%"' src --include='*.tsx' || echo "  none"

echo ""
echo "=== Raw colour literals in components (palette is defined in index.css) ==="
report "raw-colour-tsx" "$(grep -rnoE '#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)' src --include='*.tsx' | grep -v '\.test\.' || true)"

echo ""
echo "=== Raw colour literals in component CSS ==="
report "raw-colour-css" "$(grep -rnoE '#[0-9a-fA-F]{3,8}|rgba?\([^)]*\)' src/App.css src/components/markdown/markdown.css || true)"

echo ""
echo "=== box-shadow usage (floating overlays only) ==="
grep -rn 'box-shadow\|boxShadow' src --include='*.css' --include='*.tsx' || echo "  none"

echo ""
echo "=== Reference tokens defined in src/index.css ==="
grep -nE '^  --(on-accent|overlay|accent-subtle|accent-soft|surface-hover|bg-hover|selection-bg|code-|highlight-|radius|space-|shadow-overlay|ease|dur-|focus-ring|ribbon-width|inspector-width)' src/index.css

exit "$drift"
