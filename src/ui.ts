import { handleCopyClick } from "./code";
import { $ } from "./dom";
import {
	clearAllAnswers,
	copyAnswers,
	copyAnswersJson,
	copyAnswersMarkdown,
	emailAnswers,
	handleQuestionChange,
	handleQuestionInput,
	hideAnswersModal,
	showAnswersModal,
} from "./questions";
import { forceReload } from "./router";
import { scrollToSection } from "./scroll";
import { openSearch } from "./search";
import { state } from "./state";

export function closeNavDrawer() {
	document.body.classList.remove("nav-open");
	const btn = $("menu-toggle");
	btn?.setAttribute("aria-expanded", "false");
}

const menuBtn = $("menu-toggle");
menuBtn.addEventListener("click", () => {
	const isOpen = document.body.classList.toggle("nav-open");
	menuBtn.setAttribute("aria-expanded", String(isOpen));
});

document.addEventListener("keydown", e => {
	if (e.key === "Escape" && document.body.classList.contains("nav-open")) {
		closeNavDrawer();
	}
});

$("reload-btn").addEventListener("click", forceReload);
$("search-btn")?.addEventListener("click", openSearch);

document.addEventListener("click", e => {
	const t = e.target as HTMLElement;
	const nav = t?.closest("a[data-nav]") as HTMLAnchorElement;

	if (nav) {
		const href = nav.getAttribute("href") ?? "";
		if (!href.startsWith("#/")) return;
		e.preventDefault();
		const [rawPath, section = ""] = href.slice(2).split("#");
		if (rawPath !== state.currentPath) {
			location.hash = "#/" + rawPath + (section ? `#${section}` : "");
		} else if (section) scrollToSection(section);
		closeNavDrawer();
		return;
	}

	const toc = t?.closest("#toc a.toc-item") as HTMLAnchorElement;
	if (!toc) return;

	e.preventDefault();
	scrollToSection((toc.getAttribute("href") ?? "").slice(1));
});

function selectTab(tab: HTMLElement, idx: number, sync = true) {
	const wrap = tab.closest<HTMLElement>("[data-tabs]");
	if (!wrap) return;
	const tabs = Array.from(wrap.querySelectorAll<HTMLElement>("[data-tab]"));
	const panels = Array.from(wrap.querySelectorAll<HTMLElement>(".tab-panel"));
	tabs.forEach((t, i) => {
		t.setAttribute("aria-selected", String(i === idx));
		t.tabIndex = i === idx ? 0 : -1;
	});
	panels.forEach((p, i) => {
		p.hidden = i !== idx;
	});

	const group = tab.dataset.tabGroup ?? "global";
	const label = tab.dataset.tabLabel ?? "";
	if (!sync || !label || group.startsWith("local-")) return;
	for (const other of document.querySelectorAll<HTMLElement>("[data-tab]")) {
		const otherWrap = other.closest<HTMLElement>("[data-tabs]");
		if (otherWrap === wrap || other.dataset.tabGroup !== group) continue;
		const siblings = Array.from(
			otherWrap?.querySelectorAll<HTMLElement>("[data-tab]") ?? [],
		);
		const match = siblings.find(t => t.dataset.tabLabel === label);
		if (match) selectTab(match, siblings.indexOf(match), false);
	}
}

document.addEventListener("click", e => {
	const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]");
	if (!tab) return;
	const wrap = tab.closest<HTMLElement>("[data-tabs]");
	if (!wrap) return;
	const tabs = Array.from(wrap.querySelectorAll<HTMLElement>("[data-tab]"));
	const idx = tabs.indexOf(tab);
	if (idx >= 0) {
		selectTab(tab, idx);
		tab.focus();
	}
});

document.addEventListener("keydown", e => {
	if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
	const tab = (e.target as HTMLElement).closest<HTMLElement>("[data-tab]");
	if (!tab) return;
	const wrap = tab.closest<HTMLElement>("[data-tabs]");
	if (!wrap) return;
	const tabs = Array.from(wrap.querySelectorAll<HTMLElement>("[data-tab]"));
	const idx = tabs.indexOf(tab);
	if (idx < 0) return;
	e.preventDefault();
	const next =
		(idx + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
	selectTab(tabs[next], next);
	tabs[next]?.focus();
});

document.addEventListener("click", handleCopyClick);

const answersBtn = $("answers-btn");
answersBtn?.addEventListener("click", showAnswersModal);

document.addEventListener("change", handleQuestionChange);
document.addEventListener("input", handleQuestionInput);

const answersClose = $("answers-close");
answersClose?.addEventListener("click", hideAnswersModal);

const answersCopy = $("answers-copy");
answersCopy?.addEventListener("click", copyAnswers);

const answersJson = $("answers-json");
answersJson?.addEventListener("click", copyAnswersJson);

const answersMd = $("answers-md");
answersMd?.addEventListener("click", copyAnswersMarkdown);

const answersEmail = $("answers-email");
answersEmail?.addEventListener("click", emailAnswers);

const answersClear = $("answers-clear");
answersClear?.addEventListener("click", clearAllAnswers);

document.addEventListener("keydown", e => {
	if (e.key === "Escape") {
		const modal = $("answers-modal");
		if (modal && !modal.hidden) {
			hideAnswersModal();
		}
	}
});
