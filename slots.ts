// What a person chose, kept on this device.

import { arr, bool, oneOf, str } from "@earendil-works/pi-roam/v1";
import { plugin } from "@earendil-works/pi-roam/v1/web";

const pocketWeb = plugin("yuriliang.pocket");

/** Whether they want the full interface on this phone. */
export const FullInterface = pocketWeb.pageSlot<boolean>("full", {
	initial: false,
	stored: { version: 1, schema: bool() },
});

/** How the sessions are listed. */
export const Listed = pocketWeb.pageSlot<"time" | "project">("listed", {
	initial: "time",
	stored: { version: 1, schema: oneOf("time", "project") },
});

/** The projects unfolded in the list. */
export const Unfolded = pocketWeb.pageSlot<readonly string[]>("unfolded", {
	initial: [],
	stored: { version: 1, schema: arr(str()) },
});
