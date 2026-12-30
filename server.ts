import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveSelections } from "@earendil-works/pi-roam/v1/server";
import { PinnedSessions, Projects, Sessions, WaitingSessions } from "./contract.ts";

export default defineFacet((host) => {
	serveSelections(host, [Sessions, PinnedSessions, WaitingSessions, Projects]);
});
