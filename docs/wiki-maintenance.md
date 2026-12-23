# Maintain the Harborline wiki

The reviewed source of the user guide lives in [docs/wiki](wiki/Home.md). This keeps card documentation, fixture illustrations and changes reviewable in feature branches before publishing to GitHub Wiki. Every canonical public registration gets a page, including supported presentations. The generated tables are derived from the actual registered card editors rather than manually copying schemas.

- Update `scripts/wiki-catalog.ts` when adding a new card or changing its semantics/examples.
- `npm run docs:wiki` generates the Markdown pages using the current built card registry. Include the generated Markdown in the same PR as a configuration change. Do not edit generated pages directly.
- Generate or refresh illustrations with the exact, clean public [Harborline Theme](https://github.com/brentpabst/lovelace-harborline-theme) checkout and the pinned Chromium. For example: `HARBORLINE_WIKI_THEME_ROOT=../lovelace-harborline-theme npm run docs:wiki:images`. This runs the real disposable Home Assistant E2E suite (Docker and pinned Chromium required locally), then captures actual components with native HA card/icon elements and fictional states using the Theme YAML and its bundled local font loader/resources. The examples with nested native Tiles are rendered in real Lovelace subviews so HA supplies their actual fictional entity context. Synthetic forecasts use a separate cache identity and the capture waits for populated forecast rows and Outlook, not loading placeholders. The native unavailable camera must fill its reserved slot and center its glyph before capture. The independent Disposable Home Assistant E2E workflow emits the native gallery for every triggered source-changing PR and manual dispatch, regardless of branch name. Its checkout is the actual GitHub PR merge commit. The capture continues even if the separate CI reference check detects stale images. Review downloaded artifacts from that exact run, verify all 74 captures and copy the genuine images and manifest into docs/wiki, then commit them and rerun both checks; never edit provenance or suppress a failed check. For faster local diagnostics only, `npm run docs:wiki:preview` captures the loopback component fixture; those images are not publishable. It waits for nested CSS imports and font faces and records actual typography, Theme commit, card runtime tree and asset hashes in `docs/wiki/illustration-manifest.json`. Screenshots are not live Home Assistant or native picker images. No real app state or external font requests are needed. Optional camera playback is intentionally unavailable.
- Run `npm run docs:wiki:check` to validate the registry, generated Markdown, referenced images and exact committed `HEAD:src` tree. Commit source changes before capturing; native capture rejects locally modified or untracked runtime source. The checked source tree is the same for the stage check, so documentation-only commits do not require new captures when all other validation succeeds. Review the renders, label them as fictional, and never commit a real Home Assistant screenshot or household entity.
- Generate documentation only for the reviewed source version; do not document a future unmerged schema as a released feature.

## Publish the reviewed pages to GitHub Wiki

GitHub stores wiki pages in a separate Git repository. The public wiki feature must be enabled and initialized; if empty, create the first Home page from the GitHub Wiki tab. The owner or a collaborator with wiki-write access can then sync the reviewed content from the selected release tag or merged source. Use an already authorized Git authentication method; do not put a token in a URL, a wiki file, or a workflow secret for this task.

For the hosted path, open **Actions → Publish Wiki → Run workflow** on **main**. Leave **Publish** unchecked to review the managed-file diff. The source defaults to the dispatch's `main` commit; you can enter an exact commit SHA that is already merged into that revision. The workflow validates the illustration manifest and refuses stale captures. For the initial v0.0.6 publication, use the [merged Wiki source](https://github.com/brentpabst/lovelace-harborline/commit/0e2ad0df60d66bb30cbcad55616e4716855ac4910175250079e90349aec96469) as `source_ref`: `0e2ad0df60d66bb30cbcad55616e4716855ac4910175250079e90349aec96469`. Later runtime changes on `main` require refreshed illustrations before publishing from `main`. To publish, run again with the reviewed source SHA and check **Publish**. Only the publishing job has `contents: write`. The built-in token is scoped to this repository, and Wiki write access is not guaranteed. A denied push fails without forcing or deleting pages; retain the documented trusted manual sync as the alternative. An unchanged Wiki produces no commit.

From the reviewed checkout:

```sh
npm ci
npm run docs:wiki:check
git clone https://github.com/brentpabst/lovelace-harborline.wiki.git ../harborline-wiki
node scripts/wiki.ts --check --stage ../harborline-wiki
cd ../harborline-wiki
git diff --stat
git status --short
# Check each changed page and image. Keep unrelated pages intact.
git add Home.md _Sidebar.md *.md illustration-manifest.json images/
git diff --cached --stat
git commit -m "Update Harborline card documentation"
git push
```

Both check and stage verify the current card runtime tree matches the native capture; the stage command then replaces newly generated files only and converts internal Markdown links to GitHub Wiki page links. It does not delete unrelated pages, push commits, or change GitHub permissions. If an obsolete Harborline page remains in the Wiki, review and remove it explicitly. Check the live Wiki Home, navigation, several card pages and their images after publication.

See [GitHub's official wiki editing guide](https://docs.github.com/en/communities/documenting-your-project-with-wikis/adding-or-editing-wiki-pages) and [Home Assistant's native editor API](https://contributors.home-assistant.io/frontend/custom-ui/card-editor/).
