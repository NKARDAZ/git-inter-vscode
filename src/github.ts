import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export interface GitHubRepository {
	readonly nameWithOwner: string;
	readonly url: string;
	readonly description: string;
	readonly isPrivate: boolean;
	readonly updatedAt: string;
}

export async function gitHubLogin(): Promise<string> {
	return (await runGh(["api", "user", "--jq", ".login"])).trim();
}

export async function gitHubOrganizations(): Promise<string[]> {
	const output = await runGh(["org", "list", "--limit", "100"]);
	return output.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export async function gitHubRepositories(owner?: string): Promise<GitHubRepository[]> {
	const output = await runGh([
		"repo",
		"list",
		...(owner ? [owner] : []),
		"--limit",
		"1000",
		"--json",
		"nameWithOwner,url,description,isPrivate,updatedAt",
	]);
	const repositories: unknown = JSON.parse(output);
	if (!Array.isArray(repositories)) {
		throw new Error("Unexpected gh repo list response.");
	}
	return repositories.map((repository): GitHubRepository => {
		if (typeof repository !== "object" || repository === null ||
			!("nameWithOwner" in repository) || typeof repository.nameWithOwner !== "string" ||
			!("url" in repository) || typeof repository.url !== "string") {
			throw new Error("Invalid repository in gh repo list response.");
		}
		return {
			nameWithOwner: repository.nameWithOwner,
			url: repository.url,
			description: "description" in repository && typeof repository.description === "string" ? repository.description : "",
			isPrivate: "isPrivate" in repository && repository.isPrivate === true,
			updatedAt: "updatedAt" in repository && typeof repository.updatedAt === "string" ? repository.updatedAt : "",
		};
	});
}

export function repositorySourceName(nameWithOwner: string): string {
	return nameWithOwner.split("/").pop() ?? nameWithOwner;
}

async function runGh(arguments_: readonly string[]): Promise<string> {
	try {
		const { stdout } = await execFileAsync("gh", arguments_, {
			windowsHide: true,
			encoding: "utf8",
			maxBuffer: 16 * 1024 * 1024,
			timeout: 30_000,
		});
		return stdout;
	} catch (error) {
		if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
			throw new Error("GitHub CLI (gh) is required for Browse GitHub. Install it and run gh auth login.");
		}
		if (typeof error === "object" && error !== null && "stderr" in error && typeof error.stderr === "string" && error.stderr.trim()) {
			throw new Error(error.stderr.trim());
		}
		throw error;
	}
}
