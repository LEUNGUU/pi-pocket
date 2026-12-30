// What waits for the person: the open requests of their Inbox they may answer, read again whenever the Inbox changes.

import { RequestInbox, type RequestInboxPage, type Static } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";

export type Waiting = Static<typeof RequestInboxPage>["rows"][number];

const NONE: readonly Waiting[] = [];
const READ = ["revision"] as const;

export function useWaiting(): readonly Waiting[] {
	const hold = useHeld(RequestInbox, {}, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const { overlap } = useAction(held);
	const [rows, setRows] = useState(NONE);
	useEffect(() => {
		if (held === undefined || revision === undefined) return;
		let current = true;
		void overlap((ctx) => held.plain.actionablePage({ limit: 20 }, ctx)).then((reply) => {
			// One request may ask the same person only while their session is there to go to.
			if (current && reply.kind === "done")
				setRows(reply.value.rows.filter(({ conversation }) => conversation !== undefined));
		});
		return () => {
			current = false;
		};
	}, [held, revision, overlap]);
	return rows;
}
