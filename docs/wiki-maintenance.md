# Maintain the Harborline wiki

The reviewed source of the user guide lives in [docs/wiki](wiki/Home.md). This keeps card documentation, fixture illustrations and changes reviewable in feature branches before publishing to GitHub Wiki. Every public registration gets a page. Compatibility wrappers document their presentations and link to the concrete schema. The generated tables are derived from the actual registered card editors rather than manually copying schemas.

- Update `scripts/wiki-catalog.ts` when adding a new card or changing its semantics/examples.
- `npm run docs:wiki` generates the Markdown pages using the current built card registry. Include the generated Markdown in the same PR as a configuration change. Do not edit generated pages directly.
- Generate or refresh illustrations with `npm run docs:wiki:images` after installing the pinned Chromium via `npm run setup:chromium`. This runs the existing complete portable-card gallery and captures actual component renders in a separate loopback fixture using fictional states. Light and dark palette tokens are used; the screenshots are not live Home Assistant or native picker images. Optional camera playback is intentionally unavailable. Existing app state and network requests are not needed.
- Run `npm run docs:wiki:check` to validate the registry, generated Markdown and the referenced images. Review the renders, label them as fictional, and never commit a real Home Assistant screenshot or household entity.
- Generate documentation only for the reviewed source version; do not document a future unmerged schema as a released feature.

## Publish the reviewed pages to GitHub Wiki

GitHub stores wiki pages in a separate Git repository. The public wiki feature must be enabled and initialized; if empty, create the first Home page from the GitHub Wiki tab. The owner or a collaborator with wiki-write access can then sync the reviewed content from the selected release tag or merged source. Use an already authorized Git authentication method; do not put a token in a URL, a wiki file, or a workflow secret for this task.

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
git add Home.md _Sidebar.md *.md images/
git diff --cached --stat
git commit -m "Update Harborline card documentation"
git push
```

The stage command replaces newly generated files only and converts internal Markdown links to GitHub Wiki page links. It does not delete unrelated pages, push commits, or change GitHub permissions. If an obsolete Harborline page remains in the Wiki, review and remove it explicitly. Check the live Wiki Home, navigation, several card pages and their images after publication.

See [GitHub's official wiki editing guide](https://docs.github.com/en/communities/documenting-your-project-with-wikis/adding-or-editing-wiki-pages) and [Home Assistant's native editor API](https://contributors.home-assistant.io/frontend/custom-ui/card-editor/).
