import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { ArtifactMapping } from "./sectionParser";

const execFileAsync = promisify(execFile);

export interface SourceInput {
	readonly name: string;
	readonly repository: string;
	readonly branch: string;
	readonly commit: string;
}

export interface ArtifactInput extends ArtifactMapping {
	readonly mixed: boolean;
}

export interface MultipleArtifactInput {
	readonly sourceName: string;
	readonly sourcePaths: readonly string[];
	readonly targetPath: string;
	readonly mixed: boolean;
}

export interface AddSourceOriginInput {
	readonly sourceName: string;
	readonly sourcePath: string;
	readonly anchorSourcePath: string;
	readonly anchorTargetPath: string;
}

export function sourceArguments(input: SourceInput): string[] {
	return ["source", input.name, input.repository, input.branch, input.commit];
}

export function artifactArguments(input: ArtifactInput): string[] {
	return [
		"artifact",
		input.sourceName,
		input.sourcePath,
		input.targetPath,
		...(input.mixed ? ["--mixed"] : []),
	];
}

export function commonSourceTarget(sourcePaths: readonly string[]): string {
	if (sourcePaths.length === 0) {
		return "*";
	}
	const pathSegments = sourcePaths.map((path) => path.replace(/\/\*$/, "").split("/").filter(Boolean));
	const first = pathSegments[0] ?? [];
	let commonLength = first.length;
	for (const segments of pathSegments.slice(1)) {
		commonLength = Math.min(commonLength, segments.length);
		for (let index = 0; index < commonLength; index++) {
			if (first[index] !== segments[index]) {
				commonLength = index;
				break;
			}
		}
	}
	const common = first.slice(0, commonLength).join("/");
	return common ? `${common}/*` : "*";
}

export function multipleArtifactArguments(input: MultipleArtifactInput): string[] {
	if (input.sourcePaths.length < 2) {
		throw new Error("Multiple-source artifacts require at least two source paths.");
	}
	return [
		"artifact",
		input.sourceName,
		"-m",
		...input.sourcePaths,
		input.targetPath,
		...(input.mixed ? ["--mixed"] : []),
	];
}

export function addSourceOriginArguments(input: AddSourceOriginInput): string[] {
	return [
		"artifact",
		input.sourceName,
		"--add-source",
		input.sourcePath,
		input.anchorSourcePath,
		input.anchorTargetPath,
	];
}

export function syncArguments(sourceName?: string, locked = false): string[] {
	return ["sync", ...(sourceName === undefined ? [] : [sourceName]), ...(locked ? ["--locked"] : [])];
}

export function removeSourceArguments(name: string): string[] {
	return ["source", name, "--remove"];
}

export function removeArtifactArguments(mapping: ArtifactMapping): string[] {
	return ["artifact", mapping.sourceName, mapping.sourcePath, mapping.targetPath, "--remove"];
}

export async function runGitInter(
	executable: string,
	configPath: string,
	arguments_: readonly string[],
	timeout = 30_000,
): Promise<string> {
	const { stdout, stderr } = await execFileAsync(
		executable,
		["--config", configPath, ...arguments_],
		{
			windowsHide: true,
			encoding: "utf8",
			maxBuffer: 64 * 1024 * 1024,
			timeout,
		},
	);
	return [stdout, stderr].filter(Boolean).join("\n").trim();
}
