// The app's id and the lists it shows, each kept by the server for whoever looks.

import { attention, bool, marked, plugin } from "@earendil-works/pi-roam/v1";
import { Project } from "@earendil-works/pi-roam/v1/coding";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { pocketPlugin } from "./plugin.ts";

export const PocketApp = pocketPlugin.app("app");

/** The coding app's own pin mark (`pi.coding.pinned`), named again here: a session pinned in one is pinned in both. */
export const Pinned = plugin("pi.coding").mark("pinned", bool(), false);

const NEWEST = [{ by: "touchedAt", dir: "desc" }] as const;

/** Every session the person may open, the latest active first. */
export const Sessions = pocketPlugin.selection("sessions", {
	kinds: [SessionWorkspace],
	depth: "below",
	sort: [...NEWEST],
});

/** The pinned ones, and those waiting for a person: wanted at the top however old they are. */
export const PinnedSessions = pocketPlugin.selection("pinned", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: marked(Pinned, true),
	sort: [...NEWEST],
});
export const WaitingSessions = pocketPlugin.selection("waiting", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: attention("needs-you"),
	sort: [...NEWEST],
});

export const Projects = pocketPlugin.selection("projects", {
	kinds: [Project],
	depth: "below",
	sort: [{ by: "name", dir: "asc" }],
});
