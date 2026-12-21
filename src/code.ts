export function decorateCodeBlocks(root: HTMLElement) {
	const blocks = root.querySelectorAll<HTMLElement>("pre:not([data-coded])");
	for (const pre of blocks) {
		pre.dataset.coded = "1";
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = "copy-code";
		btn.dataset.copy = "";
		btn.textContent = "Copy";
		btn.setAttribute("aria-label", "Copy code");
		pre.prepend(btn);
	}
}

export function handleCopyClick(e: Event) {
	const btn = (e.target as HTMLElement).closest<HTMLElement>("[data-copy]");
	if (!btn) return;
	const pre = btn.closest("pre");
	const code = pre?.querySelector("code");
	if (!code) return;
	void navigator.clipboard
		.writeText(code.textContent ?? "")
		.then(() => {
			btn.textContent = "Copied!";
			setTimeout(() => {
				btn.textContent = "Copy";
			}, 2000);
		})
		.catch(() => {
			/* clipboard unavailable */
		});
}
