import { flattenPages } from "./config";
import { $ } from "./dom";
import { fetchText } from "./fetcher";
import { state } from "./state";
import type { SearchPage } from "./state";
import { esc, stripMd } from "./utils";

const overlay = $("search-overlay");
const input = $<HTMLInputElement>("search-input");
const results = $("search-results");
const status = $("search-status");

let selected = 0;
let shown: SearchPage[] = [];

export function isSearchOpen() {
	return overlay?.classList.contains("open") ?? false;
}

export function openSearch() {
	if (!overlay) return;
	overlay.classList.add("open");
	if (input) {
		input.value = "";
		input.focus();
	}
	selected = 0;
	renderResults();
}

export function closeSearch() {
	overlay?.classList.remove("open");
}

export function buildSearchIndex() {
	if (!state.config) return;
	const pages = flattenPages(state.config.nav).map(p => ({
		title: p.title,
		path: stripMd(p.path),
		text: "",
		lower: "",
	}));
	const index = {
		pages,
		ready: false,
	};
	state.searchIndex = index;

	let next = 0;
	const worker = async () => {
		while (next < pages.length) {
			const page = pages[next++];
			try {
				const text = await fetchText(state.baseUrl + page.path + ".md");
				page.text = text;
				page.lower = text.toLowerCase();
			} catch {
				/* page unavailable, title still searchable */
			}
		}
	};

	void Promise.all(
		Array.from(
			{
				length: Math.min(6, Math.max(1, pages.length)),
			},
			worker,
		),
	).then(() => {
		if (state.searchIndex !== index) return;
		index.ready = true;
		if (isSearchOpen()) renderResults();
	});
}

function snippet(page: SearchPage, query: string, pos: number) {
	if (pos < 0) return "";
	const start = Math.max(0, pos - 40);
	const end = Math.min(page.text.length, pos + query.length + 80);
	let text = page.text.slice(start, end).replace(/\s+/g, " ").trim();
	if (start > 0) text = `...${text}`;
	if (end < page.text.length) text += "...";
	return text;
}

function highlight(text: string, query: string) {
	const escaped = esc(text);
	if (!query) return escaped;
	const needle = esc(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	try {
		return escaped.replace(new RegExp(needle, "gi"), m => `<mark>${m}</mark>`);
	} catch {
		return escaped;
	}
}

function find(query: string) {
	const q = query.trim().toLowerCase();
	const index = state.searchIndex;
	if (!q || !index) return [];
	const hits: {
		page: SearchPage;
		score: number;
		text: string;
	}[] = [];
	for (const page of index.pages) {
		let score = 0;
		if (page.title.toLowerCase().includes(q)) score += 10;
		const pos = page.lower.indexOf(q);
		if (pos >= 0) score += 3;
		if (!score) continue;
		hits.push({
			page,
			score,
			text: snippet(page, q, pos),
		});
	}
	return hits.sort(
		(a, b) => b.score - a.score || a.page.title.localeCompare(b.page.title),
	);
}

function renderResults() {
	if (!results || !status || !input) return;
	const index = state.searchIndex;
	const query = input.value.trim();
	if (!index) {
		status.textContent = "No docs loaded.";
		results.innerHTML = "";
		shown = [];
		return;
	}
	status.textContent = !query
		? `${index.pages.length} page(s) indexed. Type to search.`
		: index.ready
			? ""
			: "Indexing...";

	const hits = find(query);
	shown = hits.map(h => h.page);
	selected = Math.min(selected, Math.max(0, shown.length - 1));
	results.innerHTML =
		hits
			.map(
				(h, i) =>
					`<button type="button" class="search-result${i === selected ? " selected" : ""}" data-result="${i}">` +
					`<span class="search-result-title">${highlight(h.page.title, query)}</span>` +
					`<span class="search-result-path">${esc(h.page.path)}</span>` +
					(h.text
						? `<span class="search-result-snippet">${highlight(h.text, query)}</span>`
						: "") +
					`</button>`,
			)
			.join("") || (query ? `<p class="search-empty">No matches.</p>` : "");
}

function choose(i: number) {
	const page = shown[i];
	if (!page) return;
	closeSearch();
	document.body.classList.remove("nav-open");
	location.hash = "#/" + page.path;
}

input?.addEventListener("input", () => {
	selected = 0;
	renderResults();
});

input?.addEventListener("keydown", e => {
	if (e.key === "Escape") {
		e.preventDefault();
		closeSearch();
		return;
	}
	if (e.key === "ArrowDown") {
		e.preventDefault();
		selected = Math.min(Math.max(0, shown.length - 1), selected + 1);
		renderResults();
		return;
	}
	if (e.key === "ArrowUp") {
		e.preventDefault();
		selected = Math.max(0, selected - 1);
		renderResults();
		return;
	}
	if (e.key === "Enter") {
		e.preventDefault();
		choose(selected);
	}
});

overlay?.addEventListener("click", e => {
	if (e.target === overlay) {
		closeSearch();
		return;
	}
	const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-result]");
	if (btn) choose(Number(btn.dataset.result));
});
