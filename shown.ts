// How a session is shown, as plain functions: its icon's character and colour, its time, its group in the list.

/** Openings that say nothing about a session: "帮我看看 Pi Roam" is about Pi Roam. */
const OPENINGS =
	/^(?:请|帮我|帮忙|麻烦|你|我想|我要|能不能|可以|看一下|看看|看下|看|查一下|查查|查|一下|关于|please|can you|could you|help me|let's|how to|the|a|an)(?:[\s,，、:：]+|(?<=[\p{Script=Han}]))/iu;

/** The character on a session's icon: the first that says something. */
export function initialOf(name: string): string {
	let rest = name.trim();
	for (let next = rest.replace(OPENINGS, ""); next !== rest && next !== ""; next = rest.replace(OPENINGS, ""))
		rest = next;
	return (/[\p{L}\p{N}]/u.exec(rest)?.[0] ?? "·").toUpperCase();
}

/** Hues for projects, none near the ones that mean something here: amber (waiting) and red (failed). */
const HUES = [231, 295, 55, 190, 140, 345, 262, 165, 320, 115];

/**
 * A hue per project: in the order they were made (their ids sort so), so a new one changes no other's and the first
 * ten differ.
 */
export function huesOf(ids: readonly string[]): ReadonlyMap<string, number> {
	return new Map([...new Set(ids)].sort().map((id, at) => [id, HUES[at % HUES.length]!]));
}

export type Day = "today" | "yesterday" | "earlier";

const DAY_MS = 86_400_000;

/** Which day `at` was, seen from `now`, by the calendar where the page is. */
export function dayOf(at: number, now: number): Day {
	const today = new Date(now).setHours(0, 0, 0, 0);
	if (at >= today) return "today";
	return at >= new Date(today - DAY_MS / 2).setHours(0, 0, 0, 0) ? "yesterday" : "earlier";
}

/** `at` in as few characters as say it: the time today and yesterday, a weekday this week, else the date. */
export function timeOf(at: number, now: number, locale: string | undefined): string {
	const say = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, options).format(at);
	if (dayOf(at, now) !== "earlier") return say({ hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
	if (now - at < 6 * DAY_MS) return say({ weekday: "short" });
	const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
	return say(sameYear ? { month: "numeric", day: "numeric" } : { year: "2-digit", month: "numeric", day: "numeric" });
}

/** `rows` (newest first) in runs: the pinned ones, then a run per day. */
export function runsOf<R extends { readonly row: string; readonly touchedAt: number }>(
	rows: readonly R[],
	pinned: ReadonlySet<string>,
	now: number,
): { readonly run: Day | "pinned"; readonly rows: readonly R[] }[] {
	const runs: { run: Day | "pinned"; rows: R[] }[] = [];
	const put = (run: Day | "pinned", row: R) => {
		if (runs.at(-1)?.run !== run) runs.push({ run, rows: [] });
		runs.at(-1)!.rows.push(row);
	};
	for (const row of rows) if (pinned.has(row.row)) put("pinned", row);
	for (const row of rows) if (!pinned.has(row.row)) put(dayOf(row.touchedAt, now), row);
	return runs;
}
