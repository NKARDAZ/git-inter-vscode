import assert from "node:assert/strict";
import test from "node:test";
import { artifactMappings, parseSections } from "../sectionParser";

test("parses supported sections and preserves subsection names", () => {
	const sections = parseSections(`# comment
[settings]
[source "graphics"]
  repository = "https://example.com/graphics"
[artifact "graphics"]
  source = "icons/logo.svg"
  target = "images/logo.svg"
`);

	assert.deepEqual(sections.map(({ entries: _entries, ...section }) => section), [
		{ kind: "settings", line: 1 },
		{ kind: "source", name: "graphics", line: 2 },
		{ kind: "artifact", name: "graphics", line: 4 },
	]);
});

test("accepts case-insensitive names, escaped quotes, and trailing comments", () => {
	const sections = parseSections(`[SOURCE "team \\\"shared\\\" assets"] ; source
[Artifact "team \\\"shared\\\" assets"] # artifact
`);

	assert.deepEqual(sections.map(({ entries: _entries, ...section }) => section), [
		{ kind: "source", name: 'team "shared" assets', line: 0 },
		{ kind: "artifact", name: 'team "shared" assets', line: 1 },
	]);
});

test("ignores malformed headers and comment-only lines", () => {
	const sections = parseSections(`# [source "commented"]
[source "unterminated]
[unknown "name"]
[source]
[settings "unexpected"]
[artifact "valid"] trailing text
`);

	assert.deepEqual(sections, []);
});

test("creates an exact removal mapping for every source entry", () => {
	const [section] = parseSections(`[artifact "graphics"]
  source = "icons/logo.svg"
  source = icons/* # import all icons
  target = "images/*"
`);
	assert.ok(section);
	assert.deepEqual(artifactMappings(section), [
		{ sourceName: "graphics", sourcePath: "icons/logo.svg", targetPath: "images/*", line: 1 },
		{ sourceName: "graphics", sourcePath: "icons/*", targetPath: "images/*", line: 2 },
	]);
});

test("parses quoted comment characters and escaped values", () => {
	const [section] = parseSections(`[artifact "docs"]
  source = "docs/#guide;intro.md"
  target = "vendor/docs" ; trailing comment
`);
	assert.ok(section);
	assert.deepEqual(artifactMappings(section), [
		{ sourceName: "docs", sourcePath: "docs/#guide;intro.md", targetPath: "vendor/docs", line: 1 },
	]);
});

test("does not create mappings for malformed or incomplete artifacts", () => {
	const sections = parseSections(`[artifact "missing-target"]
  source = "docs"
[artifact "malformed"]
  source = "unterminated
  target = "docs"
`);
	assert.deepEqual(sections.flatMap(artifactMappings), []);
});
