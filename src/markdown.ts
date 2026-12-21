import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import css from "highlight.js/lib/languages/css";
import diff from "highlight.js/lib/languages/diff";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import markdown from "highlight.js/lib/languages/markdown";
import php from "highlight.js/lib/languages/php";
import python from "highlight.js/lib/languages/python";
import ruby from "highlight.js/lib/languages/ruby";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import yaml from "highlight.js/lib/languages/yaml";
import { marked } from "marked";
import { markedHighlight } from "marked-highlight";
import {
	parseQuestions,
	renderQuestionHTML,
	resetQidCounter,
} from "./questions.model";
import { tabGroup, tabLabel } from "./tabs";
import type { TocEntry } from "./types";
import { esc, escAttr } from "./utils";

const languages: Record<string, any> = {
	bash,
	sh: bash,
	c,
	cpp,
	"c++": cpp,
	css,
	diff,
	go,
	java,
	javascript,
	js: javascript,
	json,
	markdown,
	md: markdown,
	php,
	python,
	py: python,
	ruby,
	rb: ruby,
	rust,
	rs: rust,
	sql,
	typescript,
	ts: typescript,
	xml,
	html: xml,
	yaml,
	yml: yaml,
};

for (const [name, lang] of Object.entries(languages)) {
	hljs.registerLanguage(name, lang);
}

const toc: TocEntry[] = [];
let baseUrl = "";
let pagePath = "";
let pageUrl = "";
let pageDir = "";
let usedIds = new Map<string, number>();
let tabCounter = 0;

