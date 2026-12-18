import * as vscode from "vscode";
import { artifactMappings, parseSections } from "./sectionParser";

export class GitInterCodeLensProvider implements vscode.CodeLensProvider {
	provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
		const lenses = [
			this.actionLens(document, 0, "$(plus) Add source", "gitInter.addSource"),
			this.actionLens(document, 0, "$(plus) Add artifact", "gitInter.addArtifact"),
			this.actionLens(document, 0, "$(sync) Sync All", "gitInter.syncAll"),
		];

		for (const section of parseSections(document.getText())) {
			if (section.kind === "artifact" && section.entries.some((entry) => entry.key === "mode" && entry.value.toLowerCase() === "mixed")) {
				lenses.push(
					this.actionLens(document, section.line, "$(plus) Add source origin", "gitInter.addSourceOrigin", section.line),
				);
			}

			if (section.kind === "source" && section.name !== undefined) {
				lenses.push(
					this.actionLens(
						document,
						section.line,
						`$(sync) Sync \"${section.name}\"`,
						"gitInter.syncSource",
						section.name,
					),
					this.actionLens(
						document,
						section.line,
						`$(trash) Remove source \"${section.name}\"`,
						"gitInter.removeSource",
						section.name,
					),
				);
			}

			for (const mapping of artifactMappings(section)) {
				lenses.push(
					this.actionLens(
						document,
						mapping.line,
						`$(trash) Remove artifact \"${mapping.sourcePath}\"`,
						"gitInter.removeArtifact",
						mapping,
					),
				);
			}
		}

		return lenses;
	}

	private actionLens(
		document: vscode.TextDocument,
		line: number,
		title: string,
		command: string,
		...args: unknown[]
	): vscode.CodeLens {
		const position = new vscode.Position(Math.min(line, document.lineCount - 1), 0);
		return new vscode.CodeLens(new vscode.Range(position, position), {
			title,
			command,
			arguments: [document.uri, ...args],
		});
	}
}
