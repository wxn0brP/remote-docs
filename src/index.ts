import { findPage, flattenPages, parseConfig, resolveConfig } from "./config";
import { fetchText } from "./fetcher";
import "./keyboard";
import { render, renderNav } from "./render";
import { buildSearchIndex } from "./search";
import { initLocalFile, showOpenPrompt } from "./local";
import { hashParts, loadPage, renderSingleFile } from "./router";
import "./scroll";
import { scrollToSection } from "./scroll";
import { state } from "./state";
import { closeNavDrawer } from "./ui";
import { stripMd } from "./utils";

initLocalFile();

try {
	const resolved = resolveConfig(new URLSearchParams(location.search));
	const { configUrl, baseUrl, repoUrl, singleFile } = resolved;
	state.baseUrl = baseUrl;
	state.configUrl = configUrl;
	state.email = new URLSearchParams(location.search).get("em") ?? "";

	window.addEventListener("hashchange", () => {
		const { path, section } = hashParts();
		if (state.singleFile) {
			if (section) scrollToSection(section);
			return;
		}
		if (!path) return;
		closeNavDrawer();
		if (path === state.currentPath) {
			if (section) scrollToSection(section);
			return;
		}
		void loadPage(path, section);
	});

	if (singleFile) {
		state.singleFile = true;
		state.configUrl = configUrl;
		await renderSingleFile(configUrl);
	} else {
		const text = await fetchText(configUrl);
		const config = parseConfig(text, repoUrl);
		state.config = config;
		renderNav();
		render();
		buildSearchIndex();

		const { path: fromHash, section } = hashParts();
		const first = stripMd(flattenPages(config.nav)[0]?.path ?? "");
		const target =
			fromHash && findPage(config.nav, fromHash) ? fromHash : first;
		if (!location.hash && target) {
			location.hash = "#/" + target;
		} else if (target) {
			await loadPage(target, fromHash === target ? section : "");
		} else {
			state.loading = false;
			render();
		}
	}
} catch (e: any) {
	showOpenPrompt(e?.message ?? String(e));
}
