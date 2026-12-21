import { $ } from "./dom";
import {
	formatAnswersJson,
	formatAnswersMarkdown,
	formatAnswersText,
} from "./questions.model";
import type { AnswerRecord } from "./questions.model";
import {
	getQuestionText,
	loadAllAnswers,
	persistAnswer,
	STORAGE_KEY,
} from "./questions.utils";
import { state } from "./state";

export type {
	AnswerRecord,
	Question,
	QuestionAnswer,
} from "./questions.model";
export {
	parseQuestions,
	renderQuestionHTML,
	resetQidCounter,
} from "./questions.model";

function records(): AnswerRecord[] {
	const out: AnswerRecord[] = [];
	const blocks = document.querySelectorAll<HTMLElement>(".q-block");
	for (const block of blocks) {
		const qid = Number(block.dataset.qid);
		const answer = state.answers.get(qid);
		if (!answer) continue;
		out.push({
			question: getQuestionText(block),
			type: block.dataset.type as AnswerRecord["type"],
			answer,
			options: JSON.parse(block.dataset.options ?? "[]") as string[],
		});
	}
	return out;
}

function isAnswered(block: HTMLElement) {
	if (block.dataset.type === "text") {
		const ta = block.querySelector<HTMLTextAreaElement>(".q-textarea");
		return !!ta && ta.value.trim().length > 0;
	}
	return !!block.querySelector<HTMLInputElement>("input:checked");
}

function refreshBlock(block: HTMLElement) {
	const error = block.querySelector<HTMLElement>(".q-error");
	const invalid =
		block.dataset.required === "1" &&
		block.dataset.touched === "1" &&
		!isAnswered(block);
	block.classList.toggle("invalid", invalid);
	if (error) error.hidden = !invalid;
}

function updateAnswersButton() {
	const btn = $("answers-btn");
	if (!btn) return;
	btn.hidden = state.answers.size === 0;
}

function updateProgress() {
	const progress = $("answers-progress");
	const blocks = document.querySelectorAll<HTMLElement>(
		".q-block[data-required='1']",
	);
	let done = 0;
	for (const block of blocks) {
		if (isAnswered(block)) done++;
	}
	if (progress) {
		progress.textContent = blocks.length
			? `${done}/${blocks.length} answered · `
			: "";
	}
	updateAnswersButton();
}

function missingRequired() {
	const blocks = document.querySelectorAll<HTMLElement>(
		".q-block[data-required='1']",
	);
	let missing = 0;
	for (const block of blocks) {
		if (!isAnswered(block)) missing++;
	}
	return missing;
}

function updateExportState() {
	const missing = missingRequired();
	const note = $("answers-missing");
	if (note) {
		note.textContent = missing ? `${missing} required answer(s) missing.` : "";
		note.hidden = missing === 0;
	}
	for (const id of [
		"answers-copy",
		"answers-json",
		"answers-md",
		"answers-email",
	]) {
		const btn = $<HTMLButtonElement>(id);
		if (btn) btn.disabled = missing > 0;
	}
}

export function initQuestions() {
	state.answers.clear();
	const blocks = document.querySelectorAll<HTMLElement>(".q-block");
	if (!blocks.length) {
		updateProgress();
		return;
	}

	const allSaved = loadAllAnswers();

	for (const block of blocks) {
		const qid = Number(block.dataset.qid);
		const type = block.dataset.type as string;
		const qText = getQuestionText(block);
		const saved = allSaved.get(qText);
		if (!saved) continue;
		state.answers.set(qid, saved);

		if (type === "text") {
			const ta = block.querySelector<HTMLTextAreaElement>(".q-textarea");
			if (ta) ta.value = String(saved.value);
		} else {
			const options = JSON.parse(block.dataset.options ?? "[]") as string[];
			const values = Array.isArray(saved.value)
				? saved.value
				: [
						saved.value,
					];
			for (const v of values) {
				let selector: string;
				if (v === "__custom__") {
					selector = `input[value="__custom__"]`;
				} else {
					const idx = options.indexOf(v);
					selector = idx >= 0 ? `input[value="${idx}"]` : `input[value="${v}"]`;
				}
				const input = block.querySelector<HTMLInputElement>(selector);
				if (input) {
					input.checked = true;
					if (v === "__custom__") {
						const ta =
							block.querySelector<HTMLTextAreaElement>(".q-custom-input");
						if (ta) {
							ta.hidden = false;
							ta.value = saved.custom ?? "";
						}
					}
				}
			}
		}
		block.dataset.touched = "1";
		refreshBlock(block);
	}

	updateProgress();
}

