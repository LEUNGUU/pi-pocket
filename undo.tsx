// What stands above the dock for a while once a session was archived: the way to have it back.

import type { SelectionRow, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ErrorLine, useAction, useMessages, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useRef } from "react";
import { messages } from "./messages.ts";
import styles from "./pocket.module.css";

const NO_READ = [] as const;
const STAYS_MS = 7_000;

export function Undo({ row, onDone }: { readonly row: SelectionRow<WorkspaceId>; readonly onDone: () => void }) {
	const { t } = useMessages(messages);
	const above = useWorkspace(row.parent, NO_READ);
	const restore = above.kind === "ready" ? above.held.can.move : undefined;
	const action = useAction(above.kind === "ready" ? above.held : undefined);
	const latest = useRef(onDone);
	useEffect(() => {
		latest.current = onDone;
	});
	// A refusal stays until it is read; a restore under way isn't cut off.
	const busy = action.pending || action.error !== undefined;
	useEffect(() => {
		if (busy) return;
		const timer = setTimeout(() => latest.current(), STAYS_MS);
		return () => clearTimeout(timer);
	}, [busy]);
	return (
		<output className={styles.undo} data-pocket-undo="">
			<span>{action.error === undefined ? t("archived", row.name) : <ErrorLine text={action.error} />}</span>
			<button
				disabled={restore === undefined || action.pending}
				onClick={() =>
					void action
						.run((ctx) => restore!.archiveWorkspace({ workspace: row.row, archived: false }, ctx))
						.then((done) => (done.kind === "done" ? onDone() : undefined))
				}
				type="button"
			>
				{t("undo")}
			</button>
		</output>
	);
}
