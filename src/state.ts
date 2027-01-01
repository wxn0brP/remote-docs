import type { QuestionAnswer } from "./questions.model";
import { RemoteDocsConfig, TocEntry } from "./types";

export interface SearchPage {
	title: string;
	path: string;
	text: string;
	lower: string;
}

export interface SearchIndex {
	pages: SearchPage[];
	ready: boolean;
}

export const state = {
	config: null as RemoteDocsConfig,
	configUrl: "",
	baseUrl: "",
	currentPath: "",
	html: "",
	toc: [] as TocEntry[],
	loading: true,
	error: "",
	singleFile: false,
	localFile: null as {
		name: string;
		text: string;
	} | null,
	answers: new Map<number, QuestionAnswer>(),
	email: "",
	searchIndex: null as SearchIndex | null,
};
