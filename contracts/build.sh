#!/usr/bin/env bash
# Compile every contract module and test harness.
#
# --skip-zk by default: proving-key generation is minutes per circuit and is not
# needed to run behavioural tests. Pass --zk for the full build.
set -euo pipefail
cd "$(dirname "$0")"

ZK="--skip-zk"
[[ "${1:-}" == "--zk" ]] && ZK=""

# The toolchain is pinned in ../toolchain.json and frozen per release under
# docs/site/releases/. Assert it before compiling, so a silently upgraded
# compiler cannot produce artefacts no record describes.
#
# Both output formats were established by running the commands, not recalled:
#   compact --version          -> "compact 0.5.2"
#   compact compile --version  -> "0.34.0"
# Taking the last whitespace-separated field of the first line is correct for
# both, and survives a future "compact CLI 0.6.0"-style prefix change.
pin() {
  node -p "JSON.parse(require('fs').readFileSync('../toolchain.json','utf8')).compact.$1"
}

check_version() {
  local what="$1" expected="$2" actual="$3"
  if [[ "$actual" != "$expected" ]]; then
    echo "toolchain mismatch: $what is $actual, but ../toolchain.json pins $expected." >&2
    echo "Install the pinned version, or bump toolchain.json and redo the current" >&2
    echo "release record under docs/site/releases/ — a bump is not a release." >&2
    exit 1
  fi
}

expected_cli="$(pin cli)"
expected_compiler="$(pin compiler)"
actual_cli="$(compact --version | head -1 | awk '{print $NF}')"
actual_compiler="$(compact compile --version | head -1 | awk '{print $NF}')"

check_version "compact CLI"      "$expected_cli"      "$actual_cli"
check_version "Compact compiler" "$expected_compiler" "$actual_compiler"

compile() {
  printf '  %-28s ' "$(basename "$1")"
  compact compile $ZK "$1" "managed/$2" >/dev/null
  echo "ok"
}

# contracts/parts/*.compact are include fragments, not standalone contracts:
# they have no pragma and rely on the includer's imports. Never compiled alone.
echo "modules:"
compile lib/identity.compact identity
compile lib/subject.compact subject
compile lib/message.compact message

echo "contracts:"
compile issuer-registry/issuer-registry.compact issuer-registry
compile passport/passport.compact passport
compile account/account.compact account

echo "test harnesses:"
compile test/harness/identity-harness.compact identity-harness
compile test/harness/subject-harness.compact subject-harness
compile test/harness/message-harness.compact message-harness
compile test/harness/aggregate-harness.compact aggregate-harness
