export function tabGroup(arg: string, uid: number) {
	const name = arg.trim();
	if (!name) return "global";
	if (name === "local" || name === "independent") return `local-${uid}`;
	return name;
}

export function tabLabel(title: string) {
	return title.trim().toLowerCase();
}
