# Git Inter for Visual Studio Code

Manage [Git Inter](https://github.com/NKARDAZ/git-inter) configuration directly
from your editor. Add repositories, select files and directories from remote
source trees, organize artifacts, and synchronize them without leaving
`.gitinter`.

Git Inter selectively vendors files from other Git repositories without adding a
full clone, submodule, or subtree. This extension makes that workflow visual
while keeping the `git-inter` CLI responsible for every configuration change and
synchronization.

![Config screenshot](https://raw.githubusercontent.com/NKARDAZ/git-inter-vscode/refs/heads/main/images/README/01.webp)
![Demo animation](https://raw.githubusercontent.com/NKARDAZ/git-inter-vscode/refs/heads/main/images/README/02.webp)

## Work with sources visually

Add a source manually or choose **Browse GitHub** to select a repository from
your personal GitHub account or organizations. The extension suggests a source
name and lets you configure a branch, tag, or pinned commit.

Choose artifact paths directly from the source repository instead of typing
them manually. Select individual files, entire directories, or their contents
with `path/*`, including several paths at once. Repository inspection uses Git
Inter's shallow `blob:none` cache, so file contents are not downloaded.

The repository selector opens automatically in the dedicated **Git Inter**
Activity Bar container.

## Configure artifacts with CodeLens

Actions appear directly inside `.gitinter`:

- **Add source** — register a repository manually or through GitHub.
- **Add artifact** — create a single-source or multi-source artifact.
- **Add source origin** — insert one or more paths into an existing mixed
  artifact after a chosen source.
- **Remove source** — remove a source and its artifacts after confirmation.
- **Remove artifact** — remove an individual source mapping without affecting
  synchronized files.

For multi-source artifacts, the extension uses native `git-inter artifact -m`
and `--add-source` commands. For multi-source artifacts, the target defaults to
the selected paths' common parent directory with `/*`, or `*` for root-level
selections. A missing trailing `/*` is added automatically, and mixed mode is
always enabled. Single-source targets default to the source path unchanged.

## Synchronize on your terms

Use **Sync All** for the complete configuration or **Sync "name"** above an
individual source.

Each action offers two modes:

- **Configured revisions** — resolve branches, tags, or remote `HEAD`.
- **Locked commits** — reproduce the commits recorded in `.gitinter.lock` with
  `--locked`.

Artifact headers display inline upstream status with line highlighting: up to
date, unchanged upstream, outdated, unsynchronized, or base unavailable. Hover
the header for changed paths. Statuses refresh when `.gitinter` or
`.gitinter.lock` opens and after extension commands.

Command output and diagnostics are available in the **Git Inter** output
channel.

## Language support

`.gitinter` and `.gitinter.lock` files receive:

- Git Inter file icons.
- Syntax highlighting for sections, properties, quoted values, comments,
  escapes, policies, backends, and commit IDs.
- Git-config-aware editing defaults.

## Requirements

- [Git Inter](https://github.com/NKARDAZ/git-inter) available as `git-inter` on
  `PATH`, or configured through `gitInter.executablePath`.
- [GitHub CLI](https://cli.github.com/) (`gh`) on `PATH` and `gh auth login` are
  required only for **Browse GitHub**.

## Settings

| Setting | Description |
| --- | --- |
| `gitInter.executablePath` | Path to the `git-inter` executable. Defaults to `git-inter`, resolved from `PATH`. |

## License

The extension source code is licensed under [MPL-2.0](LICENSE).
