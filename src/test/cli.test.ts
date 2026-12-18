import assert from "node:assert/strict";
import test from "node:test";
import {
	addSourceOriginArguments,
	artifactArguments,
	commonSourceTarget,
	multipleArtifactArguments,
	removeArtifactArguments,
	removeSourceArguments,
	sourceArguments,
	syncArguments,
} from "../cli";

test("passes empty branch and commit positionally when adding a source", () => {
	assert.deepEqual(
		sourceArguments({ name: "graphics", repository: "https://example.com/repo", branch: "", commit: "" }),
		["source", "graphics", "https://example.com/repo", "", ""],
	);
});

test("preserves branch when pinning a commit", () => {
	assert.deepEqual(
		sourceArguments({ name: "core", repository: "../core", branch: "main", commit: "a".repeat(40) }),
		["source", "core", "../core", "main", "a".repeat(40)],
	);
});

test("builds mixed artifact and exact removal commands", () => {
	const mapping = { sourceName: "graphics", sourcePath: "icons/*", targetPath: "images/*", line: 4 };
	assert.deepEqual(
		artifactArguments({ ...mapping, mixed: true }),
		["artifact", "graphics", "icons/*", "images/*", "--mixed"],
	);
	assert.deepEqual(
		removeArtifactArguments(mapping),
		["artifact", "graphics", "icons/*", "images/*", "--remove"],
	);
});

test("derives a multi-source target from the common parent directory", () => {
	assert.equal(commonSourceTarget([
		"export/projects/lampadion/icons/domain/aghwan.svg",
		"export/projects/lampadion/icons/domain/attar.svg",
	]), "export/projects/lampadion/icons/domain/*");
	assert.equal(commonSourceTarget(["README.md", "LICENSE"]), "*");
	assert.equal(commonSourceTarget(["src/a", "src/b"]), "src/*");
	assert.equal(commonSourceTarget(["src/a", "docs/b"]), "*");
});

test("builds a native multiple-source artifact command", () => {
	assert.deepEqual(
		multipleArtifactArguments({
			sourceName: "Core",
			sourcePaths: ["src/a", "src/b", "src/c"],
			targetPath: "vendor/*",
			mixed: true,
		}),
		["artifact", "Core", "-m", "src/a", "src/b", "src/c", "vendor/*", "--mixed"],
	);
});

test("rejects multiple-source mode with fewer than two paths", () => {
	assert.throws(
		() => multipleArtifactArguments({ sourceName: "Core", sourcePaths: ["src/a"], targetPath: "vendor/*", mixed: false }),
		/at least two source paths/,
	);
});

test("builds anchored source insertion with an explicit target", () => {
	assert.deepEqual(
		addSourceOriginArguments({
			sourceName: "Core",
			sourcePath: "src/new",
			anchorSourcePath: "src/existing",
			anchorTargetPath: "vendor/*",
		}),
		["artifact", "Core", "--add-source", "src/new", "src/existing", "vendor/*"],
	);
});

test("builds full and selective sync commands", () => {
	assert.deepEqual(syncArguments(), ["sync"]);
	assert.deepEqual(syncArguments("graphics"), ["sync", "graphics"]);
	assert.deepEqual(syncArguments(undefined, true), ["sync", "--locked"]);
	assert.deepEqual(syncArguments("graphics", true), ["sync", "graphics", "--locked"]);
});

test("builds source removal without repository arguments", () => {
	assert.deepEqual(removeSourceArguments("graphics"), ["source", "graphics", "--remove"]);
});
