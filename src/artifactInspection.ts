export type ArtifactStatus = "unsynchronized" | "up-to-date" | "unchanged" | "outdated" | "base-unavailable";

export interface ArtifactInspection {
	readonly source_path: string;
	readonly target_path: string;
	readonly line: number;
	readonly base_commit: string | null;
	readonly status: ArtifactStatus;
	readonly changes: readonly {
		readonly path: string;
		readonly status: string;
		readonly old_mode: string;
		readonly new_mode: string;
		readonly old_id: string;
		readonly new_id: string;
	}[];
}

export interface InspectReport {
	readonly schema_version: number;
	readonly source: string;
	readonly revision: string;
	readonly resolved_commit: string;
	readonly locked_commit: string | null;
	readonly artifacts: readonly ArtifactInspection[];
}

const statuses: readonly ArtifactStatus[] = ["unsynchronized", "up-to-date", "unchanged", "outdated", "base-unavailable"];

export function parseInspectReport(text: string): InspectReport {
	const report: unknown = JSON.parse(text);
	if (!isRecord(report) || report.schema_version !== 1 || typeof report.source !== "string" ||
		typeof report.revision !== "string" || typeof report.resolved_commit !== "string" ||
		!(typeof report.locked_commit === "string" || report.locked_commit === null) || !Array.isArray(report.artifacts)) {
		throw new Error("Unsupported git-inter inspect JSON document.");
	}
	return {
		schema_version: 1,
		source: report.source,
		revision: report.revision,
		resolved_commit: report.resolved_commit,
		locked_commit: report.locked_commit,
		artifacts: report.artifacts.map((artifact): ArtifactInspection => {
			if (!isRecord(artifact) || typeof artifact.source_path !== "string" || typeof artifact.target_path !== "string" ||
				typeof artifact.line !== "number" || !Number.isInteger(artifact.line) || artifact.line < 1 ||
				!(typeof artifact.base_commit === "string" || artifact.base_commit === null) ||
				!statuses.includes(artifact.status as ArtifactStatus) || !Array.isArray(artifact.changes)) {
				throw new Error("Invalid artifact in git-inter inspect JSON document.");
			}
			return {
				source_path: artifact.source_path,
				target_path: artifact.target_path,
				line: artifact.line,
				base_commit: artifact.base_commit,
				status: artifact.status as ArtifactStatus,
				changes: artifact.changes.map((change) => {
					if (!isRecord(change) || typeof change.path !== "string" || typeof change.status !== "string" ||
						typeof change.old_mode !== "string" || typeof change.new_mode !== "string" ||
						typeof change.old_id !== "string" || typeof change.new_id !== "string") {
						throw new Error("Invalid change in git-inter inspect JSON document.");
					}
					return {
						path: change.path,
						status: change.status,
						old_mode: change.old_mode,
						new_mode: change.new_mode,
						old_id: change.old_id,
						new_id: change.new_id,
					};
				}),
			};
		}),
	};
}

export function aggregateStatus(artifacts: readonly ArtifactInspection[]): ArtifactStatus | undefined {
	const priority: readonly ArtifactStatus[] = ["outdated", "base-unavailable", "unsynchronized", "up-to-date", "unchanged"];
	return priority.find((status) => artifacts.some((artifact) => artifact.status === status));
}

export function statusLabel(status: ArtifactStatus, changes = 0): string {
	switch (status) {
		case "outdated": return `⚠ Outdated${changes ? ` · ${changes} changed` : ""}`;
		case "base-unavailable": return "✖ Base unavailable";
		case "unsynchronized": return "○ Not synchronized";
		case "up-to-date": return "✓ Up to date";
		case "unchanged": return "✓ Unchanged upstream";
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null;
}
