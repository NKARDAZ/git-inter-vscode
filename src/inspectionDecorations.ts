import * as vscode from "vscode";
import { aggregateStatus, parseInspectReport, statusLabel, type ArtifactInspection, type ArtifactStatus } from "./artifactInspection";
import { runGitInter } from "./cli";
import { parseSections } from "./sectionParser";

interface SectionInspection {
	readonly line: number;
	readonly status: ArtifactStatus;
	readonly artifacts: readonly ArtifactInspection[];
}

export class ArtifactInspectionDecorations implements vscode.Disposable {
	private readonly types = new Map<ArtifactStatus, vscode.TextEditorDecorationType>();
	private readonly generations = new Map<string, number>();
	private readonly pending = new Map<string, Promise<void>>();

	constructor(private readonly output: vscode.OutputChannel) {
		for (const status of ["outdated", "base-unavailable", "unsynchronized", "up-to-date", "unchanged"] as const) {
			this.types.set(status, vscode.window.createTextEditorDecorationType({
				isWholeLine: true,
				backgroundColor: new vscode.ThemeColor(`gitInter.${colorKey(status)}.background`),
				overviewRulerColor: new vscode.ThemeColor(`gitInter.${colorKey(status)}.foreground`),
				overviewRulerLane: vscode.OverviewRulerLane.Right,
			}));
		}
	}

	register(context: vscode.ExtensionContext): void {
		context.subscriptions.push(
			this,
			vscode.workspace.onDidOpenTextDocument((document) => this.scheduleDocument(document)),
			vscode.workspace.onDidSaveTextDocument((document) => this.scheduleDocument(document)),
			vscode.window.onDidChangeVisibleTextEditors((editors) => {
				for (const editor of editors) {
					this.scheduleDocument(editor.document);
				}
			}),
		);
		for (const document of vscode.workspace.textDocuments) {
			this.scheduleDocument(document);
		}
	}

	refresh(document: vscode.TextDocument): Promise<void> {
		return this.scheduleDocument(document);
	}

	private scheduleDocument(document: vscode.TextDocument): Promise<void> {
		const config = configurationPath(document);
		if (!config || document.uri.scheme !== "file") {
			return Promise.resolve();
		}
		const key = config.toString();
		const generation = (this.generations.get(key) ?? 0) + 1;
		this.generations.set(key, generation);
		const previous = this.pending.get(key) ?? Promise.resolve();
		const current = previous.then(() => this.inspect(config, generation));
		this.pending.set(key, current);
		return current;
	}

	private async inspect(config: vscode.Uri, generation: number): Promise<void> {
		const key = config.toString();
		try {
			const document = await vscode.workspace.openTextDocument(config);
			const sources = parseSections(document.getText())
				.filter((section) => section.kind === "source" && section.name !== undefined)
				.map((section) => section.name as string);
			const executable = vscode.workspace.getConfiguration("gitInter", config).get<string>("executablePath", "git-inter");
			const reports = await Promise.all(sources.map(async (source) =>
				parseInspectReport(await runGitInter(executable, config.fsPath, ["inspect", source, "--json"], 0)),
			));
			if (this.generations.get(key) !== generation) {
				return;
			}
			this.apply(document, reports.flatMap((report) => report.artifacts));
		} catch (error) {
			if (this.generations.get(key) === generation) {
				this.clear(config);
				this.output.appendLine(`Inspection failed: ${error instanceof Error ? error.message : String(error)}`);
			}
		}
	}

	private apply(document: vscode.TextDocument, inspections: readonly ArtifactInspection[]): void {
		const sections = parseSections(document.getText()).filter((section) => section.kind === "artifact");
		const bySection = new Map<number, SectionInspection>();
		for (const section of sections) {
			const artifacts = inspections.filter((inspection) =>
				section.entries.some((entry) => entry.key === "source" && entry.line === inspection.line - 1),
			);
			const status = aggregateStatus(artifacts);
			if (status) {
				bySection.set(section.line, { line: section.line, status, artifacts });
			}
		}

		for (const editor of vscode.window.visibleTextEditors.filter((candidate) => candidate.document.uri.toString() === document.uri.toString())) {
			for (const [status, type] of this.types) {
				const decorations = [...bySection.values()]
					.filter((section) => section.status === status)
					.map((section): vscode.DecorationOptions => {
						const range = document.lineAt(section.line).range;
						const changes = section.artifacts.reduce((total, artifact) => total + artifact.changes.length, 0);
						return {
							range,
							hoverMessage: this.hover(section.artifacts),
							renderOptions: {
								after: {
									contentText: `  ${statusLabel(status, changes)}`,
									color: new vscode.ThemeColor(`gitInter.${colorKey(status)}.foreground`),
									fontStyle: "italic",
									margin: "0 0 0 1rem",
								},
							},
						};
					});
				editor.setDecorations(type, decorations);
			}
		}
	}

	private hover(artifacts: readonly ArtifactInspection[]): vscode.MarkdownString {
		const markdown = new vscode.MarkdownString();
		for (const artifact of artifacts) {
			markdown.appendMarkdown(`**${statusLabel(artifact.status).replace(/\$\([^)]+\) /, "")}** \`${artifact.source_path}\` → \`${artifact.target_path}\`  \n`);
			for (const change of artifact.changes) {
				markdown.appendMarkdown(`${change.status} \`${change.path}\`  \n`);
			}
		}
		return markdown;
	}

	private clear(config: vscode.Uri): void {
		for (const editor of vscode.window.visibleTextEditors.filter((candidate) => candidate.document.uri.toString() === config.toString())) {
			for (const type of this.types.values()) {
				editor.setDecorations(type, []);
			}
		}
	}

	dispose(): void {
		for (const type of this.types.values()) {
			type.dispose();
		}
	}
}

function colorKey(status: ArtifactStatus): string {
	return status === "base-unavailable" ? "baseUnavailable" : status;
}

function configurationPath(document: vscode.TextDocument): vscode.Uri | undefined {
	const name = document.uri.path.split("/").pop();
	if (name === ".gitinter") {
		return document.uri;
	}
	if (name === ".gitinter.lock") {
		return document.uri.with({ path: document.uri.path.slice(0, -".lock".length) });
	}
	return undefined;
}
