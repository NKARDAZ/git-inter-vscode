import assert from "node:assert/strict";
import test from "node:test";
import { repositorySourceName } from "../github";

test("uses the repository name as the suggested source name", () => {
	assert.equal(repositorySourceName("NKARDAZ/Graphics"), "Graphics");
	assert.equal(repositorySourceName("owner/nested.repository"), "nested.repository");
	assert.equal(repositorySourceName("repository"), "repository");
});
