import * as vscode from "vscode";
import { runGitInter } from "./cli";
import { parseRepositoryTreeReport, RepositoryTreeProvider, type RepositoryNode } from "./repositoryTree";
import { RepositoryTreeViewProvider } from "./repositoryTreeView";

interface PendingSelection {
	readonly minimum: number;
	readonly resolve: (paths: string[] | undefined) => void;
}

export class RepositoryTreeController {
	private readonly provider = new RepositoryTreeProvider();
	private readonly viewProvider = new RepositoryTreeViewProvider(this.provider);
	private view: vscode.TreeView<RepositoryNode> | undefined;
	private pending: PendingSelection | undefined;
	private active = false;

	constructor(private readonly output: vscode.OutputChannel) {}

	register(context: vscode.ExtensionContext): void {
		this.view = vscode.window.createTreeView("gitInter.repositoryTree", {
			treeDataProvider: this.viewProvider,
			showCollapseAll: true,
			canSelectMany: false,
		});
		context.subscriptions.push(
			this.view,
			this.view.onDidChangeCheckboxState((event) => {
				const [changed] = event.items;
				if (changed) {
					const [node, state] = changed;
					this.provider.setChecked(node, state === vscode.TreeItemCheckboxState.Checked);
					if (!this.provider.multiple) {
						this.viewProvider.refresh();
					}
				}
				void this.updateContext();
			}),
			vscode.commands.registerCommand("gitInter.repositoryTree.confirm", () => this.confirm()),
			vscode.commands.registerCommand("gitInter.repositoryTree.cancel", () => this.finish(undefined)),
			vscode.commands.registerCommand("gitInter.repositoryTree.selectContents", (node: RepositoryNode) => {
				this.finish([`${node.path}/*`]);
			}),
		);
	}

	async selectPaths(
		document: vscode.TextDocument,
		sourceName: string,
		multiple: boolean,
		minimum: number,
	): Promise<string[] | undefined> {
		if (this.active) {
			void vscode.window.showWarningMessage("Git Inter: finish or cancel the current repository selection first.");
			return undefined;
		}

		const executable = vscode.workspace.getConfiguration("gitInter", document.uri).get<string>("executablePath", "git-inter");
		try {
			const report = await vscode.window.withProgress(
				{ location: vscode.ProgressLocation.Notification, title: `Loading repository tree for ${sourceName}…`, cancellable: false },
				async () => parseRepositoryTreeReport(await runGitInter(executable, document.uri.fsPath, ["tree", sourceName, "--json"], 0)),
			);
			this.active = true;
			this.provider.setReport(report, multiple);
			this.viewProvider.refresh();
			await this.updateContext();
			await vscode.commands.executeCommand("workbench.view.extension.gitInter");
			await vscode.commands.executeCommand("gitInter.repositoryTree.focus");
			if (this.view) {
				this.view.title = `Select Paths — ${sourceName}`;
				this.view.description = multiple ? "Check paths, then confirm" : "Check one path, then confirm";
				this.view.message = "Use the check button above to confirm; × cancels.";
			}
			return await new Promise<string[] | undefined>((resolve) => {
				this.pending = { minimum, resolve };
			});
		} catch (error) {
			this.active = false;
			this.provider.clear();
			this.viewProvider.refresh();
			await this.updateContext();
			this.output.appendLine(error instanceof Error ? error.message : String(error));
			void vscode.window.showErrorMessage(`Git Inter: ${error instanceof Error ? error.message : String(error)}`);
			return undefined;
		}
	}

	private confirm(): void {
		if (!this.pending) {
			return;
		}
		const paths = this.provider.selectedPaths;
		if (paths.length < this.pending.minimum) {
			void vscode.window.showWarningMessage(`Git Inter: select at least ${this.pending.minimum} source path(s).`);
			return;
		}
		this.finish(paths);
	}

	private finish(paths: string[] | undefined): void {
		const pending = this.pending;
		this.pending = undefined;
		this.active = false;
		this.provider.clear();
		this.viewProvider.refresh();
		if (this.view) {
			this.view.message = "";
		}
		void this.updateContext();
		pending?.resolve(paths);
	}

	private async updateContext(): Promise<void> {
		await vscode.commands.executeCommand("setContext", "gitInter.repositoryTree.active", this.active);
		await vscode.commands.executeCommand("setContext", "gitInter.repositoryTree.hasSelection", this.provider.selectedPaths.length > 0);
	}
}
