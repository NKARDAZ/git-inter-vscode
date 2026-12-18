import * as assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as vscode from "vscode";
import { GitInterCodeLensProvider } from "../../configurationCodeLens";
import { RepositoryTreeProvider } from "../../repositoryTree";
import { RepositoryTreeViewProvider } from "../../repositoryTreeView";

suite("Git Inter extension integration", () => {
	let temporaryDirectory: string;
	let document: vscode.TextDocument;

	suiteSetup(async () => {
		const extension = vscode.extensions.getExtension("YallaNkardaz.git-inter");
		assert.ok(extension, "YallaNkardaz.git-inter must be installed in the Extension Host");
		await extension.activate();
		assert.equal(extension.isActive, true);
		temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "git-inter-extension-test-"));
	});

	suiteTeardown(() => {
		fs.rmSync(temporaryDirectory, { recursive: true, force: true });
	});

	setup(async () => {
		const configPath = path.join(temporaryDirectory, ".gitinter");
		fs.writeFileSync(configPath, `[source "graphics"]
  repository = "https://github.com/NKARDAZ/Graphics"
  branch = "shared"

[artifact "graphics"]
  source = "export/projects/git-inter/icons/logo.svg"
  target = "images/*"
  mode = "mixed"
`);
		document = await vscode.workspace.openTextDocument(configPath);
	});

	test("registers language, view, and configuration commands", async () => {
		assert.equal(document.languageId, "gitinter");
		const commands = await vscode.commands.getCommands(true);
		for (const command of [
			"gitInter.addSource",
			"gitInter.addArtifact",
			"gitInter.addSourceOrigin",
			"gitInter.syncAll",
			"gitInter.syncSource",
			"gitInter.repositoryTree.confirm",
		]) {
			assert.ok(commands.includes(command), `${command} is not registered`);
		}
	});

	test("provides base, source, mixed-artifact, and mapping CodeLens actions", () => {
		const lenses = new GitInterCodeLensProvider().provideCodeLenses(document);
		const titles = lenses.map((lens) => lens.command?.title);
		assert.deepEqual(titles, [
			"$(plus) Add source",
			"$(plus) Add artifact",
			"$(sync) Sync All",
			"$(sync) Sync \"graphics\"",
			"$(trash) Remove source \"graphics\"",
			"$(plus) Add source origin",
			"$(trash) Remove artifact \"export/projects/git-inter/icons/logo.svg\"",
		]);
		assert.equal(lenses[3]?.command?.command, "gitInter.syncSource");
		assert.deepEqual(lenses[3]?.command?.arguments?.[1], "graphics");
	});

	test("renders repository files with native icons and independent checkboxes", () => {
		const model = new RepositoryTreeProvider();
		model.setReport({
			schema_version: 1,
			source: "graphics",
			commit: "a".repeat(40),
			entries: [
				{ path: "icons", kind: "directory", mode: "040000", id: "a" },
				{ path: "icons/logo.svg", kind: "file", mode: "100644", id: "b" },
				{ path: "icons/other.png", kind: "file", mode: "100644", id: "c" },
			],
			entry_count: 3,
		}, true);
		const view = new RepositoryTreeViewProvider(model);
		const directory = model.getChildren()[0];
		assert.ok(directory);
		const [svg, png] = model.getChildren(directory);
		assert.ok(svg && png);
		assert.equal(view.getTreeItem(directory).iconPath, vscode.ThemeIcon.Folder);
		assert.equal(view.getTreeItem(svg).iconPath, vscode.ThemeIcon.File);
		assert.equal(view.getTreeItem(svg).resourceUri?.path.endsWith(".svg"), true);
		model.setChecked(directory, true);
		assert.equal(model.isChecked(svg), false);
		assert.equal(model.isChecked(png), false);
		assert.deepEqual(model.selectedPaths, ["icons"]);
	});

	test("single-selection tree behaves as a radio group", () => {
		const model = new RepositoryTreeProvider();
		model.setReport({
			schema_version: 1,
			source: "graphics",
			commit: "a".repeat(40),
			entries: [
				{ path: "a.svg", kind: "file", mode: "100644", id: "a" },
				{ path: "b.svg", kind: "file", mode: "100644", id: "b" },
			],
			entry_count: 2,
		}, false);
		const [first, second] = model.getChildren();
		assert.ok(first && second);
		model.setChecked(first, true);
		model.setChecked(second, true);
		assert.deepEqual(model.selectedPaths, ["b.svg"]);
	});
});
