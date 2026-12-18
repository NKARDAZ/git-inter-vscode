import * as vscode from "vscode";
import type { RepositoryNode, RepositoryTreeProvider } from "./repositoryTree";

export class RepositoryTreeViewProvider implements vscode.TreeDataProvider<RepositoryNode> {
	private readonly changeEmitter = new vscode.EventEmitter<RepositoryNode | undefined>();
	readonly onDidChangeTreeData = this.changeEmitter.event;

	constructor(readonly model: RepositoryTreeProvider) {}

	refresh(): void {
		this.changeEmitter.fire(undefined);
	}

	getTreeItem(node: RepositoryNode): vscode.TreeItem {
		const item = new vscode.TreeItem(
			node.name,
			node.kind === "directory" ? vscode.TreeItemCollapsibleState.Collapsed : vscode.TreeItemCollapsibleState.None,
		);
		item.id = `gitInter.repository:${node.path}`;
		item.resourceUri = vscode.Uri.file(`/${node.path}`);
		item.iconPath = node.kind === "directory" ? vscode.ThemeIcon.Folder : vscode.ThemeIcon.File;
		item.tooltip = node.kind === "submodule" ? `${node.path}\nSubmodules cannot be synchronized.` : node.path;
		if (node.kind === "symlink" || node.kind === "submodule") {
			item.description = node.kind;
		}
		item.contextValue = node.kind;
		if (node.selectable) {
			item.checkboxState = this.model.isChecked(node)
				? vscode.TreeItemCheckboxState.Checked
				: vscode.TreeItemCheckboxState.Unchecked;
		}
		return item;
	}

	getChildren(node?: RepositoryNode): RepositoryNode[] {
		return this.model.getChildren(node);
	}

	getParent(node: RepositoryNode): RepositoryNode | undefined {
		return this.model.getParent(node);
	}
}
