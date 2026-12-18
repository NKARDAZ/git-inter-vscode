import * as vscode from "vscode";
import {
	addSourceOriginArguments,
	artifactArguments,
	commonSourceTarget,
	multipleArtifactArguments,
	removeArtifactArguments,
	removeSourceArguments,
	runGitInter,
	sourceArguments,
	syncArguments,
} from "./cli";
import { artifactMappings, parseSections, type ArtifactMapping } from "./sectionParser";
import { gitHubLogin, gitHubOrganizations, gitHubRepositories, repositorySourceName } from "./github";
import type { RepositoryTreeController } from "./repositoryTreeController";
import type { ArtifactInspectionDecorations } from "./inspectionDecorations";

export class GitInterConfigurationActions {
	constructor(
		private readonly output: vscode.OutputChannel,
		private readonly repositoryTree: RepositoryTreeController,
		private readonly inspections: ArtifactInspectionDecorations,
	) {}

	async addSource(uri: vscode.Uri): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const inputMode = await vscode.window.showQuickPick(
			[
				{ label: "$(github) Browse GitHub", description: "Select an account, organization, and repository using gh", browse: true },
				{ label: "$(edit) Enter repository manually", browse: false },
			],
			{ title: "Add Git Inter source", ignoreFocusOut: true },
		);
		if (!inputMode) {
			return;
		}

		let suggestedName = "";
		let repository: string | undefined;
		if (inputMode.browse) {
			const selected = await this.browseGitHubRepository();
			if (!selected) {
				return;
			}
			repository = selected.url;
			suggestedName = repositorySourceName(selected.nameWithOwner);
		} else {
			repository = await vscode.window.showInputBox({
				title: "Add Git Inter source",
				prompt: "Repository URL or local path",
				placeHolder: "https://github.com/owner/repository",
				ignoreFocusOut: true,
				validateInput: required("Repository is required."),
			});
		}
		if (repository === undefined) {
			return;
		}

		const name = await vscode.window.showInputBox({
			title: "Add Git Inter source",
			prompt: "Source name",
			placeHolder: "graphics",
			value: suggestedName,
			ignoreFocusOut: true,
			validateInput: required("Source name is required."),
		});
		if (name === undefined) {
			return;
		}

		const branch = await vscode.window.showInputBox({
			title: "Add Git Inter source",
			prompt: "Branch or tag (leave empty to follow the remote HEAD)",
			placeHolder: "main",
			ignoreFocusOut: true,
		});
		if (branch === undefined) {
			return;
		}

		const commit = await vscode.window.showInputBox({
			title: "Add Git Inter source",
			prompt: "Full commit ID to pin (optional; takes precedence over the branch)",
			placeHolder: "40-character SHA-1 or 64-character SHA-256",
			ignoreFocusOut: true,
			validateInput: (value) => value === "" || /^(?:[0-9a-fA-F]{40}|[0-9a-fA-F]{64})$/.test(value)
				? undefined
				: "Enter a full SHA-1 or SHA-256 commit ID, or leave this field empty.",
		});
		if (commit === undefined) {
			return;
		}

