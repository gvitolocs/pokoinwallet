#!/usr/bin/env bash
# ci-secret-scan.sh — the secret gate for pokoinwallet.
#
# Scans the repository with gitleaks using the policy in .gitleaks.toml and
# fails when a finding is not covered by that policy's allowlist. The same
# script runs in CI (job `secret-gate` in .github/workflows/secrets-ci.yml)
# and locally, so a pull request that breaks the gate is caught before review.
#
# Usage:
#   scripts/ci-secret-scan.sh [--base <ref>]
#
# Steps:
#   (a) tree scan — the whole working tree against the policy;
#   (b) range scan — every commit in base..HEAD, only when --base is given;
#   (c) allowlist integrity — fail when .gitleaks.toml itself changed in the
#       range, so a policy edit can never ride along with the change it
#       would have to excuse. Policy changes ship as their own pull request
#       first (see the comment block at the top of .gitleaks.toml).

set -euo pipefail

# Run from the caller's directory: in CI that is the checkout root, and the
# self-test (scripts/ci-secret-scan.test.sh) invokes this script from a
# throwaway fixture repository. Do not cd relative to this file — that would
# point at the wrong repository when the script is copied or symlinked.

base=""
while [ $# -gt 0 ]; do
  case "$1" in
    --base)
      base="${2:?--base needs a value}"
      shift 2
      ;;
    --base=*)
      base="${1#--base=}"
      shift
      ;;
    *)
      echo "unknown argument: $1" >&2
      exit 2
      ;;
  esac
done

if ! command -v gitleaks >/dev/null 2>&1; then
  echo "gitleaks is not installed; install it from https://github.com/gitleaks/gitleaks" >&2
  exit 1
fi

echo "== (a) tree scan =="
gitleaks dir . --redact --no-banner -c .gitleaks.toml

if [ -n "$base" ]; then
  echo "== (b) range scan ${base}..HEAD =="
  # Scan the commits in base..HEAD. gitleaks walks the log with these options
  # and reports any finding on a line added by one of those commits; --redact
  # keeps secrets out of this output.
  gitleaks git . --redact --no-banner -c .gitleaks.toml \
    --log-opts="${base}..HEAD"

  echo "== (c) allowlist integrity =="
  if git diff --name-only "$base" HEAD | grep -q '^\.gitleaks\.toml$'; then
    echo "FAIL: .gitleaks.toml changed in this range; policy changes must land as their own pull request first" >&2
    exit 1
  fi
fi

echo "secret gate passed"
