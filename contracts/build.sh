#!/usr/bin/env bash
# Compile every contract module and test harness.
#
# --skip-zk by default: proving-key generation is minutes per circuit and is not
# needed to run behavioural tests. Pass --zk for the full build.
set -euo pipefail
cd "$(dirname "$0")"

ZK="--skip-zk"
[[ "${1:-}" == "--zk" ]] && ZK=""

compile() {
  printf '  %-28s ' "$(basename "$1")"
  compact compile $ZK "$1" "managed/$2" >/dev/null
  echo "ok"
}

echo "modules:"
compile lib/identity.compact identity
compile lib/subject.compact subject

echo "contracts:"
compile issuer-registry/issuer-registry.compact issuer-registry
compile passport/passport.compact passport

echo "test harnesses:"
compile test/harness/identity-harness.compact identity-harness
compile test/harness/subject-harness.compact subject-harness
