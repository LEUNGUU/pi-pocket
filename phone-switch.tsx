// Moves a phone from the coding app or Home to this app, for the whole page's life. Only where this app has a screen of
// its own for the address (the start, a place, a session): a settings page, a document or an exact message stays where
// it is. Someone who chose the full interface keeps it, with a button in the title bar to come back.

import { IconButton } from "@earendil-works/elanor-react";
import { PI_WORKSPACE, Pi } from "@earendil-works/pi-roam/v1";
import { CodingApp, Project } from "@earendil-works/pi-roam/v1/coding";
import { HomeApp } from "@earendil-works/pi-roam/v1/home";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	ChatBubbleIcon,
	slotOf,
	useHost,
	useLinks,
	useLocate,
	useMessages,
	useNarrowViewport,
	usePageSlot,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { TitleBarItem } from "@earendil-works/pi-roam/v1/web/chrome";
import { useDrawingApp, useRoute } from "@earendil-works/pi-roam/v1/web/kit";
import { useEffect, useSyncExternalStore } from "react";
import { PocketApp } from "./contract.ts";
import { messages } from "./messages.ts";
import { FullInterface } from "./slots.ts";

const INFO = ["info"] as const;
/** The kinds of places this app opens. */
const OPENED: readonly string[] = [Pi.name, Project.name, SessionWorkspace.name];

export function PhoneSwitch() {
	const phone = usePhone();
	const drawing = useDrawingApp();
	return phone && (drawing === CodingApp || drawing === HomeApp) ? <Switch /> : null;
}

function Switch() {
	const [full, setFull] = usePageSlot(FullInterface);
	const { ready, subscribe } = slotOf(useHost(), FullInterface);
	const known = useSyncExternalStore(subscribe, ready);
	const { t } = useMessages(messages);
	const links = useLinks();
	const route = useRoute();
	const pi = useWorkspace(PI_WORKSPACE, INFO);
	const home = pi.kind === "ready" ? pi.held.data.info.workspace : undefined;
	const at =
		route.kind === "home" && route.piece.length === 0
			? home
			: route.kind === "target" &&
					route.target.kind === "workspace" &&
					route.face.kind !== "settings" &&
					route.piece.length === 0
				? route.target.workspace
				: undefined;
	const located = useLocate(known && !full && at !== undefined ? { kind: "workspace", workspace: at } : undefined);
	const opened = located.kind === "ready" && OPENED.includes(located.path.at(-1)?.kind ?? "");
	useEffect(() => {
		if (at !== undefined && opened)
			links.replace({ kind: "workspace", workspace: at }, { kind: "app", app: PocketApp });
	}, [at, opened, links]);
	if (!known || !full || home === undefined) return null;
	return (
		<TitleBarItem id={PocketApp}>
			<IconButton
				aria-label={t("pocket")}
				density="compact"
				hierarchy="tertiary"
				onClick={() => {
					setFull(false);
					links.open({ kind: "workspace", workspace: at ?? home }, { kind: "app", app: PocketApp });
				}}
			>
				<ChatBubbleIcon />
			</IconButton>
		</TitleBarItem>
	);
}

/** A narrow page worked by touch: a phone, never a desktop's narrow window. */
function usePhone(): boolean {
	const touch = useSyncExternalStore(
		(changed) => {
			const query = matchMedia(TOUCH);
			query.addEventListener("change", changed);
			return () => query.removeEventListener("change", changed);
		},
		() => matchMedia(TOUCH).matches,
	);
	return useNarrowViewport() && touch;
}

const TOUCH = "(pointer: coarse)";
