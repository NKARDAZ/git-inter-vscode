# Changelog

## 0.1.0

- Added `.gitinter` language registration, syntax highlighting, and file icons.
- Added the Git Inter extension logo.
- Added CodeLens configuration actions backed by the `git-inter` CLI.
- Added configurable `gitInter.executablePath` and CLI diagnostics in the Git
  Inter output channel.
- Added **Add source origin** CodeLens for mixed artifacts, backed by native
  `--add-source` insertion.
- Added multiple-source artifact creation through `git-inter artifact -m`.
- Added **Sync All** and per-source **Sync** CodeLens actions with optional
  `--locked` mode.
- Added native Explorer repository tree browsing and path selection using
  `git-inter tree --json`, opened automatically in the dedicated Git Inter
  Activity Bar container with directories initially collapsed.
- Added multiple-path selection for **Add source origin** and fixed checkbox
  changes propagating to expanded directory children.
- Added source-path fallback when the artifact target is left empty.
- Added GitHub account, organization, and repository browsing for **Add source**
  through `gh`.
- Added Extension Host integration tests and hosting integration coverage for
  Codeberg, GitLab, Bitbucket, and Gitea.
- Added inline artifact status decorations backed by `git-inter inspect --json`.
