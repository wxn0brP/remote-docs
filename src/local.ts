import { $ } from "./dom";
import { render } from "./render";
import { renderLocalFile } from "./router";
import { state } from "./state";
import { esc } from "./utils";

const isMdFile = (file: File) => /\.(md|markdown)$/i.test(file.name);

function showError(message: string) {
	state.loading = false;
	state.error = message;
	state.html = `<p class="error">${esc(message)}</p>`;
	render();
}

export async function loadLocalFile(file: File) {
	if (!isMdFile(file)) {
		showError(`unsupported file: ${file.name} (expected .md)`);
		return;
	}
	try {
		const text = await file.text();
		renderLocalFile(file.name, text);
	} catch (e: any) {
		showError(e?.message ?? String(e));
	}
}

export function showOpenPrompt(error = "") {
	state.localFile = null;
	state.singleFile = false;
	state.config = null;
	state.configUrl = "";
	state.baseUrl = new URL(".", location.href).href;
	state.currentPath = "";
	state.toc = [];
	state.loading = false;
	state.error = error;
	state.html =
		`<h1>Remote Docs</h1>` +
		(error ? `<p class="error">${esc(error)}</p>` : "") +
		`<p>Open a markdown file from your disk to view it here.</p>` +
		`<button type="button" data-open-file>Open .md file</button>`;
	render();
}

export function initLocalFile() {
	const input = $<HTMLInputElement>("file-input");

	const pick = () => input?.click();
	$("open-btn")?.addEventListener("click", pick);
	document.addEventListener("click", e => {
		if ((e.target as HTMLElement).closest("[data-open-file]")) pick();
	});

	input?.addEventListener("change", () => {
		const file = input.files?.[0];
		input.value = "";
		if (file) void loadLocalFile(file);
	});

	const hint = $("drop-hint");
	let dragDepth = 0;
	const hasFiles = (e: DragEvent) =>
		Array.from(e.dataTransfer?.types ?? []).includes("Files");
	const resetDrag = () => {
		dragDepth = 0;
		if (hint) hint.hidden = true;
	};

	document.addEventListener("dragenter", e => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		dragDepth++;
		if (hint) hint.hidden = false;
	});
	document.addEventListener("dragover", e => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
	});
	document.addEventListener("dragleave", () => {
		dragDepth = Math.max(0, dragDepth - 1);
		if (!dragDepth && hint) hint.hidden = true;
	});
	document.addEventListener("dragend", resetDrag);
	window.addEventListener("blur", resetDrag);
	document.addEventListener("drop", e => {
		if (!hasFiles(e)) return;
		e.preventDefault();
		resetDrag();
		const files = Array.from(e.dataTransfer?.files ?? []);
		const file = files.find(isMdFile) ?? files[0];
		if (file) void loadLocalFile(file);
	});
}
