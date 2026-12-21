import { esc, escAttr } from "./utils";

export interface Question {
	id: number;
	type: "radio" | "checkbox" | "text";
	text: string;
	options: string[];
	required: boolean;
}

export interface QuestionAnswer {
	value: string | string[];
	custom?: string;
}

export interface AnswerRecord {
	question: string;
	type: Question["type"];
	answer: QuestionAnswer;
	options: string[];
}

let qidCounter = 0;

function nextQid() {
	return qidCounter++;
}

export function resetQidCounter() {
	qidCounter = 0;
}

export function parseQuestions(lang: string, raw: string): Question | null {
	const cleaned = lang.replace(/^question-/, "").trim();
	const required = cleaned.endsWith("-required");
	const type = required ? cleaned.slice(0, -"-required".length) : cleaned;
	if (type !== "radio" && type !== "checkbox" && type !== "text") return null;

	const lines = raw.split("\n").map(l => l.trim());
	const text = lines[0] || "";
	const options = lines
		.slice(1)
		.filter(l => l.startsWith("- "))
		.map(l => l.slice(2).trim());

	return {
		id: nextQid(),
		type,
		text,
		options,
		required,
	};
}

export function renderQuestionHTML(q: Question): string {
	const opts = q.options.map(o => esc(o));
	const required = q.required ? ` data-required="1"` : "";
	const requiredAttr = q.required ? ` aria-required="true"` : "";
	const error = q.required
		? `<span class="q-error" hidden>This field is required.</span>`
		: "";

	if (q.type === "text") {
		return (
			`<div class="q-block" data-qid="${q.id}" data-type="text"${required}>` +
			`<p class="q-text">${esc(q.text)}</p>` +
			`<textarea class="q-textarea" placeholder="Your answer..."${requiredAttr}></textarea>${error}` +
			`</div>`
		);
	}

	const inputType = q.type === "radio" ? "radio" : "checkbox";
	const optionsHTML =
		q.options
			.map(
				(o, i) =>
					`<label class="q-option"><input type="${inputType}" name="q${q.id}" value="${i}"${requiredAttr}> ${esc(o)}</label>`,
			)
			.join("") +
		`<label class="q-option q-custom"><input type="${inputType}" name="q${q.id}" value="__custom__"${requiredAttr}> Other</label>` +
		`<textarea class="q-custom-input" placeholder="Your answer..." hidden></textarea>`;

	return (
		`<div class="q-block" data-qid="${q.id}" data-type="${q.type}" data-options="${escAttr(JSON.stringify(opts))}"${required}>` +
		`<p class="q-text">${esc(q.text)}</p>` +
		optionsHTML +
		error +
		`</div>`
	);
}

export function resolveLabels(r: AnswerRecord): string[] {
	const values = Array.isArray(r.answer.value)
		? r.answer.value
		: [
				r.answer.value,
			];
	return values.map(v => {
		if (v === "__custom__") return `Other: ${r.answer.custom || "(empty)"}`;
		if (typeof v === "string") {
			const idx = r.options.indexOf(v);
			return idx >= 0 ? r.options[idx] : v;
		}
		return r.options[Number(v)] ?? String(v);
	});
}

export function formatAnswersText(records: AnswerRecord[]): string {
	const lines: string[] = [];
	for (const r of records) {
		lines.push(`Q: ${r.question}`);
		const labels = resolveLabels(r);
		lines.push(`A: ${labels.join(", ") || "(empty)"}`);
		lines.push("");
	}
	return lines.join("\n").trim();
}

export function formatAnswersJson(records: AnswerRecord[]): string {
	return JSON.stringify(
		records.map(r => ({
			question: r.question,
			type: r.type,
			value: r.answer.value,
			labels: resolveLabels(r),
			...(r.answer.custom
				? {
						custom: r.answer.custom,
					}
				: {}),
		})),
		null,
		2,
	);
}

export function formatAnswersMarkdown(records: AnswerRecord[]): string {
	const lines: string[] = [];
	for (const r of records) {
		lines.push(`- **${r.question}**`);
		for (const label of resolveLabels(r)) lines.push(`  - ${label}`);
	}
	return lines.join("\n");
}