		await this.execute(
			document,
			sourceArguments({ name: name.trim(), repository: repository.trim(), branch: branch.trim(), commit }),
			`Added source \"${name.trim()}\".`,
		);
	}

	async addArtifact(uri: vscode.Uri): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const sources = parseSections(document.getText())
			.filter((section) => section.kind === "source" && section.name !== undefined)
			.map((section) => section.name as string);
		if (sources.length === 0) {
			void vscode.window.showWarningMessage("Git Inter: add a source before adding an artifact.");
			return;
		}

		const sourceName = await vscode.window.showQuickPick(sources, {
			title: "Add Git Inter artifact",
			placeHolder: "Select a source",
			ignoreFocusOut: true,
		});
		if (sourceName === undefined) {
			return;
		}

		const mode = await vscode.window.showQuickPick(
			[
				{ label: "Single source", description: "Create an artifact with one source path", multiple: false },
				{ label: "Multiple sources", description: "Create one artifact with several source paths using -m", multiple: true },
			],
			{ title: "Artifact source mode", ignoreFocusOut: true },
		);
		if (!mode) {
			return;
		}

		const inputMode = await vscode.window.showQuickPick(
			[
				{ label: "$(folder-opened) Browse repository", description: "Select paths in the repository tree", browse: true },
				{ label: "$(edit) Enter paths manually", browse: false },
			],
			{ title: `Source paths from ${sourceName}`, ignoreFocusOut: true },
		);
		if (!inputMode) {
			return;
		}

		const sourcePaths = inputMode.browse
			? await this.repositoryTree.selectPaths(document, sourceName, mode.multiple, mode.multiple ? 2 : 1)
			: await this.enterSourcePaths(mode.multiple);
		if (!sourcePaths) {
			return;
		}

		const defaultTarget = mode.multiple ? commonSourceTarget(sourcePaths) : sourcePaths[0] as string;
		const targetInput = await vscode.window.showInputBox({
			title: "Add Git Inter artifact",
			prompt: mode.multiple
				? "Shared destination (empty uses the first source; /* and mixed mode are applied automatically)"
				: "Destination path inside the project (leave empty to use the source path)",
			placeHolder: defaultTarget,
			value: defaultTarget,
			ignoreFocusOut: true,
		});
		if (targetInput === undefined) {
			return;
		}
		const enteredTarget = targetInput.trim() || defaultTarget;
		const targetPath = mode.multiple ? wildcardTarget(enteredTarget) : enteredTarget;

		let mixed = true;
		if (!mode.multiple) {
			const targetMode = await vscode.window.showQuickPick(
				[
					{ label: "Exclusive target", description: "Default: the target cannot overlap other artifacts", mixed: false },
					{ label: "Mixed target", description: "Allow sharing the target with other mixed artifacts", mixed: true },
				],
				{ title: "Artifact target mode", ignoreFocusOut: true },
			);
			if (!targetMode) {
				return;
			}
			mixed = targetMode.mixed;
		}

		const arguments_ = mode.multiple
			? multipleArtifactArguments({ sourceName, sourcePaths, targetPath, mixed })
			: artifactArguments({
				sourceName,
				sourcePath: sourcePaths[0] as string,
				targetPath,
				line: 0,
				mixed,
			});
		await this.execute(
			document,
			arguments_,
			`Added artifact with ${sourcePaths.length} source path(s) from \"${sourceName}\".`,
		);
	}

	async addSourceOrigin(uri: vscode.Uri, sectionLine: number): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const sections = parseSections(document.getText());
		const section = sections.find((candidate) => candidate.line === sectionLine && candidate.kind === "artifact");
		if (!section || !section.entries.some((entry) => entry.key === "mode" && entry.value.toLowerCase() === "mixed")) {
			void vscode.window.showErrorMessage("Git Inter: the selected mixed artifact no longer exists.");
			return;
		}

		const targetPath = section.entries.find((entry) => entry.key === "target")?.value;
		if (targetPath === undefined) {
			void vscode.window.showErrorMessage("Git Inter: the selected artifact has no target path.");
			return;
		}

		const sourceName = section.name;
		if (sourceName === undefined) {
			return;
		}
		const anchor = await vscode.window.showQuickPick(
			artifactMappings(section).map((mapping) => ({
				label: mapping.sourcePath || "(whole repository)",
				description: `Insert after this source in ${targetPath}`,
				mapping,
			})),
			{ title: "Add source origin", placeHolder: "Select the existing source to insert after", ignoreFocusOut: true },
		);
		if (!anchor) {
			return;
		}

		const inputMode = await vscode.window.showQuickPick(
			[
				{ label: "$(folder-opened) Browse repository", browse: true },
				{ label: "$(edit) Enter path manually", browse: false },
			],
			{ title: `Additional source path for ${targetPath}`, ignoreFocusOut: true },
		);
		if (!inputMode) {
			return;
		}
		const selectedPaths = inputMode.browse
			? await this.repositoryTree.selectPaths(document, sourceName, true, 1)
			: await this.enterSourcePaths(true);
		if (!selectedPaths || selectedPaths.length === 0) {
			return;
		}

		await this.executeBatch(
			document,
			selectedPaths.map((sourcePath) => addSourceOriginArguments({
				sourceName,
				sourcePath,
				anchorSourcePath: anchor.mapping.sourcePath,
				anchorTargetPath: targetPath,
			})),
			`Added ${selectedPaths.length} source origin(s) after \"${anchor.mapping.sourcePath}\".`,
		);
	}

	async sync(uri: vscode.Uri, sourceName?: string): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const mode = await vscode.window.showQuickPick(
			[
				{ label: "$(sync) Synchronize configured revisions", description: "Resolve branches, tags, or remote HEAD", locked: false },
				{ label: "$(lock) Synchronize locked commits", description: "Use commits recorded in .gitinter.lock (--locked)", locked: true },
			],
			{
				title: sourceName === undefined ? "Sync all sources" : `Sync source \"${sourceName}\"`,
				ignoreFocusOut: true,
			},
		);
		if (!mode) {
			return;
		}

		await this.execute(
			document,
			syncArguments(sourceName, mode.locked),
			sourceName === undefined ? "Synchronized all sources." : `Synchronized source \"${sourceName}\".`,
			true,
		);
	}

	async removeSource(uri: vscode.Uri, name: string): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const confirmation = await vscode.window.showWarningMessage(
			`Remove source \"${name}\" and all of its artifacts? Synchronized files will remain in the project.`,
			{ modal: true },
			"Remove Source",
		);
		if (confirmation !== "Remove Source") {
			return;
		}

		await this.execute(document, removeSourceArguments(name), `Removed source \"${name}\".`);
	}

	async removeArtifact(uri: vscode.Uri, mapping: ArtifactMapping): Promise<void> {
		const document = await this.savedDocument(uri);
		if (!document) {
			return;
		}

		const confirmation = await vscode.window.showWarningMessage(
			`Remove artifact \"${mapping.sourcePath}\" → \"${mapping.targetPath}\" from \"${mapping.sourceName}\"? Synchronized files will remain in the project.`,
			{ modal: true },
			"Remove Artifact",
		);
		if (confirmation !== "Remove Artifact") {
			return;
		}

		await this.execute(document, removeArtifactArguments(mapping), "Removed artifact.");
	}

	private async browseGitHubRepository(): Promise<{ nameWithOwner: string; url: string } | undefined> {
		try {
			const [login, organizations] = await vscode.window.withProgress(
				{ location: vscode.ProgressLocation.Notification, title: "Loading GitHub accounts…", cancellable: false },
				async () => Promise.all([gitHubLogin(), gitHubOrganizations()]),
			);
			const owner = await vscode.window.showQuickPick(
				[
					{ label: `$(account) ${login}`, description: "Personal account", owner: undefined as string | undefined },
					...organizations.map((organization) => ({
						label: `$(organization) ${organization}`,
						description: "Organization",
						owner: organization as string | undefined,
					})),
				],
				{ title: "Browse GitHub", placeHolder: "Select an account or organization", ignoreFocusOut: true },
			);
			if (!owner) {
				return undefined;
			}

			const repositories = await vscode.window.withProgress(
				{ location: vscode.ProgressLocation.Notification, title: `Loading repositories for ${owner.owner ?? login}…`, cancellable: false },
				async () => gitHubRepositories(owner.owner),
			);
			const repository = await vscode.window.showQuickPick(
				repositories.map((candidate) => ({
					label: `$(${candidate.isPrivate ? "lock" : "repo"}) ${candidate.nameWithOwner}`,
					description: candidate.description,
					detail: candidate.url,
					repository: candidate,
				})),
				{
					title: `Repositories — ${owner.owner ?? login}`,
					placeHolder: "Select a repository",
					matchOnDescription: true,
					matchOnDetail: true,
					ignoreFocusOut: true,
				},
			);
			return repository?.repository;
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			this.output.appendLine(message);
			void vscode.window.showErrorMessage(`Git Inter: ${message}`);
			return undefined;
		}
	}

	private async enterSourcePaths(multiple: boolean): Promise<string[] | undefined> {
		const sourcePaths: string[] = [];
		do {
			const sourcePath = await vscode.window.showInputBox({
				title: "Add Git Inter artifact",
				prompt: multiple
					? `Source path ${sourcePaths.length + 1} (at least two are required)`
					: "File or directory path inside the source repository (empty selects the whole tree)",
				placeHolder: "assets/icons or assets/icons/*",
				ignoreFocusOut: true,
			});
			if (sourcePath === undefined) {
				return undefined;
			}
			sourcePaths.push(sourcePath);
		} while (multiple && sourcePaths.length < 2);

		if (multiple) {
			while (await vscode.window.showQuickPick(
				[
					{ label: "$(add) Add another source path", add: true },
					{ label: "$(check) Continue to target", add: false },
				],
				{ title: `${sourcePaths.length} source paths entered`, ignoreFocusOut: true },
			).then((choice) => choice?.add)) {
				const sourcePath = await vscode.window.showInputBox({
					title: "Add Git Inter artifact",
					prompt: `Source path ${sourcePaths.length + 1}`,
					placeHolder: "assets/icons or assets/icons/*",
					ignoreFocusOut: true,
				});
				if (sourcePath === undefined) {
					return undefined;
				}
				sourcePaths.push(sourcePath);
			}
		}
		return sourcePaths;
	}

	private async executeBatch(
		document: vscode.TextDocument,
		commands: readonly (readonly string[])[],
		successMessage: string,
	): Promise<void> {
		const executable = vscode.workspace.getConfiguration("gitInter", document.uri).get<string>("executablePath", "git-inter");
		try {
			for (const arguments_ of commands) {
				const output = await runGitInter(executable, document.uri.fsPath, arguments_);
				if (output) {
					this.output.appendLine(output);
				}
			}
			void vscode.window.showInformationMessage(`Git Inter: ${successMessage}`);
			await this.inspections.refresh(document);
		} catch (error) {
			this.reportError(executable, document.uri.fsPath, error);
		}
	}

	private async savedDocument(uri: vscode.Uri): Promise<vscode.TextDocument | undefined> {
		if (uri.scheme !== "file") {
			void vscode.window.showErrorMessage("Git Inter can only edit configuration files on disk.");
			return undefined;
		}

		const document = await vscode.workspace.openTextDocument(uri);
		if (!(await document.save())) {
			void vscode.window.showErrorMessage("Git Inter: save the configuration file before running this action.");
			return undefined;
		}
		return document;
	}

	private async execute(
		document: vscode.TextDocument,
		arguments_: readonly string[],
		successMessage: string,
		showOutput = false,
	): Promise<void> {
		const executable = vscode.workspace.getConfiguration("gitInter", document.uri).get<string>("executablePath", "git-inter");
		try {
			if (showOutput) {
				this.output.show(true);
			}
			const output = await runGitInter(executable, document.uri.fsPath, arguments_, showOutput ? 0 : 30_000);
			if (output) {
				this.output.appendLine(output);
			}
			void vscode.window.showInformationMessage(`Git Inter: ${successMessage}`);
			await this.inspections.refresh(document);
		} catch (error) {
			this.reportError(executable, document.uri.fsPath, error);
		}
	}

	private reportError(executable: string, configPath: string, error: unknown): void {
		const message = errorMessage(error);
		this.output.appendLine(`$ ${executable} --config ${configPath}`);
		this.output.appendLine(message);
		this.output.show(true);
		void vscode.window.showErrorMessage(`Git Inter: ${message}`, "Show Output").then((action) => {
			if (action === "Show Output") {
				this.output.show(true);
			}
		});
	}
}

function wildcardTarget(path: string): string {
	return path.endsWith("*") ? path : `${path.replace(/[\\/]+$/, "")}/*`;
}

function required(message: string): (value: string) => string | undefined {
	return (value) => value.trim() ? undefined : message;
}

function errorMessage(error: unknown): string {
	if (typeof error === "object" && error !== null) {
		const details = "stderr" in error && typeof error.stderr === "string" ? error.stderr.trim() : "";
		if (details) {
			return details;
		}
		if ("code" in error && error.code === "ENOENT") {
			return "The git-inter executable was not found. Install it or set gitInter.executablePath.";
		}
		if (error instanceof Error) {
			return error.message;
		}
	}
	return String(error);
}
