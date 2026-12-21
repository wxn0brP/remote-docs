#!/usr/bin/env bun

import { watch } from "fs";
import { readFile, readdir, writeFile } from "fs/promises";
import { join, relative, resolve, sep } from "path";
import { stripMd } from "./utils";

type Entry =
	| {
			type: "section";
			title: string;
	  }
	| {
			type: "page";
			title: string;
			path: string;
	  };

interface Existing {
	title: string;
	entries: Entry[];
}

function genTitle(s: string) {
	return s
		.replace(/\.(md|txt)$/i, "")
		.replace(/^\d+[-_. ]+/, "")
		.replace(/[-_]+/g, " ")
		.replace(/\b\w/g, c => c.toUpperCase())
		.trim();
}

function compare(a: string, b: string) {
	const an = /^(\d+)/.exec(a);
	const bn = /^(\d+)/.exec(b);
	if (an && bn) {
		const diff = Number(an[1]) - Number(bn[1]);
		if (diff) return diff;
	} else if (an) return -1;
	else if (bn) return 1;
	return a.localeCompare(b);
}

function isIgnored(rel: string, patterns: string[]) {
	const path = rel.split(sep).join("/");
	for (const raw of patterns) {
		const p = raw.replace(/^\/+|\/+$/g, "");
		if (!p) continue;
		if (p.includes("*")) {
			const re = p
				.split("*")
				.map(s => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
				.join(".*");
			if (
				new RegExp(`^${re}$`).test(path) ||
				new RegExp(`(^|/)${re}$`).test(path)
			)
				return true;
		} else if (path === p || path.startsWith(`${p}/`) || path.endsWith(`/${p}`))
			return true;
	}
	return false;
}

async function walk(dir: string, root: string, patterns: string[]) {
	const sections = new Map<string, string[]>();
	const roots: string[] = [];

	const entries = await readdir(dir, {
		withFileTypes: true,
	});
	for (const e of entries) {
		const full = join(dir, e.name);
		const rel = relative(root, full).split(sep).join("/");
		if (isIgnored(rel, patterns)) continue;
		if (e.isDirectory()) {
			const sub = await walk(full, root, patterns);
			for (const [k, v] of sub.sections) sections.set(k, v);
			for (const r of sub.roots) roots.push(r);
		} else if (
			e.isFile() &&
			e.name.endsWith(".md") &&
			e.name !== "remote-docs.txt"
		) {
			const parts = rel.split("/");
			if (parts.length === 1) {
				roots.push(parts[0]);
			} else {
				const section = parts[0];
				const file = parts.slice(1).join("/");
				if (!sections.has(section)) sections.set(section, []);
				sections.get(section)!.push(`${section}/${file}`);
			}
		}
	}
	return {
		sections,
		roots,
	};
}

function parseExisting(text: string): Existing | null {
	const lines = text
		.split(/\r?\n/)
		.map(l => l.trim())
		.filter(l => l && !l.startsWith("//"));
	if (!lines.length) return null;

	const entries: Entry[] = [];
	for (const line of lines.slice(1)) {
		if (line.startsWith("#")) {
			entries.push({
				type: "section",
				title: line.slice(1).trim(),
			});
			continue;
		}
		const idx = line.indexOf("|");
		if (idx < 0) continue;
		const title = line.slice(0, idx).trim();
		let path = line.slice(idx + 1).trim();
		if (!path) continue;
		if (!path.endsWith(".md")) path += ".md";
		entries.push({
			type: "page",
			title,
			path: stripMd(path),
		});
	}
	return {
		title: lines[0],
		entries,
	};
}

function pageEntry(path: string): Entry {
	return {
		type: "page",
		title: genTitle(path.split("/").pop() ?? path),
		path,
	};
}

function freshEntries(sections: Map<string, string[]>, roots: string[]) {
	const entries: Entry[] = [];
	for (const f of roots.sort(compare)) entries.push(pageEntry(stripMd(f)));
	for (const [sec, files] of [
		...sections.entries(),
	].sort((a, b) => compare(a[0], b[0]))) {
		entries.push({
			type: "section",
			title: genTitle(sec),
		});
		for (const f of files.sort(compare)) entries.push(pageEntry(stripMd(f)));
	}
	return entries;
}

function reconcile(
	existing: Existing,
	sections: Map<string, string[]>,
	roots: string[],
): Entry[] {
	const available = new Set([
		...roots.map(stripMd),
		...[
			...sections.values(),
		]
			.flat()
			.map(stripMd),
	]);
	const seen = new Set<string>();
	const kept: Entry[] = [];

	for (const entry of existing.entries) {
		if (entry.type === "section") {
			kept.push(entry);
			continue;
		}
		if (!available.has(entry.path) || seen.has(entry.path)) continue;
		seen.add(entry.path);
		kept.push(entry);
	}

	const entries: Entry[] = [];
	for (let i = 0; i < kept.length; i++) {
		const entry = kept[i];
		if (entry.type === "section") {
			let hasPage = false;
			for (let j = i + 1; j < kept.length && kept[j].type !== "section"; j++)
				hasPage = true;
			if (!hasPage) continue;
		}
		entries.push(entry);
	}

	const firstSection = entries.findIndex(e => e.type === "section");
	const rootInsertAt = firstSection < 0 ? entries.length : firstSection;
	const newRoots = roots
		.map(stripMd)
		.filter(p => !seen.has(p))
		.sort(compare);
	if (newRoots.length) {
		entries.splice(
			rootInsertAt,
			0,
			...newRoots.map(path => ({
				type: "page" as const,
				title: genTitle(path),
				path,
			})),
		);
		for (const p of newRoots) seen.add(p);
	}

	for (const [sec, files] of [
		...sections.entries(),
	].sort((a, b) => compare(a[0], b[0]))) {
		const newFiles = files
			.map(stripMd)
			.filter(p => !seen.has(p))
			.sort(compare);
		if (!newFiles.length) continue;

		let headerIndex = entries.findIndex(
			e => e.type === "section" && e.title === genTitle(sec),
		);
		if (headerIndex < 0) {
			for (let i = 0; i < entries.length; i++) {
				if (entries[i].type !== "section") continue;
				for (
					let j = i + 1;
					j < entries.length && entries[j].type !== "section";
					j++
				) {
					const candidate = entries[j];
					if (
						candidate.type === "page" &&
						candidate.path.startsWith(`${sec}/`)
					) {
						headerIndex = i;
						break;
					}
				}
				if (headerIndex >= 0) break;
			}
		}
		if (headerIndex < 0) {
			entries.push({
				type: "section",
				title: genTitle(sec),
			});
			headerIndex = entries.length - 1;
		}

		let insertAt = headerIndex + 1;
		while (insertAt < entries.length && entries[insertAt].type !== "section")
			insertAt++;
		entries.splice(insertAt, 0, ...newFiles.map(pageEntry));
		for (const p of newFiles) seen.add(p);
	}

	return entries;
}

function renderLines(title: string, entries: Entry[]) {
	const lines: string[] = [
		title,
	];
	let hadPage = false;
	for (const entry of entries) {
		if (entry.type === "section") {
			if (hadPage) lines.push("");
			hadPage = false;
			lines.push(`# ${entry.title}`);
		} else {
			lines.push(`${entry.title} | ${entry.path}`);
			hadPage = true;
		}
	}
	return (
		lines
			.join("\n")
			.replace(/\n{3,}/g, "\n\n")
			.trimEnd() + "\n"
	);
}

export async function generate(
	dir: string,
	out: string,
	title?: string,
	patterns: string[] = [],
) {
	const absDir = dir.startsWith("/") ? dir : join(process.cwd(), dir);
	const absOut = out.startsWith("/") ? out : join(process.cwd(), out);

	let existing: Existing | null = null;
	try {
		existing = parseExisting(await readFile(absOut, "utf8"));
	} catch {}

	const siteTitle =
		title ??
		existing?.title ??
		genTitle(resolve(dir).split("/").pop() ?? "docs");
	const { sections, roots } = await walk(absDir, absDir, patterns);
	const entries = existing
		? reconcile(existing, sections, roots)
		: freshEntries(sections, roots);

	await writeFile(absOut, renderLines(siteTitle, entries), "utf8");
	console.log(`wrote ${absOut}`);
	return {
		absDir,
		absOut,
	};
}

if (import.meta.main) {
	const args = process.argv.slice(2);
	const watchMode = args.includes("--watch");
	const ignore: string[] = [];
	const positional: string[] = [];
	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === "--watch") continue;
		if (arg === "--ignore") {
			const value = args[++i];
			if (value) ignore.push(value);
			continue;
		}
		positional.push(arg);
	}

	const dir = positional[0] ?? ".";
	const out = positional[2] ?? "remote-docs.txt";
	const title = positional[1];
	const absDir = dir.startsWith("/") ? dir : join(process.cwd(), dir);

	try {
		const content = await readFile(join(absDir, ".docsignore"), "utf8");
		ignore.push(
			...content
				.split(/\r?\n/)
				.map(l => l.trim())
				.filter(l => l && !l.startsWith("#")),
		);
	} catch {}

	const { absOut } = await generate(dir, out, title, ignore);

	if (watchMode) {
		let timer: ReturnType<typeof setTimeout> | null = null;
		watch(
			absDir,
			{
				recursive: true,
			},
			(_event, filename) => {
				if (filename && resolve(absDir, filename) === absOut) return;
				if (timer) clearTimeout(timer);
				timer = setTimeout(() => {
					void generate(dir, out, title, ignore).catch(e => console.error(e));
				}, 150);
			},
		);
		console.log(`watching ${absDir}`);
	}
}
