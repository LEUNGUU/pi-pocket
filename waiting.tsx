// The card of something that waits for the person: a question with a few short choices is answered in place, anything
// else in its session.

import { checkValue, Question, Request, type Static, sessionOf } from "@earendil-works/pi-roam/v1";
import { ChevronRightIcon, ErrorLine, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import { messages } from "./messages.ts";
import styles from "./pocket.module.css";
import type { Waiting } from "./requests.ts";

const NO_READ = [] as const;
/** The longest choice that fits a button, and how many buttons. */
const SHORT = 14;
const FEW = 3;

export function WaitingCard({
	waiting,
	title,
	place,
	href,
}: {
	readonly waiting: Waiting;
	readonly title: string;
	readonly place: string;
	readonly href: string;
}) {
	const { t } = useMessages(messages);
	const question = questionOf(waiting);
	const choices = question?.choices;
	const inPlace = choices !== undefined && choices.length <= FEW && choices.every((choice) => choice.length <= SHORT);
	return (
		<article className={styles.ask} data-pocket-waiting={waiting.request}>
			<a className={styles.who} href={href}>
				<span>{place === "" ? title : `${title} · ${place}`}</span>
				<ChevronRightIcon />
			</a>
			<h2>{question?.question ?? (waiting.description || waiting.why)}</h2>
			{inPlace ? (
				<Choices choices={choices} waiting={waiting} />
			) : (
				<div className={styles.acts}>
					<a className={styles.main} href={href}>
						{t("open")}
					</a>
				</div>
			)}
		</article>
	);
}

function Choices({ waiting, choices }: { readonly waiting: Waiting; readonly choices: readonly string[] }) {
	const hold = useHeld(Request, { request: waiting.request }, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const respond = held?.can.respond;
	const action = useAction(held);
	return (
		<>
			<div className={styles.acts}>
				{choices.map((choice) => (
					<button
						disabled={respond === undefined || action.pending}
						key={choice}
						onClick={() => void action.run((ctx) => respond!.answer({ answer: { text: choice } }, ctx))}
						type="button"
					>
						{choice}
					</button>
				))}
			</div>
			<ErrorLine text={action.error} />
		</>
	);
}

/** The question `waiting` asks, if it is one. */
function questionOf(waiting: Waiting): Static<typeof Question.input> | undefined {
	if (waiting.type !== Question.name || checkValue(Question.input, waiting.input) !== undefined) return undefined;
	return waiting.input as Static<typeof Question.input>;
}

export const sessionOfWaiting = ({ conversation }: Waiting) => sessionOf(conversation!.session);