function slugify(s: string) {
	const slug = s
		.toLowerCase()
		.normalize("NFKD")
		.replace(/[\u0300-\u036f]/g, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
	return slug || "section";
}

function uniqueId(base: string) {
	const n = usedIds.get(base) ?? 0;
	usedIds.set(base, n + 1);
	return n ? `${base}-${n}` : base;
}

function tokensToText(tokens: any[]) {
	let out = "";
	for (const t of tokens) {
		if (t.type === "text" || t.type === "escape") out += t.text ?? "";
		else if (t.tokens) out += tokensToText(t.tokens);
		else if (t.text) out += t.text;
	}
	return out;
}

function strip(html: string) {
	return html
		.replace(/<script\b[\s\S]*?<\/script>/gi, "")
		.replace(/<iframe\b[\s\S]*?<\/iframe>/gi, "");
}

function relativeDocPath(href: string) {
	const parts = (pageDir + href).split("/");
	const out: string[] = [];
	for (const p of parts) {
		if (p === "..") out.pop();
		else if (p && p !== ".") out.push(p);
	}
	return out.join("/");
}

function innerHTML(parser: any, text: string) {
	return parser.parse(marked.lexer(text));
}

const mermaidExtension = {
	name: "mermaid",
	level: "block" as const,
	start(src: string) {
		return src.match(/```mermaid/)?.index;
	},
	tokenizer(src: string) {
		const match =
			/^```mermaid(?:[ \t][^\n]*)?\r?\n([\s\S]+?)\r?\n```[ \t]*(?:\r?\n|$)/.exec(
				src,
			);
		if (match) {
			return {
				type: "mermaid",
				raw: match[0],
				text: match[1],
			};
		}
		return false;
	},
	renderer(token: any) {
		return `<div class="mermaid">${esc(token.text)}</div>\n`;
	},
};

const questionExtension = {
	name: "question",
	level: "block" as const,
	start(src: string) {
		return src.match(/```question-/)?.index;
	},
	tokenizer(src: string) {
		const match =
			/^```(question-(?:radio|checkbox|text)(?:-required)?)\r?\n([\s\S]+?)\r?\n```/.exec(
				src,
			);
		if (match) {
			return {
				type: "question",
				raw: match[0],
				lang: match[1],
				text: match[2],
			};
		}
		return false;
	},
	renderer(token: any) {
		const q = parseQuestions(token.lang, token.text);
		if (q) return renderQuestionHTML(q) + "\n";
		return "";
	},
};

const ADMONITIONS = [
	"note",
	"tip",
	"info",
	"warning",
	"danger",
	"caution",
];

const containerExtension = {
	name: "container",
	level: "block" as const,
	start(src: string) {
		return src.match(/^:::[\s\S]*?:::/m)?.index;
	},
	tokenizer(src: string) {
		const match =
			/^ {0,3}:{3}[ \t]*([a-z]+)?[ \t]*([^\n]*)\r?\n([\s\S]+?)\r?\n {0,3}:{3}[ \t]*(?:\r?\n|$)/i.exec(
				src,
			);
		if (!match) return false;
		return {
			type: "container",
			raw: match[0],
			kind: (match[1] || "note").toLowerCase(),
			arg: (match[2] || "").trim(),
			text: match[3],
		};
	},
	renderer(this: any, token: any) {
		if (token.kind === "tabs") {
			const tabCounterLocal = ++tabCounter;
			const group = tabGroup(token.arg ?? "", tabCounterLocal);
			const tabs: {
				title: string;
				lines: string[];
			}[] = [];
			let current: {
				title: string;
				lines: string[];
			} | null = null;
			for (const line of (token.text as string).split(/\r?\n/)) {
				const header = /^==\s+(.*)$/.exec(line.trim());
				if (header) {
					current = {
						title: header[1].trim(),
						lines: [],
					};
					tabs.push(current);
				} else if (current) current.lines.push(line);
			}
			const list = tabs
				.map(
					(t, i) =>
						`<button type="button" class="tab" role="tab" id="tab-${tabCounterLocal}-${i}" aria-controls="panel-${tabCounterLocal}-${i}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-tab="${i}" data-tab-group="${escAttr(group)}" data-tab-label="${escAttr(tabLabel(t.title))}">${esc(t.title)}</button>`,
				)
				.join("");
			const panels = tabs
				.map(
					(t, i) =>
						`<div class="tab-panel" role="tabpanel" id="panel-${tabCounterLocal}-${i}" aria-labelledby="tab-${tabCounterLocal}-${i}"${i ? " hidden" : ""}>${innerHTML(this.parser, t.lines.join("\n"))}</div>`,
				)
				.join("");
			return `<div class="tabs" data-tabs="${tabCounterLocal}"><div class="tab-list" role="tablist">${list}</div>${panels}</div>\n`;
		}

		const kind = ADMONITIONS.includes(token.kind) ? token.kind : "note";
		const label = token.arg || kind;
		const title = label.charAt(0).toUpperCase() + label.slice(1);
		return (
			`<div class="admonition admonition-${kind}">` +
			`<p class="admonition-title">${esc(title)}</p>` +
			innerHTML(this.parser, token.text) +
			`</div>\n`
		);
	},
};

const renderer = {
	html({ text }: any) {
		return esc(text);
	},
	heading(this: any, { tokens, depth }: any) {
		const text = this.parser.parseInline(tokens);
		const plain = tokensToText(tokens);
		const id = uniqueId(slugify(plain));
		if (depth >= 2 && depth <= 4) {
			toc.push({
				id,
				text: plain,
				level: depth,
			});
		}
		const anchor = `<a class="anchor" href="#/${escAttr(pagePath)}#${id}" data-anchor aria-label="Link to section">#</a>`;
		return `<h${depth} id="${id}">${text}${anchor}</h${depth}>\n`;
	},
	link(this: any, { href, title, tokens }: any) {
		const text = this.parser.parseInline(tokens);
		const t = title ? ` title="${escAttr(title)}"` : "";
		if (href.startsWith("#/")) {
			return `<a href="${href}" data-nav${t}>${text}</a>`;
		}
		if (/^https?:\/\//i.test(href)) {
			return `<a href="${href}" target="_blank" rel="noopener"${t}>${text}</a>`;
		}
		if (
			!/^[a-z]+:/i.test(href) &&
			!href.startsWith("#") &&
			!href.startsWith("/")
		) {
			const [rawPath, hash] = href.split("#");
			const path = relativeDocPath(rawPath).replace(/\.md$/, "");
			const target = "#/" + path + (hash ? `#${hash}` : "");
			return `<a href="${escAttr(target)}" data-nav${t}>${text}</a>`;
		}
		return `<a href="${href}"${t}>${text}</a>`;
	},
	image({ href, title, text }: any) {
		const t = title ? ` title="${escAttr(title)}"` : "";
		let src = href;
		if (!/^[a-z]+:\/\//i.test(src) && !src.startsWith("data:")) {
			try {
				src = new URL(href, pageUrl).href;
			} catch {
				/* keep original */
			}
		}
		return `<img src="${escAttr(src)}" alt="${escAttr(text ?? "")}" loading="lazy"${t}>`;
	},
};

marked.use({
	renderer,
	extensions: [
		mermaidExtension,
		questionExtension,
		containerExtension,
	],
});
marked.use(
	markedHighlight({
		langPrefix: "hljs language-",
		highlight(code: string, lang: string) {
			if (lang && hljs.getLanguage(lang)) {
				return hljs.highlight(code, {
					language: lang,
					ignoreIllegals: true,
				}).value;
			}
			return code;
		},
	}),
);

export function parseMarkdown(
	md: string,
	_baseUrl: string,
	_pagePath = "",
): {
	html: string;
	toc: TocEntry[];
} {
	baseUrl = _baseUrl;
	pagePath = _pagePath.endsWith(".md") ? _pagePath.slice(0, -3) : _pagePath;
	pageDir = pagePath.includes("/")
		? pagePath.slice(0, pagePath.lastIndexOf("/") + 1)
		: "";
	pageUrl = new URL(pagePath ? `${pagePath}.md` : "index.md", baseUrl).href;
	usedIds = new Map<string, number>();
	tabCounter = 0;
	toc.length = 0;
	resetQidCounter();
	let html = marked.parse(md, {
		async: false,
	}) as string;
	html = strip(html);
	return {
		html,
		toc: [
			...toc,
		],
	};
}
