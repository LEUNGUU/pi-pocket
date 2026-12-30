import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, huesOf, initialOf, runsOf, timeOf } from "../shown.ts";

test("takes an icon's character past openings that say nothing", () => {
	for (const [name, initial] of [
		["帮我看看 Python 怎么学", "P"],
		["看一下手机界面", "手"],
		["请帮我查一下天气", "天"],
		["看板设计", "板"],
		["帮我", "帮"],
		["the garden", "G"],
		["theme colours", "T"],
		["“引号”", "引"],
		["…", "·"],
	])
		assert.equal(initialOf(name!), initial, name);
});

test("gives projects hues of their own, and keeps them as others come", () => {
	const before = huesOf(["b", "a"]);
	const after = huesOf(["c", "a", "b", "a"]);
	assert.deepEqual([after.get("a"), after.get("b")], [before.get("a"), before.get("b")]);
	assert.equal(new Set(after.values()).size, 3);
});

const at = (text: string) => new Date(text).getTime();
const NOW = at("2026-12-29T18:00:00");

test("tells days by the calendar, not by hours", () => {
	assert.equal(dayOf(at("2026-12-29T00:01:00"), NOW), "today");
	assert.equal(dayOf(at("2026-12-28T23:59:00"), NOW), "yesterday");
	assert.equal(dayOf(at("2026-12-27T23:59:00"), NOW), "earlier");
});

test("says a time in few characters", () => {
	assert.equal(timeOf(at("2026-12-28T09:05:00"), NOW, "zh-Hans"), "09:05");
	assert.equal(timeOf(at("2026-12-25T09:05:00"), NOW, "zh-Hans"), "周五");
	assert.equal(timeOf(at("2026-12-01T09:05:00"), NOW, "zh-Hans"), "12/1");
	assert.match(timeOf(at("2025-12-01T09:05:00"), NOW, "zh-Hans"), /^25\/12\/1$|^2025/);
});

test("puts the pinned first, each session once", () => {
	const row = (row: string, touchedAt: number) => ({ row, touchedAt });
	const rows = [
		row("a", NOW),
		row("b", NOW - 1),
		row("c", at("2026-12-28T10:00:00")),
		row("d", at("2026-11-01T10:00:00")),
	];
	assert.deepEqual(
		runsOf(rows, new Set(["d"]), NOW).map(({ run, rows }) => [run, rows.map(({ row }) => row).join("")]),
		[
			["pinned", "d"],
			["today", "ab"],
			["yesterday", "c"],
		],
	);
});
