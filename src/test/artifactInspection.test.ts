import assert from "node:assert/strict";
import test from "node:test";
import { aggregateStatus, parseInspectReport, statusLabel } from "../artifactInspection";

test("parses inspect JSON and aggregates section status by severity", () => {
	const report = parseInspectReport(JSON.stringify({
		schema_version: 1,
		source: "graphics",
		revision: "shared",
		resolved_commit: "a".repeat(40),
		locked_commit: "b".repeat(40),
		artifacts: [
			{ source_path: "a", target_path: "out/*", line: 5, base_commit: "b".repeat(40), status: "unchanged", changes: [] },
			{ source_path: "b", target_path: "out/*", line: 6, base_commit: "b".repeat(40), status: "outdated", changes: [
				{ path: "b", status: "M", old_mode: "100644", new_mode: "100644", old_id: "b", new_id: "a" },
			] },
		],
	}));
	assert.equal(aggregateStatus(report.artifacts), "outdated");
	assert.equal(statusLabel("outdated", 1), "⚠ Outdated · 1 changed");
});

test("rejects malformed inspection reports", () => {
	assert.throws(() => parseInspectReport('{"schema_version":2}'), /Unsupported/);
	assert.throws(() => parseInspectReport(JSON.stringify({
		schema_version: 1,
		source: "graphics",
		revision: "shared",
		resolved_commit: "a",
		locked_commit: null,
		artifacts: [{ source_path: "a", target_path: "b", line: 0, base_commit: null, status: "unknown", changes: [] }],
	})), /Invalid artifact/);
});
