import assert from "node:assert/strict";
import test from "node:test";
import { buildRepositoryTree, parseRepositoryTreeReport, RepositoryTreeProvider } from "../repositoryTree";

test("parses the stable git-inter tree JSON schema", () => {
	const report = parseRepositoryTreeReport(JSON.stringify({
		schema_version: 1,
		source: "graphics",
		commit: "a".repeat(40),
		entries: [
			{ path: "icons", kind: "directory", mode: "040000", id: "b".repeat(40) },
			{ path: "icons/logo.svg", kind: "file", mode: "100644", id: "c".repeat(40) },
		],
		entry_count: 2,
	}));
	assert.equal(report.source, "graphics");
	assert.equal(report.entries.length, 2);
});

test("builds a sorted native directory hierarchy", () => {
	const roots = buildRepositoryTree([
		{ path: "z.txt", kind: "file", mode: "100644", id: "a" },
		{ path: "icons/svg/logo.svg", kind: "file", mode: "100644", id: "b" },
		{ path: "icons", kind: "directory", mode: "040000", id: "c" },
		{ path: "icons/svg", kind: "directory", mode: "040000", id: "d" },
		{ path: "README.md", kind: "file", mode: "100644", id: "e" },
	]);
	assert.deepEqual(roots.map((node) => node.name), ["icons", "README.md", "z.txt"]);
	assert.equal(roots[0]?.children[0]?.name, "svg");
	assert.equal(roots[0]?.children[0]?.children[0]?.path, "icons/svg/logo.svg");
	assert.equal(roots[0]?.children[0]?.children[0]?.parent?.path, "icons/svg");
});

test("single-selection mode replaces the previously checked path", () => {
	const provider = new RepositoryTreeProvider();
	provider.setReport({
		schema_version: 1,
		source: "graphics",
		commit: "a".repeat(40),
		entries: [
			{ path: "a.svg", kind: "file", mode: "100644", id: "a" },
			{ path: "b.svg", kind: "file", mode: "100644", id: "b" },
		],
		entry_count: 2,
	}, false);
	const [first, second] = provider.getChildren();
	assert.ok(first && second);
	provider.setChecked(first, true);
	provider.setChecked(second, true);
	assert.deepEqual(provider.selectedPaths, ["b.svg"]);
	provider.setChecked(second, false);
	assert.deepEqual(provider.selectedPaths, []);
});

test("rejects unsupported or malformed tree reports", () => {
	assert.throws(() => parseRepositoryTreeReport('{"schema_version":2}'), /Unsupported/);
	assert.throws(() => parseRepositoryTreeReport(JSON.stringify({
		schema_version: 1,
		source: "graphics",
		commit: "a",
		entries: [{ path: "bad", kind: "unknown", mode: "0", id: "b" }],
	})), /Invalid entry/);
});
