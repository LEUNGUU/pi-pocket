// The list: what waits for the person, then every session, by time or by project; the search; and "Me". Its controls
// stand at the screen's foot, where a thumb is.

import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import { type SearchHit, SessionSearch } from "@earendil-works/pi-roam/v1/search";
import {
	AddIcon,
	ChevronRightIcon,
	CloseIcon,
	ComputerIcon,
	ErrorLine,
	homePath,
	PageConnection,
	type PagedHold,
	PersonIcon,
	PlugConnectIcon,
	SearchIcon,
	SettingsIcon,
	useAction,
	useHeld,
	useLinkHref,
	useLinks,
	useMessages,
	usePageSlot,
	useRegistry,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { MeModalRoute } from "@earendil-works/pi-roam/v1/web/chrome";
import { openModalRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { markOf, type SessionStatus } from "@earendil-works/pi-roam/v1/web/sessions";
import {
	type CSSProperties,
	memo,
	type PointerEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { PinnedSessions, PocketApp, Projects, Sessions, WaitingSessions } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pocket.module.css";
import { useWaiting } from "./requests.ts";
import { SessionSheet } from "./session-sheet.tsx";
import { huesOf, initialOf, runsOf, timeOf } from "./shown.ts";
import { FullInterface, Listed, Unfolded } from "./slots.ts";
import { Undo } from "./undo.tsx";
import { sessionOfWaiting, WaitingCard } from "./waiting.tsx";

type Row = SelectionRow<WorkspaceId>;
const NO_ROWS: readonly Row[] = [];
const NO_READ = [] as const;
/** At most this many sessions are loaded for the projects and the search. */
const ALL = 1_000;
const LONG_PRESS_MS = 420;

const rowsOf = (list: PagedHold<Row>) => (list.kind === "ready" ? list.rows : NO_ROWS);

export function List({
	root,
	corner,
	onUnread,
}: {
	readonly root: WorkspaceId;
	/** Whether "Me" stands in the corner a host leaves at the page's top, else in the dock. */
	readonly corner: boolean;
	readonly onUnread: (count: number) => void;
}) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const under = { workspace: root, screen: PocketApp };
	const sessions = useSelection(Sessions, under);
	const pinnedRows = rowsOf(useSelection(PinnedSessions, under));
	const waitingRows = rowsOf(useSelection(WaitingSessions, under));
	const projects = rowsOf(useSelection(Projects, under));
	const waiting = useWaiting();
	const [listed, setListed] = usePageSlot(Listed);
	const [me, setMe] = useState(false);
	const [query, setQuery] = useState<string>();
	const [held, setHeld] = useState<Row>();
	const [archived, setArchived] = useState<Row>();
	const [scrolled, setScrolled] = useState(false);
	const scroller = useRef<HTMLDivElement>(null);
	const now = useNow();

	const rows = useMemo(() => {
		const byId = new Map([...pinnedRows, ...waitingRows, ...rowsOf(sessions)].map((row) => [row.row, row]));
		return [...byId.values()].sort((a, b) => b.touchedAt - a.touchedAt);
	}, [pinnedRows, waitingRows, sessions]);
	const places = useMemo(() => [...new Set(rows.map(({ parent }) => parent))], [rows]);
	const names = useTargetNames({ workspaces: places }).workspaces;
	const nameOf = useCallback((place: WorkspaceId) => names.get(place)?.name ?? "", [names]);
	const pinned = useMemo(() => new Set<string>(pinnedRows.map(({ row }) => row)), [pinnedRows]);
	const asked = useMemo(() => new Set<string>(waiting.map(sessionOfWaiting)), [waiting]);
	const statusOf = useCallback(
		(row: Row): Status => (row.attention === "needs-you" || asked.has(row.row) ? "waiting" : markOf(row)),
		[asked],
	);
	const running = rows.filter((row) => statusOf(row) === "working").length;
	const waits = rows.filter((row) => statusOf(row) === "waiting").length;
	const unread = rows.filter((row) => statusOf(row) === "unread").length + waits;
	useEffect(() => onUnread(unread), [onUnread, unread]);

	const byProject = listed === "project" && !me;
	const searching = query !== undefined;
	const loading = useMore(sessions, byProject || searching, scroller);

	const hrefOf = useCallback(
		(session: WorkspaceId) => links.href({ kind: "workspace", workspace: session }, { kind: "app", app: PocketApp }),
		[links],
	);
	const start = useCallback(
		(place: WorkspaceId) =>
			links.open({ kind: "workspace", workspace: root }, { kind: "app", app: PocketApp, piece: ["~new", place] }),
		[links, root],
	);
	const hues = useMemo(() => huesOf([root, ...projects.map(({ row }) => row), ...places]), [root, projects, places]);
	const list = { hues, hrefOf, statusOf, onHold: setHeld, now };
	const top = () => scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
	const show = (next: "time" | "project") => {
		if (!me && next === listed) return top();
		setListed(next);
		setMe(false);
		if (scroller.current !== null) scroller.current.scrollTop = 0;
	};
	const meButton = (
		<button
			aria-label={t("me")}
			aria-pressed={me}
			className={corner ? styles.corner : styles.tool}
			data-pocket-me=""
			onClick={() => {
				setQuery(undefined);
				// In the corner it is there and back: the list's own buttons are far from it.
				setMe(!(corner && me));
			}}
			type="button"
		>
			<PersonIcon />
		</button>
	);
	const title = t(me ? "me" : "sessions");
	const connection = useRegistry(PageConnection);
	const offline = connection !== undefined && connection !== "connected";
	const cards = waiting.map((each) => {
		const session = rows.find(({ row }) => row === sessionOfWaiting(each));
		return (
			<WaitingCard
				href={hrefOf(sessionOfWaiting(each))}
				key={each.request}
				place={session === undefined ? each.place : nameOf(session.parent)}
				title={session?.name ?? each.asker}
				waiting={each}
			/>
		);
	});
	return (
		<>
			<div className={styles.mini} data-on={scrolled ? "" : undefined}>
				{title}
			</div>
			<div
				className={styles.scroll}
				data-pocket-list={me ? "me" : listed}
				onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 58)}
				ref={scroller}
			>
				<header className={styles.big}>
					<h1>{title}</h1>
					<p>
						{offline ? (
							t("connecting")
						) : me ? null : (
							<>
								{waits > 0 ? <b>{t("waiting", waits)}</b> : t("noneWaiting")}
								{running > 0 ? <span>{t("running", running)}</span> : null}
							</>
						)}
					</p>
				</header>
				{me ? (
					<Me root={root} />
				) : searching ? (
					<Found list={list} nameOf={nameOf} query={query.trim()} rows={rows} />
				) : (
					<>
						{cards}
						{byProject ? (
							<ByProject
								list={list}
								nameOf={nameOf}
								pinned={pinned}
								places={[
									...projects.map((project) => ({ id: project.row, name: project.name })),
									...places.map((id) => ({ id, name: nameOf(id) })),
								]}
								rows={rows}
								start={start}
							/>
						) : (
							runsOf(
								rows.filter(({ row }) => !asked.has(row)),
								pinned,
								now,
							).map(({ run, rows }) => (
								<section key={run}>
									<h2 className={styles.label}>{t(run)}</h2>
									<div className={styles.group}>
										{rows.map((row) => (
											<SessionRow key={row.row} list={list} place={nameOf(row.parent)} row={row} />
										))}
									</div>
								</section>
							))
						)}
						{sessions.kind === "failed" ? <ErrorLine text={sessions.error} /> : null}
						{sessions.kind === "loading" || loading ? <p className={styles.none}>{t("loading")}</p> : null}
						{sessions.kind === "ready" && rows.length === 0 && !byProject ? (
							<p className={styles.none}>{t("empty")}</p>
						) : null}
					</>
				)}
			</div>
			{corner ? meButton : null}
			<div className={styles.fade} />
			{archived === undefined ? null : (
				<Undo key={archived.row} onDone={() => setArchived(undefined)} row={archived} />
			)}
			<div className={styles.dock}>
				<div className={styles.capsule}>
					{searching ? (
						<>
							<span className={styles.lens}>
								<SearchIcon />
							</span>
							<input
								aria-label={t("search")}
								// The press that opened it asked for the keyboard.
								// biome-ignore lint/a11y/noAutofocus: see above
								autoFocus
								data-pocket-query=""
								onChange={(event) => setQuery(event.currentTarget.value)}
								placeholder={t("search")}
								value={query}
							/>
							<button
								aria-label={t("searchClose")}
								className={styles.tool}
								onClick={() => setQuery(undefined)}
								type="button"
							>
								<CloseIcon />
							</button>
						</>
					) : (
						<>
							{/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring a form's look */}
							<div
								aria-label={t("listed")}
								className={styles.segments}
								data-at={me ? "me" : listed}
								role="group"
							>
								<span className={styles.thumb} />
								<button aria-pressed={!me && listed === "time"} onClick={() => show("time")} type="button">
									{t("byTime")}
								</button>
								<button aria-pressed={byProject} onClick={() => show("project")} type="button">
									{t("byProject")}
								</button>
							</div>
							<button
								aria-label={t("search")}
								className={styles.tool}
								data-pocket-search=""
								onClick={() => {
									setMe(false);
									setQuery("");
								}}
								type="button"
							>
								<SearchIcon />
							</button>
							{corner ? null : meButton}
						</>
					)}
				</div>
				<button
					aria-label={t("fresh")}
					className={styles.fresh}
					data-pocket-new=""
					onClick={() => start(root)}
					type="button"
				>
					<AddIcon />
				</button>
			</div>
			{held === undefined ? null : (
				<SessionSheet
					onArchived={() => setArchived(held)}
					onClose={() => setHeld(undefined)}
					pinned={pinned.has(held.row)}
					place={nameOf(held.parent)}
					row={held}
				/>
			)}
		</>
	);
}

type Status = SessionStatus | "waiting";

/** What every row needs of the list. */
type OfList = {
	readonly hues: ReadonlyMap<string, number>;
	readonly hrefOf: (session: WorkspaceId) => string;
	readonly statusOf: (row: Row) => Status;
	readonly onHold: (row: Row) => void;
	readonly now: number;
};

const SAID = {
	waiting: "isWaiting",
	working: "isRunning",
	failed: "isFailed",
	unread: "isUnread",
} as const;

const SessionRow = memo(function SessionRow({
	row,
	place,
	list,
	children,
}: {
	readonly row: Row;
	/** Its project's name; none where the row stands under it. */
	readonly place?: string;
	readonly list: OfList;
	/** What its second line says instead of its status. */
	readonly children?: ReactNode;
}) {
	const { t, locale } = useMessages(messages);
	const press = useLongPress(() => list.onHold(row));
	const status = list.statusOf(row);
	const said = children ?? (status === "idle" ? undefined : t(SAID[status]));
	return (
		<a
			className={styles.row}
			data-pocket-session={row.row}
			data-status={status}
			href={list.hrefOf(row.row)}
			{...press}
		>
			<Icon hue={list.hues.get(row.parent)} name={row.name} running={status === "working"} />
			<span className={styles.text}>
				<span className={styles.line}>
					<span className={styles.name}>{row.name}</span>
					<time>{timeOf(row.touchedAt, list.now, locale)}</time>
				</span>
				{said === undefined && !place ? null : (
					<span className={styles.line}>
						<span className={styles.sub}>
							{place ? <i>{place}</i> : null}
							<span className={status === "working" ? styles.sweep : undefined}>{said}</span>
						</span>
						{status === "idle" || status === "working" ? null : <span className={styles.dot} />}
					</span>
				)}
			</span>
		</a>
	);
});

/** A session's round icon: its name's character in its project's colour, a ring going round while it works. */
function Icon({
	name,
	hue,
	running = false,
}: {
	readonly name: string;
	readonly hue: number | undefined;
	readonly running?: boolean;
}) {
	return (
		<span aria-hidden="true" className={styles.icon} style={{ "--hue": hue } as CSSProperties}>
			{initialOf(name)}
			{running ? (
				<svg aria-hidden="true" className={styles.ring} viewBox="0 0 52 52">
					<circle cx="26" cy="26" pathLength="100" r="24.5" />
				</svg>
			) : null}
		</span>
	);
}

function ByProject({
	places,
	rows,
	pinned,
	nameOf,
	list,
	start,
}: {
	readonly places: readonly { readonly id: WorkspaceId; readonly name: string }[];
	readonly rows: readonly Row[];
	readonly pinned: ReadonlySet<string>;
	readonly nameOf: (place: WorkspaceId) => string;
	readonly list: OfList;
	readonly start: (place: WorkspaceId) => void;
}) {
	const { t } = useMessages(messages);
	const [unfolded, setUnfolded] = usePageSlot(Unfolded);
	const groups = new Map<WorkspaceId, Row[]>();
	for (const row of rows) groups.set(row.parent, [...(groups.get(row.parent) ?? []), row]);
	// The project last worked in first; the ones without a session last, by name.
	const latest = (id: WorkspaceId) => groups.get(id)?.[0]?.touchedAt ?? 0;
	const order = [...new Map(places.map((place) => [place.id, place])).values()].sort(
		(a, b) => latest(b.id) - latest(a.id),
	);
	return order.map(({ id, name }) => {
		const inside = [...(groups.get(id) ?? [])].sort((a, b) => Number(pinned.has(b.row)) - Number(pinned.has(a.row)));
		const open = unfolded.includes(id);
		const statuses = inside.map(list.statusOf);
		const news = (["waiting", "failed", "unread"] as const).find((status) => statuses.includes(status));
		const shown = name || nameOf(id);
		return (
			<section className={styles.project} data-pocket-project={id} data-status={news} key={id}>
				<div className={styles.head}>
					<button
						aria-expanded={open}
						onClick={() => setUnfolded(open ? unfolded.filter((each) => each !== id) : [...unfolded, id])}
						type="button"
					>
						<span
							aria-hidden="true"
							className={styles.tile}
							style={{ "--hue": list.hues.get(id) } as CSSProperties}
						>
							{initialOf(shown)}
						</span>
						<span className={styles.text}>
							<b>{shown}</b>
							<small>
								{t("count", inside.length)}
								{news === undefined ? null : <span>{t(SAID[news])}</span>}
							</small>
						</span>
						{news === undefined ? null : <span className={styles.dot} />}
						<ChevronRightIcon />
					</button>
					<button aria-label={t("freshIn", shown)} className={styles.add} onClick={() => start(id)} type="button">
						<AddIcon />
					</button>
				</div>
				<div className={styles.fold} data-open={open ? "" : undefined} inert={!open}>
					<div>
						{inside.map((row) => (
							<SessionRow key={row.row} list={list} row={row} />
						))}
					</div>
				</div>
			</section>
		);
	});
}

/** Sessions by name or project, then by what was said in them. */
function Found({
	query,
	rows,
	nameOf,
	list,
}: {
	readonly query: string;
	readonly rows: readonly Row[];
	readonly nameOf: (place: WorkspaceId) => string;
	readonly list: OfList;
}) {
	const { t } = useMessages(messages);
	const words = query.toLowerCase().split(/\s+/).filter(Boolean);
	const named = rows.filter((row) => {
		const text = `${row.name} ${nameOf(row.parent)}`.toLowerCase();
		return words.every((word) => text.includes(word));
	});
	const said = useSaid(query);
	const hits = new Map<string, SearchHit>();
	for (const hit of said ?? []) if (!hits.has(hit.session)) hits.set(hit.session, hit);
	const found = rows.filter((row) => hits.has(row.row) && !named.includes(row));
	if (named.length === 0 && found.length === 0)
		return <p className={styles.none}>{said === undefined ? t("loading") : t("notFound", query)}</p>;
	return (
		<>
			{named.length === 0 ? null : (
				<div className={styles.group}>
					{named.map((row) => (
						<SessionRow key={row.row} list={list} place={nameOf(row.parent)} row={row} />
					))}
				</div>
			)}
			{found.length === 0 ? null : (
				<>
					<h2 className={styles.label}>{t("inMessages")}</h2>
					<div className={styles.group}>
						{found.map((row) => (
							<SessionRow key={row.row} list={list} row={row}>
								{hits.get(row.row)!.snippet}
							</SessionRow>
						))}
					</div>
				</>
			)}
		</>
	);
}

/** The messages holding `query`, best first; `undefined` while they are looked for. */
function useSaid(query: string): readonly SearchHit[] | undefined {
	const hold = useHeld(SessionSearch, {}, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const { overlap } = useAction(held);
	const [answer, setAnswer] = useState<{ readonly query: string; readonly hits: readonly SearchHit[] }>();
	useEffect(() => {
		if (held === undefined || query === "") return;
		let current = true;
		const timer = setTimeout(() => {
			void overlap((ctx) => held.plain.search({ query, limit: 50 }, ctx)).then((reply) => {
				if (current) setAnswer({ query, hits: reply.kind === "done" ? reply.value : [] });
			});
		}, 250);
		return () => {
			current = false;
			clearTimeout(timer);
		};
	}, [held, query, overlap]);
	if (query === "" || hold.kind === "failed" || hold.kind === "unavailable") return [];
	return answer?.query === query ? answer.hits : undefined;
}

function Me({ root }: { readonly root: WorkspaceId }) {
	const { t } = useMessages(messages);
	const links = useLinks();
	const based = useLinkHref();
	const [, setFull] = usePageSlot(FullInterface);
	const target = { kind: "workspace", workspace: root } as const;
	return (
		<nav className={styles.group}>
			<button className={styles.item} onClick={() => openModalRoute(MeModalRoute)} type="button">
				<PersonIcon />
				<b>{t("meSettings")}</b>
				<ChevronRightIcon />
			</button>
			<a className={styles.item} href={links.href(target, { kind: "settings" })}>
				<SettingsIcon />
				<b>{t("piSettings")}</b>
				<ChevronRightIcon />
			</a>
			<a className={styles.item} href={based(homePath([], "pi.chrome.plugins" as typeof PocketApp))}>
				<PlugConnectIcon />
				<b>{t("plugins")}</b>
				<ChevronRightIcon />
			</a>
			<button
				className={styles.item}
				data-pocket-full=""
				onClick={() => {
					setFull(true);
					links.open(target, { kind: "app", app: CodingApp });
				}}
				type="button"
			>
				<ComputerIcon />
				<b>{t("full")}</b>
				<ChevronRightIcon />
			</button>
		</nav>
	);
}

/** Loads on: all of it while `all`, else as the reader nears the end. Whether it is loading. */
function useMore(list: PagedHold<Row>, all: boolean, scroller: { readonly current: HTMLElement | null }): boolean {
	const { pending, run } = useAction();
	const more = list.kind === "ready" && list.moreAfter ? list.more : undefined;
	const count = list.kind === "ready" ? list.rows.length : 0;
	useEffect(() => {
		const element = scroller.current;
		if (more === undefined || element === null || pending) return;
		const near = () => element.scrollHeight - element.scrollTop - element.clientHeight < 600;
		const load = () => {
			if ((all && count < ALL) || near()) void run((ctx) => more(ctx));
		};
		load();
		element.addEventListener("scroll", load, { passive: true });
		return () => element.removeEventListener("scroll", load);
	}, [more, all, count, pending, run, scroller]);
	return pending;
}

/** The time, moving on each minute. */
function useNow(): number {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), 60_000);
		return () => clearInterval(timer);
	}, []);
	return now;
}

/** A finger resting on a link: `held` runs instead of the link and of the browser's own menu. */
function useLongPress(held: () => void) {
	const press = useRef<{ timer?: ReturnType<typeof setTimeout>; x: number; y: number; done: boolean }>({
		x: 0,
		y: 0,
		done: false,
	});
	const stop = () => clearTimeout(press.current.timer);
	useEffect(() => () => clearTimeout(press.current.timer), []);
	return {
		onPointerDown: (event: PointerEvent) => {
			stop();
			press.current = {
				x: event.clientX,
				y: event.clientY,
				done: false,
				timer: setTimeout(() => {
					press.current.done = true;
					navigator.vibrate?.(8);
					held();
				}, LONG_PRESS_MS),
			};
		},
		onPointerMove: (event: PointerEvent) => {
			if (Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > 10) stop();
		},
		onPointerUp: stop,
		onPointerCancel: stop,
		onContextMenu: (event: { preventDefault(): void }) => event.preventDefault(),
		onClickCapture: (event: { preventDefault(): void; stopPropagation(): void }) => {
			if (!press.current.done) return;
			press.current.done = false;
			event.preventDefault();
			event.stopPropagation();
		},
		draggable: false,
	};
}
