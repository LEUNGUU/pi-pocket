// The app: the list, and over it the session (or the new session screen) the address names. The list stays mounted under
// it, so a swipe back shows it at once, where it was.

import { checkValue, PI_WORKSPACE, type SessionId, sessionOf, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type AppProps, type RouteShape, useLinks, useRegistry, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { HostPhoneRail, useChrome } from "@earendil-works/pi-roam/v1/web/chrome";
import { SessionFrame, StartComposer } from "@earendil-works/pi-roam/v1/web/coding";
import { type CSSProperties, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Back, BackButton } from "./back.tsx";
import { PocketApp } from "./contract.ts";
import { List } from "./list.tsx";
import styles from "./pocket.module.css";
import { freeSideways, type Slide, slide } from "./slide.ts";

/** This app's piece of the address: the list or the place's session, or a new session in a place. */
export type PocketRoute = { readonly kind: "main" } | { readonly kind: "new"; readonly place: WorkspaceId };

const NEW = "~new";

export const pocketRoute: RouteShape<PocketRoute> = {
	parse: ([first, place, ...rest]) => {
		if (first === undefined) return { value: { kind: "main" }, inner: [] };
		// The address is a trust boundary.
		if (first !== NEW || place === undefined || rest.length > 0 || checkValue(WorkspaceId, place) !== undefined)
			return undefined;
		return { value: { kind: "new", place: place as WorkspaceId }, inner: [] };
	},
	format: (value) => (value.kind === "main" ? [] : [NEW, value.place]),
};

/** What covers the list. */
type Front =
	| { readonly kind: "session"; readonly session: SessionId }
	| { readonly kind: "new"; readonly place: WorkspaceId };

const INFO = ["info"] as const;
/** Left to the system's own Back gesture, from the screen's edge (px). */
const EDGE = 28;
/** How long a screen sent away waits for the address to follow. */
const STUCK_MS = 1_500;

export function Pocket({ path, route }: AppProps<PocketRoute>) {
	useChrome(false);
	const pi = useWorkspace(path.length === 0 ? PI_WORKSPACE : undefined, INFO);
	const root = path[0]?.workspace ?? (pi.kind === "ready" ? pi.held.data.info.workspace : undefined);
	const last = path.at(-1);
	const session = last?.kind === SessionWorkspace.name ? sessionOf(last.workspace) : undefined;
	return root === undefined ? null : <Screens root={root} session={session} value={route.value} />;
}

function Screens({
	root,
	session,
	value,
}: {
	readonly root: WorkspaceId;
	readonly session: SessionId | undefined;
	readonly value: PocketRoute;
}) {
	const links = useLinks();
	// Where a host laid over the page (Radius on a phone) leaves room for a button of ours, from the left (px).
	const corner = useRegistry(HostPhoneRail) ?? undefined;
	const front = useMemo<Front | undefined>(
		() =>
			value.kind === "new"
				? { kind: "new", place: value.place }
				: session === undefined
					? undefined
					: { kind: "session", session },
		[value, session],
	);
	// The screen leaving is still drawn until it is gone.
	const [shown, setShown] = useState(front);
	if (front !== undefined && front !== shown) setShown(front);
	// Whether the list is the history's step before the screen: Back then goes there, else the list takes its place.
	const fromList = useRef(false);
	const was = useRef(front);
	useEffect(() => {
		if (was.current === undefined && front !== undefined) fromList.current = true;
		if (front === undefined) fromList.current = false;
		was.current = front;
	}, [front]);
	const goBack = useCallback(() => {
		if (fromList.current) history.back();
		else links.replace({ kind: "workspace", workspace: root }, { kind: "app", app: PocketApp });
	}, [links, root]);
	const [unread, setUnread] = useState(0);
	const [docked, setDocked] = useState(false);
	const back = useMemo(() => ({ go: goBack, docked: setDocked, unread }), [goBack, unread]);
	const screen = useRef<HTMLDivElement>(null);
	const under = useRef<HTMLDivElement>(null);
	const open = front !== undefined;
	const latest = useRef({ goBack, open });
	useLayoutEffect(() => {
		latest.current = { goBack, open };
	});
	const sliding = useRef<Slide>(undefined);
	useLayoutEffect(() => {
		const [over, below] = [screen.current!, under.current!];
		const made = slide(over, {
			axis: "x",
			edge: EDGE,
			free: (target) => freeSideways(target, over),
			paint: (at, width) => {
				delete over.dataset.still;
				over.style.visibility = "visible";
				over.style.transform = `translateX(${at}px)`;
				below.style.transform = `translateX(${(-22 * (width - at)) / width}%)`;
				below.style.opacity = String(0.45 + (0.55 * at) / width);
			},
			rested: (here) => {
				over.dataset.still = "";
				if (here !== latest.current.open) {
					// Sent away before the address changed: it waits there, and comes back should that never happen.
					setTimeout(() => {
						if (latest.current.open) made.go(true);
					}, STUCK_MS);
					return;
				}
				over.style.cssText = below.style.cssText = "";
				if (!here) setShown(undefined);
			},
			away: () => latest.current.goBack(),
		});
		made.go(latest.current.open, true);
		sliding.current = made;
		return made.stop;
	}, []);
	// Before the page draws the new address: the screen starts from where it was.
	useLayoutEffect(() => {
		sliding.current?.go(open);
		if (!open && screen.current?.dataset.still === "") {
			// Sent away by a finger and gone before the address was: it is let go here.
			screen.current.style.cssText = under.current!.style.cssText = "";
			setShown(undefined);
		}
	}, [open]);
	return (
		<div
			className={styles.app}
			data-corner={corner === undefined ? undefined : ""}
			data-pocket={front?.kind ?? "list"}
			style={corner === undefined ? undefined : ({ "--corner": `${corner}px` } as CSSProperties)}
		>
			<div className={styles.under} inert={front !== undefined} ref={under}>
				<List corner={corner !== undefined} onUnread={setUnread} root={root} />
			</div>
			<div
				className={styles.front}
				data-open={front === undefined ? undefined : ""}
				inert={front === undefined}
				ref={screen}
			>
				<Back.Provider value={back}>
					{shown === undefined ? null : shown.kind === "session" ? (
						<SessionFrame key={shown.session} session={shown.session} />
					) : (
						<div className={styles.start} key={shown.place}>
							<StartComposer
								onStarted={(made) =>
									links.replace({ kind: "workspace", workspace: made }, { kind: "app", app: PocketApp })
								}
								place={shown.place}
							/>
						</div>
					)}
					{shown === undefined || docked ? null : <BackButton at="floating" />}
					{shown === undefined || corner === undefined ? null : <BackButton at="corner" />}
				</Back.Provider>
			</div>
		</div>
	);
}
