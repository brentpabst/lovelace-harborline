#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "::error::$*" >&2
  exit 1
}

stage="${RUNNER_TEMP:?}/harborline-wiki-stage"
wiki="$RUNNER_TEMP/harborline-wiki-checkout"

copy_managed() {
  local source="$1" target="$2" file path
  [[ ! -L "$target/images" ]] || fail "Wiki images directory is a symlink."
  mkdir -p "$target/images"
  shopt -s nullglob
  local files=("$source"/*.md "$source"/images/*.png "$source"/illustration-manifest.json)
  for file in "${files[@]}"; do
    path="${file#"$source"/}"
    [[ -f "$file" && ! -L "$file" ]] || fail "Missing or unsafe staged file: $path"
    [[ ! -L "$target/$path" ]] || fail "Wiki managed path is a symlink: $path"
    cp -- "$file" "$target/$path"
    git -C "$target" add -- "$path"
  done
}

case "${1:-}" in
  stage)
    [[ "${GITHUB_REF:-}" == refs/heads/main ]] || fail "Run this workflow on main."
    ref="${WIKI_SOURCE:-main}"
    if [[ "$ref" == main ]]; then
      ref="$(git rev-parse HEAD)"
    else
      [[ "$ref" =~ ^([[:xdigit:]]{40}|[[:xdigit:]]{64})$ ]] || fail "Use main or an exact commit SHA."
    fi
    git cat-file -e "$ref^{commit}" || fail "Source commit is not available."
    git merge-base --is-ancestor "$ref" HEAD || fail "Source is not merged into main."
    source_dir="$RUNNER_TEMP/harborline-wiki-source"
    git worktree add --detach "$source_dir" "$ref"
    (
      cd "$source_dir"
      npm ci
      npm run build
      node scripts/wiki.ts --check --stage "$stage"
    )
    ;;
  copy-local)
    copy_managed "$2" "$3"
    ;;
  preview|publish)
    mode="$1"
    [[ "${GITHUB_REF:-}" == refs/heads/main ]] || fail "Run this workflow on main."
    [[ -f "$stage/illustration-manifest.json" ]] || fail "Verified Wiki stage is missing."
    export GIT_TERMINAL_PROMPT=0
    git clone -- "$WIKI_URL" "$wiki" || fail "Could not read the Wiki. Confirm the public Wiki is enabled and initialized."
    copy_managed "$stage" "$wiki"
    git -C "$wiki" diff --cached --stat
    git -C "$wiki" diff --cached --no-ext-diff
    if git -C "$wiki" diff --cached --quiet; then
      echo "Wiki is already up to date; nothing to publish."
    elif [[ "$mode" == publish ]]; then
      [[ -n "${WIKI_TOKEN:-}" ]] || fail "Built-in GITHUB_TOKEN is unavailable."
      git -C "$wiki" -c user.name='github-actions[bot]' \
        -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
        -c core.hooksPath=/dev/null commit -m "Sync reviewed Harborline documentation"
      # The helper is process-scoped and the token remains in the environment.
      if ! git -C "$wiki" -c credential.helper= \
        -c 'credential.helper=!f() { if [ "$1" = get ]; then printf "username=x-access-token\npassword=%s\n" "$WIKI_TOKEN"; fi; }; f' \
        push origin HEAD; then
        fail "Wiki push failed. GitHub may not grant this repository's built-in token Wiki write access, or the Wiki changed remotely. Nothing was force-pushed; inspect the error and run a fresh preview."
      fi
    else
      echo "Preview only; no Wiki commit or push."
    fi
    ;;
  *) fail "Expected stage, preview, or publish." ;;
esac
