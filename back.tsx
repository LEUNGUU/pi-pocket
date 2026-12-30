// Back to the list, within a thumb's reach: at the start of the composer's footer, or floating where no composer shows
// (a session that can only be read, the new session screen).

import { ChevronLeftIcon, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { ComposerFooterViewProps } from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, useContext, useEffect } from "react";
import { messages } from "./messages.ts";
import styles from "./pocket.module.css";

/** Given below this app's session screen: `go` leaves it, `docked` says that a footer shows the button. */
export const Back = createContext<
	{ readonly go: () => void; readonly docked: (docked: boolean) => void; readonly unread: number } | undefined
>(undefined);

/** The composer's footer everywhere: as it was, with Back before it in this app. */
export function FooterWithBack(props: ComposerFooterViewProps) {
	const { BuiltIn } = props;
	const docked = useContext(Back)?.docked;
	useEffect(() => {
		docked?.(true);
		return () => docked?.(false);
	}, [docked]);
	return (
		<>
			{docked === undefined ? null : <BackButton />}
			<BuiltIn {...props} />
		</>
	);
}

export function BackButton({ at = "footer" }: { readonly at?: "footer" | "floating" | "corner" }) {
	const back = useContext(Back);
	const { t } = useMessages(messages);
	if (back === undefined) return null;
	return (
		<button
			aria-label={t("back")}
			className={
				at === "corner" ? styles.corner : at === "floating" ? `${styles.back} ${styles.floating}` : styles.back
			}
			data-pocket-back={at}
			onClick={back.go}
			type="button"
		>
			<ChevronLeftIcon />
			{at !== "corner" && back.unread > 0 ? (
				<span className={styles.count}>{back.unread > 9 ? "9+" : back.unread}</span>
			) : null}
		</button>
	);
}
