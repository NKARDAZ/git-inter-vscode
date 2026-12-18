export type RepositoryEntryKind = "directory" | "file" | "symlink" | "submodule";

export interface RepositoryTreeEntry {
	readonly path: string;
	readonly kind: RepositoryEntryKind;
	readonly mode: string;
	readonly id: string;
}

export interface RepositoryTreeReport {
	readonly schema_version: number;
	readonly source: string;
	readonly commit: string;
	readonly entries: readonly RepositoryTreeEntry[];
	readonly entry_count: number;
}

export class RepositoryNode {
	readonly children: RepositoryNode[] = [];
	parent: RepositoryNode | undefined;

	constructor(
		readonly name: string,
		readonly path: string,
		readonly kind: RepositoryEntryKind,
	) {}

	get selectable(): boolean {
		return this.kind !== "submodule";
	}
}

export function buildRepositoryTree(entries: readonly RepositoryTreeEntry[]): RepositoryNode[] {
	const root: RepositoryNode[] = [];
	const directories = new Map<string, RepositoryNode>();

	for (const entry of entries) {
		const segments = entry.path.split("/");
		let siblings = root;
		let parent: RepositoryNode | undefined;
		let path = "";

		for (const [index, name] of segments.entries()) {
			path = path ? `${path}/${name}` : name;
			const isLast = index === segments.length - 1;
			let node = directories.get(path);
			if (!node) {
				const kind = isLast ? entry.kind : "directory";
				node = new RepositoryNode(name, path, kind);
				node.parent = parent;
				siblings.push(node);
				if (kind === "directory") {
					directories.set(path, node);
				}
			}
			if (!isLast) {
				siblings = node.children;
				parent = node;
			}
		}
	}

	const sort = (nodes: RepositoryNode[]): void => {
		nodes.sort((left, right) => {
			const directoryOrder = Number(right.kind === "directory") - Number(left.kind === "directory");
			return directoryOrder || left.name.localeCompare(right.name);
		});
		for (const node of nodes) {
			sort(node.children);
		}
	};
	sort(root);
	return root;
}

export function parseRepositoryTreeReport(text: string): RepositoryTreeReport {
	const report: unknown = JSON.parse(text);
	if (!isRecord(report) || report.schema_version !== 1 || typeof report.source !== "string" ||
		typeof report.commit !== "string" || !Array.isArray(report.entries)) {
		throw new Error("Unsupported git-inter tree JSON document.");
	}

	const entries = report.entries.map((entry): RepositoryTreeEntry => {
		if (!isRecord(entry) || typeof entry.path !== "string" || !entry.path ||
			!["directory", "file", "symlink", "submodule"].includes(String(entry.kind)) ||
			typeof entry.mode !== "string" || typeof entry.id !== "string") {
			throw new Error("Invalid entry in git-inter tree JSON document.");
		}
		return {
			path: entry.path,
			kind: entry.kind as RepositoryEntryKind,
			mode: entry.mode,
			id: entry.id,
		};
	});
	return {
		schema_version: 1,
		source: report.source,
		commit: report.commit,
		entries,
		entry_count: entries.length,
	};
}

export class RepositoryTreeProvider {
	private roots: RepositoryNode[] = [];
	private readonly checked = new Set<string>();
	multiple = true;

	get selectedPaths(): string[] {
		return [...this.checked].sort();
	}

	setReport(report: RepositoryTreeReport, multiple: boolean): void {
		this.roots = buildRepositoryTree(report.entries);
		this.checked.clear();
		this.multiple = multiple;
	}

	clear(): void {
		this.roots = [];
		this.checked.clear();
	}

	getChildren(node?: RepositoryNode): RepositoryNode[] {
		return node ? node.children : this.roots;
	}

	getParent(node: RepositoryNode): RepositoryNode | undefined {
		return node.parent;
	}

	isChecked(node: RepositoryNode): boolean {
		return this.checked.has(node.path);
	}

	setChecked(node: RepositoryNode, checked: boolean): void {
		if (!node.selectable) {
			return;
		}
		if (!this.multiple) {
			this.checked.clear();
		}
		if (checked) {
			this.checked.add(node.path);
		} else {
			this.checked.delete(node.path);
		}
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
