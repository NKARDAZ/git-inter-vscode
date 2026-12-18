import * as vscode from "vscode";
import { GitInterConfigurationActions } from "./configurationActions";
import { GitInterCodeLensProvider } from "./configurationCodeLens";
import { ArtifactInspectionDecorations } from "./inspectionDecorations";
import { RepositoryTreeController } from "./repositoryTreeController";
import type { ArtifactMapping } from "./sectionParser";

export function activate(context: vscode.ExtensionContext): void {
	const output = vscode.window.createOutputChannel("Git Inter");
	const repositoryTree = new RepositoryTreeController(output);
	repositoryTree.register(context);
	const inspections = new ArtifactInspectionDecorations(output);
	inspections.register(context);
	const actions = new GitInterConfigurationActions(output, repositoryTree, inspections);
	context.subscriptions.push(
		output,
		vscode.languages.registerCodeLensProvider(
			{ language: "gitinter", scheme: "file" },
			new GitInterCodeLensProvider(),
		),
		vscode.commands.registerCommand("gitInter.addSource", (uri: vscode.Uri) => actions.addSource(uri)),
		vscode.commands.registerCommand("gitInter.addArtifact", (uri: vscode.Uri) => actions.addArtifact(uri)),
		vscode.commands.registerCommand("gitInter.addSourceOrigin", (uri: vscode.Uri, sectionLine: number) =>
			actions.addSourceOrigin(uri, sectionLine),
		),
		vscode.commands.registerCommand("gitInter.syncAll", (uri: vscode.Uri) => actions.sync(uri)),
		vscode.commands.registerCommand("gitInter.syncSource", (uri: vscode.Uri, name: string) =>
			actions.sync(uri, name),
		),
		vscode.commands.registerCommand("gitInter.removeSource", (uri: vscode.Uri, name: string) =>
			actions.removeSource(uri, name),
		),
		vscode.commands.registerCommand("gitInter.removeArtifact", (uri: vscode.Uri, mapping: ArtifactMapping) =>
			actions.removeArtifact(uri, mapping),
		),
	);
}

export function deactivate(): void {}
