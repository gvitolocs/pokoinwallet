# Secrets (scan gate and allowlist)

Nothing secret is committed to this repository — not to a feature branch, not
"temporarily", not in a test. Credentials for the Firebase functions backend and
the wallet app are supplied by the deployment environment at runtime and never
read from a committed file. `.env*` files are gitignored — the `.example`,
`.sample` and `.template` templates excepted — so a broad `git add` cannot stage
a real environment file into a public push. `functions/.env.example` is the
template to copy; the value-bearing `functions/.env` is never tracked.

## Running the scan

```bash
gitleaks detect --no-git -s . --redact --no-banner; echo exit=$?   # 0 == clean
```

`--redact` keeps the matched value out of your terminal and out of CI logs. The
scan is only a gate while it stays clean: a new real secret must be finding
number one, not number 190. Do not "fix" a red scan by widening the allowlist.

The gate is rules-based, not exhaustive: gitleaks 8.30.1 validates AWS access
key ids beyond the `AKIA`+16 shape, so a lone malformed id can pass unreported
while the paired secret is caught by `generic-api-key`. Review diffs that add
environment variables anyway.

## What the allowlist covers

[../.gitleaks.toml](../.gitleaks.toml) extends the default rule set
(`[extend] useDefault = true`). It currently carries **no** allowlist entries:
the tree and history of this repository hold no public-but-flagged string, so
there is nothing to suppress. No rule is disabled.

## Adding an entry

One entry per reason, with a `description` that states why the string is
public or test-only. An entry is added only when a finding is confirmed to be a
false positive that cannot be fixed in the code.

- Anchor on the **identifier**, never on the value. A regex of the value, or of
  a value prefix, is a secret scanner that no longer detects that secret.
- Prefer `regexTarget = "line"` over `paths`. gitleaks evaluates `paths` and
  `regexes` of one entry with **OR**, so an entry that lists a path allowlists
  every rule over that whole file — a real secret committed there is then
  invisible. Keep `paths` for data/asset files that cannot hold a credential.
- For a fixture inside a test, anchor on the test helper or the constant name so
  the rest of the file stays scanned.
- Never allowlist a directory of source, a whole `src/` tree, or a rule.
- Re-run the full scan afterwards and check that removing the new entry brings
  back exactly the findings it is meant to cover.

## Who may change it

A change to the allowlist makes `secret-gate` fail **by design**: it fails on any
change to `.gitleaks.toml` in the scanned range, on a `.gitleaksignore` file, and
on an added inline allow comment, and no trailer, label or variable turns it
green. Only the owner ships such a commit, and it ships as its own change before
any other change that depends on it lands. Do not add an allowlist entry to make
a red scan pass.

## The scan in CI

`.github/workflows/secrets-ci.yml` runs one job, `secret-gate`, on every pull
request, every push to `main`, and on `workflow_dispatch`, on an
`ubuntu-24.04` runner with `permissions: contents: read`. The checkout runs with
`persist-credentials: false` and `fetch-depth: 0`. The job installs gitleaks
8.30.1 from the release archive and checks its sha256, then runs
`scripts/ci-secret-scan.sh --base <base>` and `scripts/ci-secret-scan.test.sh`.
The scan has three steps, all run:

1. range scan: gitleaks over every commit of `<base>..<head>`, so a secret that
   was added and removed again inside the range is still found;
2. tree scan: gitleaks over an export of the tracked files of HEAD
   (`git archive HEAD` unpacked into a temporary directory, scanned with this
   repository's `.gitleaks.toml`), so build output and anything else untracked in
   a work tree are not scanned;
3. allowlist guard: fails on any change to `.gitleaks.toml` in the range, on a
   `.gitleaksignore` file, and on an added inline allow comment.

## When the scan finds something

A finding on new or changed content is treated as a live secret.

1. Do not commit, and do not allowlist it.
2. Remove it from the file — including from history if it was already committed
   (`git commit --amend` on an unpushed commit; a pushed commit means the value
   is public).
3. If the value ever reached a remote, rotate it and consider the old one burned;
   a redacted scan log does not un-publish it.
4. Tell the owner of the credential (and the person who wrote it) what was
   exposed, where, and that it has been rotated.
5. Move the value into the deployment environment and read it from there, then
   confirm `gitleaks detect --no-git -s . --redact --no-banner` exits 0.
