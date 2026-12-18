export type SectionKind = "settings" | "source" | "artifact";

export interface GitInterEntry {
	readonly key: string;
	readonly value: string;
	readonly line: number;
}

export interface GitInterSection {
	readonly kind: SectionKind;
	readonly name?: string;
	readonly line: number;
	readonly entries: readonly GitInterEntry[];
}

export interface ArtifactMapping {
	readonly sourceName: string;
	readonly sourcePath: string;
	readonly targetPath: string;
	readonly line: number;
}

const sectionHeader = /^\s*\[\s*(settings|source|artifact)(?:\s+"((?:\\.|[^"\\])*)")?\s*\]\s*(?:[#;].*)?$/i;
const entryPattern = /^\s*([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.*?)\s*$/;

export function parseSections(text: string): GitInterSection[] {
	const sections: GitInterSection[] = [];
	let current: { kind: SectionKind; name?: string; line: number; entries: GitInterEntry[] } | undefined;

	for (const [line, content] of text.split(/\r?\n/).entries()) {
		const match = sectionHeader.exec(content);
		if (match) {
			const kind = match[1]?.toLowerCase() as SectionKind;
			const name = match[2]?.replace(/\\(.)/g, "$1");
			current = (kind === "settings") === (name !== undefined)
				? undefined
				: { kind, ...(name === undefined ? {} : { name }), line, entries: [] };
			if (current) {
				sections.push(current);
			}
			continue;
		}

		if (/^\s*\[/.test(content)) {
			current = undefined;
			continue;
		}

		const entry = entryPattern.exec(content);
		if (current && entry?.[1] && entry[2] !== undefined) {
			const value = parseValue(entry[2]);
			if (value !== undefined) {
				current.entries.push({ key: entry[1].toLowerCase(), value, line });
			}
		}
	}

	return sections;
}

export function artifactMappings(section: GitInterSection): ArtifactMapping[] {
	if (section.kind !== "artifact" || section.name === undefined) {
		return [];
	}

	const target = section.entries.find((entry) => entry.key === "target")?.value;
	if (target === undefined) {
		return [];
	}

	return section.entries
		.filter((entry) => entry.key === "source")
		.map((entry) => ({
			sourceName: section.name as string,
			sourcePath: entry.value,
			targetPath: target,
			line: entry.line,
		}));
}

function parseValue(raw: string): string | undefined {
	let value = "";
	let keep = 0;
	let quoted = false;
	let escaped = false;

	for (const character of raw) {
		if (escaped) {
			if (!["n", "t", '"', "\\"].includes(character)) {
				return undefined;
			}
			value += character === "n" ? "\n" : character === "t" ? "\t" : character;
			keep = value.length;
			escaped = false;
			continue;
		}

		if (character === "\\") {
			escaped = true;
		} else if (character === '"') {
			quoted = !quoted;
			keep = value.length;
		} else if ((character === "#" || character === ";") && !quoted) {
			break;
		} else {
			value += character;
			if (quoted || !/\s/.test(character)) {
				keep = value.length;
			}
		}
	}

	return escaped || quoted ? undefined : value.slice(0, keep);
}
