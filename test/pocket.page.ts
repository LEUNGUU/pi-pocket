// The app in Chromium on a real server: a phone gets it by itself, a desktop doesn't, and what a person does in it.
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { after, afterEach, beforeEach, describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import {
	type Ctx,
	BACKGROUND_CONTEXT as context,
	type PiRoamPrincipal,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	BROWSER_SKIP,
	callAnswer,
	DESKTOP,
	ids,
	type OpenedPage,
	openPage,
	owner,
	TEST_MODEL_PROVIDER,
	testModelProvider,
} from "@earendil-works/pi-roam/v1/testing";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
// A copy without node_modules: a build refuses the API's files when they lie inside the plugin's own folder.
const PLUGIN = join(mkdtempSync(join(tmpdir(), "pocket-plugin-")), "pi-pocket");
cpSync(ROOT, PLUGIN, { recursive: true, filter: (path) => !["node_modules", "test"].includes(basename(path)) });
/** Stands in for Radius around the page on a phone: its row, its button, the room it leaves. */
const HOST = fileURLToPath(new URL("./host/", import.meta.url));
const SHOTS = process.env.POCKET_SHOTS;
/** Other plugins to run beside it, such as the ones installed in a Pi (folders, comma-separated). */
const BESIDE = process.env.POCKET_BESIDE?.split(",") ?? [];
/** A common phone's page. */
const PHONE = { width: 412, height: 740, phone: true };

const ASK = `return await tools.pi__things__workspace__ask({ question: "要我提交并推送吗？", choices: ["先不要", "提交并推送"] })`;

let page: OpenedPage;
let pi: WorkspaceId;
let blog: WorkspaceId;
const sessions: Record<string, WorkspaceId> = {};

async function start(
	viewport: typeof PHONE | typeof DESKTOP,
	beside: readonly string[] = BESIDE,
	motion = true,
): Promise<void> {
	page = await openPage(
		{
			plugins: [PLUGIN, TEST_MODEL_PROVIDER, ...beside],
			as: (server, ctx) => owner(server, ctx),
			viewport,
			colorScheme: "dark",
			ownServer: "sessions of its own",
		},
		context,
	);
	// The browser takes the machine's own settings (it may ask for less motion or no glass): said here instead.
	await page.browser.call("Emulation.setEmulatedMedia", {
		features: [
			{ name: "prefers-color-scheme", value: "dark" },
			{ name: "prefers-reduced-motion", value: motion ? "no-preference" : "reduce" },
			{ name: "prefers-reduced-transparency", value: motion ? "no-preference" : "reduce" },
		],
	});
	const by = { kind: "person", person: page.as.person } as const;
	pi = await server(async (ctx) => (await ctx.get(Things, {})).pi({}, ctx));
	const provider = await testModelProvider(
		page.server,
		{ workspace: pi, by: page.as, script: [callAnswer("codemode", { code: ASK }), "Pushed."] },
		context,
	);
	const model = { provider, model: ids.model("faux-1"), thinking: "off" } as const;
	if (SHOTS !== undefined)
		await page.browser.call("Network.setUserAgentOverride", {
			userAgent: "Mozilla/5.0 (Linux; Android 9) Chrome/138",
			acceptLanguage: "zh-CN",
		});
	await server(async (ctx) => {
		const things = await ctx.get(Things, {});
		const input = { folder: ids.folder(tmpdir()) };
		blog = (await makeWorkspace(things, Project, { workspace: pi, name: "blog", input, by }, ctx)).workspace;
		for (const [name, workspace] of [
			["帮我看看生日礼物", blog],
			["厨房收纳 diy 清单", blog],
			["周末去哪里爬山", pi],
		] as const)
			sessions[name] = (
				await makeWorkspace(things, SessionWorkspace, { workspace, name, input: { model }, by }, ctx)
			).workspace;
	});
}
const server = <T>(run: (ctx: Ctx<PiRoamPrincipal>) => Promise<T>) => page.server.host.root(run, context);
const shows = (selector: string) => page.browser.wait(`document.querySelector(${JSON.stringify(selector)}) !== null`);
const says = (selector: string, text: string) =>
	page.browser.wait(
		`document.querySelector(${JSON.stringify(selector)})?.textContent.includes(${JSON.stringify(text)})`,
	);
const shot = async (name: string) => {
	if (SHOTS === undefined) return;
	await new Promise((resolve) => setTimeout(resolve, 700));
	await page.browser.screenshot(join(SHOTS, `${name}.png`));
};
const row = (name: string) => `[data-pocket-session="${sessions[name]}"]`;
/** The session's screen has slid in: a finger before that still meets the list. */
const arrived = async () => {
	await shows(`${SESSION} [data-composer] [data-pocket-back=footer]`);
	await shows("[data-pocket] > [data-open][data-still]");
	await page.browser.settled("[data-pocket-back=footer]");
};
/** One finger, its touches stamped with the times they are given: a loaded machine makes no flick a crawl. */
let clock = 0;
const finger = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y = 300) =>
	page.browser.call("Input.dispatchTouchEvent", {
		type,
		touchPoints: x === undefined ? [] : [{ x, y }],
		timestamp: clock,
	});
