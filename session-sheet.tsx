// What a long press on a session offers. A `<dialog>` of its own rather than Pi Roam's row sheet: that one needs the
// browser's Navigation API to know its history entry, which Safari doesn't always give a page in a frame (a Pi opened
// through Radius on an iPhone), and then never opens. Android's Back closes a dialog by itself.

import { MyMarks, type SelectionRow, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ArchiveIcon,
	CloseIcon,
	EditIcon,
	ErrorLine,
	KeepIcon,
	KeepOffIcon,
	useAction,
	useHeld,
	useMessages,
	useWorkspace,
} from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef, useState } from "react";
import { Pinned } from "./contract.ts";
import { messages } from "./messages.ts";
import styles from "./pocket.module.css";
import { type Slide, slide } from "./slide.ts";

const NO_READ = [] as const;

export function SessionSheet({
	row,
	place,
	pinned,
	onArchived,
	onClose,
}: {
	readonly row: SelectionRow<WorkspaceId>;
	readonly place: string;
	readonly pinned: boolean;
	readonly onArchived: () => void;
	/** It is gone from the screen. */
	readonly onClose: () => void;
}) {
	const { t } = useMessages(messages);
	const marks = useHeld(MyMarks, {}, NO_READ);
	const own = useWorkspace(row.row, NO_READ);
	const above = useWorkspace(row.parent, NO_READ);
	const rename = own.kind === "ready" ? own.held.can.rename : undefined;
	const archive = above.kind === "ready" ? above.held.can.move : undefined;
	const pin = useAction(marks.kind === "ready" ? marks.held : undefined);
	const change = useAction(own.kind === "ready" ? own.held : undefined);
	const move = useAction(above.kind === "ready" ? above.held : undefined);
	const [name, setName] = useState<string>();
	const dialog = useRef<HTMLDialogElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const scrim = useRef<HTMLDivElement>(null);
	const sliding = useRef<Slide>(undefined);
	useLayoutEffect(() => {
		dialog.current!.showModal();
		const [moved, shade] = [panel.current!, scrim.current!];
		const made = slide(moved, {
			axis: "y",
			// Past the screen's edge, not only its own height.
			size: () => dialog.current!.offsetHeight - moved.offsetTop,
			free: (target) => target.closest("input") === null,
			paint: (at, height) => {
				delete moved.dataset.still;
				moved.style.transform = `translateY(${at}px)`;
				shade.style.opacity = String(1 - Math.min(1, Math.max(0, at / height)));
			},
			rested: (here) => {
				moved.dataset.still = "";
				if (here) moved.style.transform = shade.style.opacity = "";
				else dialog.current?.close();
			},
			away: () => undefined,
		});
		// From below the screen, where it goes again.
		made.come();
		sliding.current = made;
		return made.stop;
	}, []);
	const close = () => sliding.current?.go(false);
	// Whether a press began beside the menu: the finger that opened it lifts there too, which closes nothing.
	const beside = useRef(false);
	const closeIf = (done: { readonly kind: string }) => {
		if (done.kind === "done") close();
	};
	return (
		<dialog
			aria-label={row.name}
			className={styles.sheet}
			data-pocket-sheet=""
			// Escape, and Android's Back.
			onCancel={(event) => {
				event.preventDefault();
				close();
			}}
			onClose={onClose}
			ref={dialog}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: Escape and the Close row do the same */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: as above */}
			<div
				className={styles.scrim}
				onClick={() => (beside.current ? close() : undefined)}
				onPointerDown={() => {
					beside.current = true;
				}}
				ref={scrim}
			/>
			<div className={styles.panel} ref={panel}>
				<header>
					<b>{row.name}</b>
					<small>{place}</small>
				</header>
				{name !== undefined && rename !== undefined ? (
					<form
						onSubmit={(event) => {
							event.preventDefault();
							if (name.trim() !== "")
								void change.run((ctx) => rename.setName({ name: name.trim() }, ctx)).then(closeIf);
						}}
					>
						<input
							aria-label={t("rename")}
							autoFocus
							disabled={change.pending}
							maxLength={200}
							onChange={(event) => setName(event.currentTarget.value)}
							value={name}
						/>
						<button disabled={change.pending || name.trim() === ""} type="submit">
							{t("save")}
						</button>
					</form>
				) : (
					<>
						{marks.kind !== "ready" ? null : (
							<button
								data-pocket-pin=""
								disabled={pin.pending}
								onClick={() =>
									void pin
										.run((ctx) =>
											marks.held.plain.set(
												{ workspace: row.row, row: row.row, mark: Pinned.name, value: !pinned },
												ctx,
											),
										)
										.then(closeIf)
								}
								type="button"
							>
								{pinned ? <KeepOffIcon /> : <KeepIcon />}
								{t(pinned ? "unpin" : "pin")}
							</button>
						)}
						{rename === undefined ? null : (
							<button data-pocket-rename="" onClick={() => setName(row.name)} type="button">
								<EditIcon />
								{t("rename")}
							</button>
						)}
						{archive === undefined ? null : (
							<button
								data-pocket-archive=""
								disabled={move.pending}
								onClick={() =>
									void move
										.run((ctx) => archive.archiveWorkspace({ workspace: row.row, archived: true }, ctx))
										.then((done) => {
											if (done.kind === "done") onArchived();
											closeIf(done);
										})
								}
								type="button"
							>
								<ArchiveIcon />
								{t("archive")}
							</button>
						)}
						<button onClick={close} type="button">
							<CloseIcon />
							{t("close")}
						</button>
					</>
				)}
				<ErrorLine text={pin.error ?? change.error ?? move.error} />
			</div>
		</dialog>
	);
}