export function handleQuestionChange(e: Event) {
	const target = e.target as HTMLElement;
	const input = target as HTMLInputElement;
	if (!input.matches(".q-block input")) return;

	const block = input.closest<HTMLElement>(".q-block");
	if (!block) return;

	const qid = Number(block.dataset.qid);
	const type = block.dataset.type as string;
	const qText = getQuestionText(block);

	if (type === "radio") {
		const options = JSON.parse(block.dataset.options ?? "[]") as string[];
		const isCustom = input.value === "__custom__";
		const ta = block.querySelector<HTMLTextAreaElement>(".q-custom-input");
		if (ta) ta.hidden = !isCustom;
		const answer = {
			value: isCustom ? "__custom__" : options[Number(input.value)],
		};
		state.answers.set(qid, answer);
		persistAnswer(qText, answer);
	} else if (type === "checkbox") {
		const options = JSON.parse(block.dataset.options ?? "[]") as string[];
		const checked = Array.from(
			block.querySelectorAll<HTMLInputElement>("input:checked"),
		);
		const values: string[] = [];
		let hasCustom = false;
		for (const cb of checked) {
			if (cb.value === "__custom__") {
				hasCustom = true;
				values.push("__custom__");
			} else values.push(options[Number(cb.value)]);
		}
		const ta = block.querySelector<HTMLTextAreaElement>(".q-custom-input");
		if (ta) ta.hidden = !hasCustom;
		const answer = {
			value: values,
		};
		state.answers.set(qid, answer);
		persistAnswer(qText, answer);
	}

	block.dataset.touched = "1";
	refreshBlock(block);
	updateProgress();
}

export function handleQuestionInput(e: Event) {
	const target = e.target as HTMLElement;
	const block = target.closest<HTMLElement>(".q-block");
	if (!block) return;

	const qid = Number(block.dataset.qid);
	const type = block.dataset.type as string;
	const ta = target as HTMLTextAreaElement;
	const qText = getQuestionText(block);

	if (type === "text") {
		const answer = {
			value: ta.value,
		};
		state.answers.set(qid, answer);
		persistAnswer(qText, answer);
	} else if (ta.classList.contains("q-custom-input")) {
		const answer = state.answers.get(qid);
		if (answer) {
			answer.custom = ta.value;
			persistAnswer(qText, answer);
		}
	}

	block.dataset.touched = "1";
	refreshBlock(block);
	updateProgress();
}

export function showAnswersModal() {
	const modal = $("answers-modal");
	if (!modal) return;

	const summary = formatAnswersText(records());
	$("answers-body").textContent = summary;
	$("answers-copy").textContent = "Copy";
	$("answers-json").textContent = "Copy JSON";
	$("answers-md").textContent = "Copy MD";
	const emailBtn = $("answers-email");
	if (emailBtn) emailBtn.hidden = !state.email;
	updateExportState();
	modal.hidden = false;
}

export function hideAnswersModal() {
	const modal = $("answers-modal");
	if (modal) modal.hidden = true;
}

function copyText(text: string, btn: HTMLElement, label: string) {
	void navigator.clipboard
		.writeText(text)
		.then(() => {
			btn.textContent = "Copied!";
			setTimeout(() => {
				btn.textContent = label;
			}, 2000);
		})
		.catch(() => {
			/* clipboard unavailable */
		});
}

export function copyAnswers() {
	const btn = $("answers-copy");
	if (btn) copyText(formatAnswersText(records()), btn, "Copy");
}

export function copyAnswersJson() {
	const btn = $("answers-json");
	if (btn) copyText(formatAnswersJson(records()), btn, "Copy JSON");
}

export function copyAnswersMarkdown() {
	const btn = $("answers-md");
	if (btn) copyText(formatAnswersMarkdown(records()), btn, "Copy MD");
}

export function emailAnswers() {
	if (!state.email || missingRequired()) return;
	const body = $("answers-body");
	if (!body) return;
	const text = body.textContent ?? "";
	const subject = encodeURIComponent("Docs answers");
	const mailBody = encodeURIComponent(text);
	location.href = `mailto:${state.email}?subject=${subject}&body=${mailBody}`;
}

export function clearAllAnswers() {
	if (!confirm("Clear all saved answers? This cannot be undone.")) return;

	localStorage.removeItem(STORAGE_KEY);
	state.answers.clear();

	const blocks = document.querySelectorAll<HTMLElement>(".q-block");
	for (const block of blocks) {
		const type = block.dataset.type as string;
		if (type === "text") {
			const ta = block.querySelector<HTMLTextAreaElement>(".q-textarea");
			if (ta) ta.value = "";
		} else {
			const inputs = block.querySelectorAll<HTMLInputElement>("input");
			for (const input of inputs) {
				input.checked = false;
			}
			const ta = block.querySelector<HTMLTextAreaElement>(".q-custom-input");
			if (ta) {
				ta.hidden = true;
				ta.value = "";
			}
		}
		delete block.dataset.touched;
		refreshBlock(block);
	}

	updateProgress();
	hideAnswersModal();
}