const nap = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Moves the finger through `points`, `ms` apart; `down` along the page. */
async function along(points: readonly number[], ms: number, down = false): Promise<void> {
	for (const point of points) {
		clock += ms / 1000;
		await (down ? finger("touchMove", 200, point) : finger("touchMove", point));
	}
}
async function down(x: number, y?: number): Promise<void> {
	clock = Math.max(clock + 1, Date.now() / 1000);
	await finger("touchStart", x, y);
}
/** Lifts it, `rested` ms after its last move. */
async function up(rested = 5): Promise<void> {
	clock += rested / 1000;
	await finger("touchEnd");
}
const glass = () =>
	page.browser.evaluate<string>(
		`getComputedStyle(document.querySelector("[data-pocket] [role=group]").parentElement).backdropFilter`,
	);
const steps = (from: number, to: number, count: number) =>
	Array.from({ length: count }, (_, at) => from + ((to - from) * (at + 1)) / count);
const screenAt = () =>
	page.browser.evaluate<number>(
		`new DOMMatrix(getComputedStyle(document.querySelector("[data-pocket]").children[1]).transform).m41`,
	);
/** Rests a finger on a session until its menu is there. */
async function hold(name: string): Promise<void> {
	await page.browser.settled(row(name));
	const at = await page.browser.evaluate<{ x: number; y: number }>(
		`(() => { const r = document.querySelector(${JSON.stringify(row(name))}).getBoundingClientRect(); return { x: r.left + 120, y: r.top + 20 }; })()`,
	);
	await page.browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
	await shows("[data-pocket-sheet]");
	await page.browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
	await shows("[data-pocket-sheet] [data-still]");
}
async function rename(name: string, to: string): Promise<void> {
	await hold(name);
	await page.browser.settled("[data-pocket-rename]");
	await page.browser.click("[data-pocket-rename]");
	await page.browser.wait(`document.activeElement?.closest("[data-pocket-sheet] form") != null`);
	await page.browser.evaluate("document.activeElement.select()");
	await page.browser.call("Input.insertText", { text: to });
	await page.browser.click("[data-pocket-sheet] form button");
	await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
	await says(row(name), to);
}
/** The list, nothing moving over it any more. */
const LIST = '[data-pocket="list"] > [data-still]';
const SESSION = '[data-pocket="session"]';

