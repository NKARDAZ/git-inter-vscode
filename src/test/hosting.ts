import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import test from "node:test";
import { multipleArtifactArguments, runGitInter, sourceArguments } from "../cli";
import { parseRepositoryTreeReport } from "../repositoryTree";

interface HostingCase {
	readonly service: string;
	readonly repository: string;
	readonly sourcePaths: readonly string[];
}

const cases: readonly HostingCase[] = [
	{
		service: "Codeberg",
		repository: "https://codeberg.org/Codeberg/Documentation.git",
		sourcePaths: ["README.md", "LICENSE.md"],
	},
	{
		service: "GitLab",
		repository: "https://gitlab.com/gitlab-org/gitlab-foss.git",
		sourcePaths: ["README.md", "LICENSE"],
	},
	{
		service: "Bitbucket",
		repository: "https://bitbucket.org/atlassian/localstack.git",
		sourcePaths: ["README.md", "LICENSE.txt"],
	},
	{
		service: "Gitea",
		repository: "https://gitea.com/gitea/tea.git",
		sourcePaths: ["README.md", "LICENSE"],
	},
];

for (const hosting of cases) {
	test(`${hosting.service}: tree inspection and multi-source synchronization`, { timeout: 180_000 }, async () => {
		const root = fs.mkdtempSync(path.join(os.tmpdir(), `git-inter-${hosting.service.toLowerCase()}-`));
		const config = path.join(root, ".gitinter");
		const executable = process.env.GIT_INTER_EXECUTABLE ?? "git-inter";
		try {
			await runGitInter(executable, config, sourceArguments({
				name: "upstream",
				repository: hosting.repository,
				branch: "",
				commit: "",
			}), 0);
			const report = parseRepositoryTreeReport(await runGitInter(executable, config, ["tree", "upstream", "--json"], 0));
			const paths = new Set(report.entries.map((entry) => entry.path));
			for (const sourcePath of hosting.sourcePaths) {
				assert.ok(paths.has(sourcePath), `${sourcePath} is missing from ${hosting.service} tree`);
			}
			await runGitInter(executable, config, multipleArtifactArguments({
				sourceName: "upstream",
				sourcePaths: hosting.sourcePaths,
				targetPath: "vendor/*",
				mixed: true,
			}));
			await runGitInter(executable, config, ["sync"], 0);
			for (const sourcePath of hosting.sourcePaths) {
				assert.ok(fs.statSync(path.join(root, "vendor", sourcePath)).isFile());
			}
			console.log(`${hosting.service}: ${report.entry_count} tree entries; synchronized ${hosting.sourcePaths.join(", ")}`);
		} finally {
			fs.rmSync(root, { recursive: true, force: true });
		}
	});
}
