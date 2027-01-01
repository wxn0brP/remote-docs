import { parseConfig } from "./config";
import { fetchText, reloadCache } from "./fetcher";
import { parseMarkdown } from "./markdown";
import { buildSearchIndex } from "./search";
import { render, render404, renderNav } from "./render";
import { scrollToSection } from "./scroll";
import { state } from "./state";
import { stripMd } from "./utils";

export function hashParts() {
	const h = location.hash;
	if (!h.startsWith("#/"))
		return {
			path: "",
			section: "",
		};
	const [rawPath, section = ""] = h.slice(2).split("#");
	return {
		path: stripMd(rawPath),
		section,
	};
}

export function pathFromHash() {
	return hashParts().path;
}

export function navigate(path: string, section = "") {
	if (!path) return;
	const newHash = "#/" + path + (section ? `#${section}` : "");
	if (location.hash === newHash) return;
	location.hash = newHash;
}

export async function loadPage(path: string, section = "") {
	state.currentPath = path;
	state.loading = true;
	state.error = "";
	state.answers.clear();
	render();
	try {
		const md = await fetchText(state.baseUrl + path + ".md");
		const { html, toc } = parseMarkdown(md, state.baseUrl, path);
		state.html = html;
		state.toc = toc;
		state.loading = false;
	} catch (_e: any) {
		render404(path);
	}
	render();
	if (section) scrollToSection(section);
}

export async function forceReload() {
	reloadCache();
	state.searchIndex = null;
	if (state.localFile) {
		renderLocalFile(state.localFile.name, state.localFile.text);
		return;
	}
	if (state.singleFile) {
		await renderSingleFile(state.configUrl);
		return;
	}
	const text = await fetchText(state.configUrl);
	const config = parseConfig(text, state.config?.repo);
	state.config = config;
	renderNav();
	buildSearchIndex();
	if (state.currentPath) {
		await loadPage(state.currentPath);
	} else {
		state.loading = false;
		render();
	}
}

export function renderMarkdownDoc(md: string, fileName: string) {
	const pagePath = stripMd(fileName);
	const { html, toc } = parseMarkdown(md, state.baseUrl, fileName);
	state.html = html;
	state.toc = toc;
	state.loading = false;

	const mdTitle = md.match(/^\s*#\s+(.+)$/m)?.[1]?.trim();
	const title = mdTitle || pagePath || "Docs";
	state.config = {
		title,
		nav: [
			{
				title,
				path: fileName,
			},
		],
	};
	state.currentPath = pagePath;
	state.answers.clear();
	state.searchIndex = {
		pages: [
			{
				title,
				path: pagePath,
				text: md,
				lower: md.toLowerCase(),
			},
		],
		ready: true,
	};
	renderNav();
	render();
}

export async function renderSingleFile(configUrl: string) {
	const md = await fetchText(configUrl);
	const fileName = configUrl.slice(configUrl.lastIndexOf("/") + 1);
	renderMarkdownDoc(md, fileName);
}

export function renderLocalFile(name: string, text: string) {
	state.localFile = {
		name,
		text,
	};
	state.singleFile = true;
	state.configUrl = "";
	state.baseUrl = new URL(".", location.href).href;
	if (location.hash) location.hash = "";
	renderMarkdownDoc(text, name);
}