describe("Pocket", { skip: BROWSER_SKIP }, () => {
	afterEach(() => page?.close(context));
	after(() => rmSync(join(PLUGIN, ".."), { recursive: true, force: true }));

	describe("on a phone", () => {
		beforeEach(() => start(PHONE));

		it("opens by itself on the list, and a session opens and goes back by button, swipe and Back", async () => {
			await page.open("/");
			await shows(row("帮我看看生日礼物"));
			await says(row("帮我看看生日礼物"), "blog");
			assert.match(await glass(), /blur/);
			await shot("list");
			for (const leave of [
				async () => page.browser.click("[data-pocket-back=footer]"),
				async () => page.browser.swipe(120, 300, 380, 305),
				async () => page.browser.back(),
				...Array.from(
					{ length: Number(process.env.POCKET_SWIPES ?? 0) },
					() => () => page.browser.swipe(120, 300, 380, 305),
				),
			]) {
				await page.browser.click(row("帮我看看生日礼物"));
				await arrived();
				await shot("session");
				await leave();
				await shows(LIST);
				await page.browser.settled(row("帮我看看生日礼物"));
			}
			// A scroll is no swipe, nor is a short drag.
			await page.browser.click(row("厨房收纳 diy 清单"));
			await arrived();
			await page.browser.swipe(200, 200, 240, 420);
			await page.browser.swipe(200, 300, 250, 300);
			await new Promise((resolve) => setTimeout(resolve, 500));
			await shows(SESSION);
			assert.deepEqual(page.browser.errors, []);
		});

		it("opens a session's own address in it, and Back shows the list", async () => {
			await page.open(`/w/${pi}/${blog}/${sessions.帮我看看生日礼物}`);
			await shows(`${SESSION} [data-pocket-back=footer]`);
			await page.browser.settled("[data-pocket-back=footer]");
			await page.browser.click("[data-pocket-back=footer]");
			await shows(LIST);
		});

		it("lists by project, remembers it, and finds by name", async () => {
			await page.open("/");
			await shows(row("帮我看看生日礼物"));
			await page.browser.click(".app, [data-pocket] [role=group] button:nth-of-type(2)");
			await shows(`[data-pocket-project="${blog}"]`);
			await page.browser.click(`[data-pocket-project="${blog}"] button[aria-expanded]`);
			await shows(`[data-pocket-project="${blog}"] button[aria-expanded="true"]`);
			await page.browser.settled(row("厨房收纳 diy 清单"));
			await shot("projects");
			await page.open("/");
			await shows(`[data-pocket-project="${blog}"] button[aria-expanded="true"]`);
			await page.browser.click("[data-pocket-search]");
			await page.browser.type("[data-pocket-query]", "清单");
			await page.browser.wait(`document.querySelectorAll("[data-pocket-session]").length === 1`);
			await shot("search");
		});

		it("answers a question in the list", async () => {
			await page.open("/");
			await shows(row("厨房收纳 diy 清单"));
			await page.browser.settled(row("厨房收纳 diy 清单"));
			await page.browser.click(row("厨房收纳 diy 清单"));
			await shows(`${SESSION} [data-composer] [data-message]`);
			await page.browser.settled("[data-message]");
			await page.browser.type("[data-message]", "开始吧");
			await page.browser.settled("[data-composer-send]");
			await page.browser.click("[data-composer-send]");
			await page.browser.wait(`document.querySelector("[data-pocket-waiting] button:not(:disabled)") !== null`);
			await page.browser.click("[data-pocket-back=footer]");
			await shows(LIST);
			await page.browser.settled("[data-pocket-waiting] button");
			await shot("waiting");
			await page.browser.click("[data-pocket-waiting] button:last-of-type");
			await page.browser.wait(`document.querySelector("[data-pocket-waiting]") === null`);
			await page.browser.click(row("厨房收纳 diy 清单"));
			await page.browser.wait(
				`document.querySelector("[data-transcript-scroller]")?.textContent.includes("Pushed.")`,
			);
		});

		it("follows where a finger is heading, not only how far it went", async () => {
			await page.open(`/w/${pi}/${blog}/${sessions.帮我看看生日礼物}`);
			await arrived();
			// Far out, then back: a change of mind.
			await down(60);
			await along(steps(60, 360, 10), 12);
			await along(steps(360, 250, 5), 12);
			await up();
			await arrived();
			// Caught on its way back into place: it stays under the finger.
			await down(100);
			await along(steps(100, 240, 6), 40);
			await up(120);
			await nap(30);
			await down(200);
			const caught = await screenAt();
			assert.ok(caught > 12 && caught < 132, `caught at ${caught}`);
			await nap(80);
			assert.equal(await screenAt(), caught);
			await along([220], 16);
			await nap(50);
			assert.ok(Math.abs((await screenAt()) - caught - 20) < 1);
			await up(120);
			await arrived();
			// A slow start, then a flick over a short way.
			await down(100);
			await along(steps(100, 140, 10), 40);
			await along(steps(140, 200, 4), 12);
			await up();
			await shows(LIST);
			await page.browser.wait(`document.querySelector("[data-pocket]").children[1].childElementCount === 0`);
			assert.deepEqual(page.browser.errors, []);
		});

		it("lets the menu be pulled down, and an archived session be had back", async () => {
			await page.open("/");
			const name = "周末去哪里爬山";
			await shows(row(name));
			await hold(name);
			const top = await page.browser.evaluate<number>(
				`document.querySelector("[data-pocket-sheet] [data-still]").getBoundingClientRect().top`,
			);
			await down(200, top + 20);
			await along(steps(top + 20, top + 60, 4), 12, true);
			await up(120);
			await shows("[data-pocket-sheet] [data-still]");
			await down(200, top + 20);
			await along(steps(top + 20, top + 120, 5), 12, true);
			await up();
			await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
			await hold(name);
			await page.browser.click("[data-pocket-archive]");
			await shows("[data-pocket-undo] button:not(:disabled)");
			await page.browser.wait(`document.querySelector(${JSON.stringify(row(name))}) === null`);
			await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
			await page.browser.settled("[data-pocket-undo] button");
			await shot("undo");
			await page.browser.click("[data-pocket-undo] button");
			await shows(row(name));
			await page.browser.wait(`document.querySelector("[data-pocket-undo]") === null`);
			assert.deepEqual(page.browser.errors, []);
		});

		// Safari in a frame (Radius on an iPhone): no current entry, and the host's row over the page's top.
		it("works where the browser tells no history entry, below a host's row", async () => {
			await page.open("/");
			await shows(row("帮我看看生日礼物"));
			await page.browser.evaluate(
				`Object.defineProperty(navigation, "currentEntry", { get: () => null }), document.documentElement.style.setProperty("--titlebar-area-height", "52px")`,
			);
			assert.ok(
				await page.browser.evaluate(
					`document.querySelector("[data-pocket-list] h1").getBoundingClientRect().top >= 52 + 40`,
				),
			);
			await page.browser.settled(row("帮我看看生日礼物"));
			for (const leave of [
				() => page.browser.click("[data-pocket-back=footer]"),
				() => page.browser.swipe(120, 300, 380, 305),
			]) {
				await page.browser.click(row("帮我看看生日礼物"));
				await arrived();
				await shot("framed");
				await leave();
				await shows(LIST);
				await page.browser.settled(row("帮我看看生日礼物"));
			}
			await rename("厨房收纳 diy 清单", "清单");
		});

		it("pins and renames by a long press, starts a session, and gives way to the full interface", async () => {
			await page.open("/");
			const name = "周末去哪里爬山";
			await shows(row(name));
			await page.browser.settled(row(name));
			await hold(name);
			await page.browser.settled("[data-pocket-pin]");
			await page.browser.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 200, y: 60 }] });
			await page.browser.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
			await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
			await hold(name);
			await page.browser.settled("[data-pocket-pin]");
			await shot("sheet");
			await page.browser.click("[data-pocket-pin]");
			await page.browser.wait(
				`document.querySelector("[data-pocket-list] section h2")?.textContent.match(/^(Pinned|置顶)$/) != null`,
			);
			await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
			await rename(name, "露营");
			await page.browser.click("[data-pocket-new]");
			await shows('[data-pocket="new"] [data-composer]');
			await shot("new");
			await page.browser.back();
			await shows(LIST);
			await page.browser.settled("[data-pocket-me]");
			await page.browser.click("[data-pocket-me]");
			await shows("[data-pocket-full]");
			await shot("me");
			await page.browser.click("[data-pocket-full]");
			await shows("[data-coding-app]");
			await page.open("/");
			await page.browser.wait(
				`document.querySelector(':is([aria-label="Phone interface"], [aria-label="手机界面"])') !== null`,
			);
			assert.equal(await page.browser.evaluate(`document.querySelector("[data-pocket]") === null`), true);
			await page.browser.click(':is([aria-label="Phone interface"], [aria-label="手机界面"])');
			await shows(LIST);
			assert.deepEqual(page.browser.errors, []);
		});
	});

	it("puts Me and Back in the corner a host leaves, and keeps the page's top for the host", async () => {
		await start(PHONE, [...BESIDE, HOST]);
		await page.open("/");
		await shows(row("帮我看看生日礼物"));
		await shows("[data-pocket-me]");
		const at = (selector: string) =>
			page.browser.evaluate<number[]>(
				`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.left, r.top, r.width]; })()`,
			);
		assert.deepEqual(await at("[data-pocket-me]"), [12, 8, 32]);
		assert.deepEqual(await at("[data-pocket-me] svg"), [15, 11, 26]);
		assert.ok((await at("[data-pocket-list] h1"))[1]! < 80);
		await shot("corner-list");
		await page.browser.settled("[data-pocket-me]");
		await page.browser.click("[data-pocket-me]");
		await shows('[data-pocket-list="me"]');
		await page.browser.click("[data-pocket-me]");
		await shows('[data-pocket-list="time"]');
		await page.browser.settled(row("帮我看看生日礼物"));
		await page.browser.click(row("帮我看看生日礼物"));
		await arrived();
		await shot("corner-session");
		assert.deepEqual(await at("[data-pocket-back=corner]"), [12, 8, 32]);
		await page.browser.click("[data-pocket-back=corner]");
		await shows(LIST);
		assert.deepEqual(page.browser.errors, []);
	});

	it("goes there and back at once, on plain ground, for who wants less motion and no glass", async () => {
		await start(PHONE, BESIDE, false);
		await page.open("/");
		await shows(row("帮我看看生日礼物"));
		await page.browser.click(row("帮我看看生日礼物"));
		await arrived();
		await page.browser.swipe(120, 300, 380, 305);
		await shows(LIST);
		await hold("帮我看看生日礼物");
		await page.browser.click("[data-pocket-sheet] button:last-of-type");
		await page.browser.wait(`document.querySelector("[data-pocket-sheet]") === null`);
		assert.equal(await glass(), "none");
	});

	it("leaves a desktop as it is, its composer too", async () => {
		await start(DESKTOP);
		await page.open(`/w/${pi}/${blog}/${sessions.帮我看看生日礼物}`);
		await shows("[data-coding-session] [data-composer]");
		assert.equal(
			await page.browser.evaluate(`document.querySelector("[data-pocket], [data-pocket-back]") === null`),
			true,
		);
		assert.deepEqual(page.browser.errors, []);
	});
});
