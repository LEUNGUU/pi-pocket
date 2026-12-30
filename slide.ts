// A panel that slides away along one axis and back, by a finger or by itself. While a finger is on it, it is where the
// finger is; let go, a spring takes it on at the finger's speed. It can be caught at any moment: a touch takes it from
// where it is on the screen. Everything that moves with it is painted from its one position.

/** How far a touch goes (px) before it is anybody's. */
const DECIDE = 8;
/** Nearer than this to its place (px) a touch meant what is on the panel, not the panel. */
const CAUGHT = 12;
/** The share of its size past which it goes away when let go at rest. */
const FAR = 0.4;
/** px/ms: faster than this goes that way wherever it is; the least that counts as turning back. */
const FLICK = 0.5;
const TURNED = 0.05;
/** The finger's speed is measured over its last moves (ms); one resting longer than `RESTED` has none. */
const WINDOW = 40;
const RESTED = 60;
/** The spring's pace (1/ms): critically damped, there in about 0.35 s, never past its end. */
const PACE = (2 * Math.PI) / 300;

export type Slide = {
	/** Moves it into place or away from where it is; at once with `now`, or where the person wants less motion. */
	readonly go: (open: boolean, now?: boolean) => void;
	/** Comes into place from away. */
	readonly come: () => void;
	readonly stop: () => void;
};

export function slide(
	panel: HTMLElement,
	{
		axis,
		size = () => (axis === "x" ? panel.offsetWidth : panel.offsetHeight),
		edge = 0,
		free = () => true,
		paint,
		rested,
		away,
	}: {
		/** It goes away rightward or downward. */
		readonly axis: "x" | "y";
		/** How far it goes to be out of sight (px): its own size unless said. */
		readonly size?: () => number;
		/** Touches this near the screen's side (px) are the system's. */
		readonly edge?: number;
		/** Whether nothing under a touch wants the drag itself. */
		readonly free?: (target: Element) => boolean;
		/** Draws everything for the panel `at` px from its place, of `size`. */
		readonly paint: (at: number, size: number) => void;
		/** It came to rest, in place or away: the styles `paint` set may go. */
		readonly rested: (open: boolean) => void;
		/** A finger sent it away; it is on its way already. */
		readonly away: () => void;
	},
): Slide {
	let at = 0;
	let open = true;
	let frame = 0;
	const rest = () => {
		cancelAnimationFrame(frame);
		frame = 0;
		at = open ? 0 : size();
		rested(open);
	};
	const settle = (velocity: number) => {
		cancelAnimationFrame(frame);
		const end = open ? 0 : size();
		const from = at - end;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches || (from === 0 && velocity === 0)) return rest();
		const push = velocity + PACE * from;
		let began: number | undefined;
		const step = (now: number) => {
			began ??= now;
			const t = now - began;
			const left = (from + push * t) * Math.exp(-PACE * t);
			// Near enough, or across: a screen has nothing beyond its place.
			if (Math.abs(left) < 0.75 || left * from < 0 || (from === 0 && t > 0)) return rest();
			at = end + left;
			paint(at, size());
			frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
	};

	let touch: { id: number; x: number; y: number; taken: boolean; from: number } | undefined;
	let moves: { at: number; t: number }[] = [];
	// A touch stays with the element it began on, also once a render took that out of the page (a transcript's loading
	// rows): its moves then reach nothing but that element.
	let target: Element | undefined;
	const orphaned = (event: Event) => {
		if (target?.isConnected) return;
		if (event.type === "touchmove") move(event as TouchEvent);
		else end(event as TouchEvent);
	};
	const follow = (next: Element | undefined) => {
		for (const type of ["touchmove", "touchend", "touchcancel"]) {
			target?.removeEventListener(type, orphaned);
			next?.addEventListener(type, orphaned, { passive: false });
		}
		target = next;
	};
	const take = (now: Touch, t: number) => {
		touch!.taken = true;
		touch!.x = now.clientX;
		touch!.y = now.clientY;
		touch!.from = at;
		moves = [{ at, t }];
	};
	const start = (event: TouchEvent) => {
		// A second finger is a pinch.
		if (event.touches.length !== 1) return drop();
		const now = event.changedTouches[0]!;
		const caught = open && frame !== 0 && at > CAUGHT;
		if (!open || (!caught && (now.clientX < edge || !free(event.target as Element)))) return;
		touch = { id: now.identifier, x: now.clientX, y: now.clientY, taken: false, from: 0 };
		follow(event.target as Element);
		if (!caught) return;
		cancelAnimationFrame(frame);
		frame = 0;
		take(now, event.timeStamp);
	};
	const move = (event: TouchEvent) => {
		const now = [...event.changedTouches].find(({ identifier }) => identifier === touch?.id);
		if (touch === undefined || now === undefined) return;
		if (!touch.taken) {
			const [x, y] = [now.clientX - touch.x, now.clientY - touch.y];
			const [along, across] = axis === "x" ? [x, Math.abs(y)] : [y, Math.abs(x)];
			if (Math.hypot(x, y) < DECIDE) return;
			const selecting = axis === "x" && document.getSelection()?.isCollapsed === false;
			if (along <= 0 || across > along * 0.7 || !event.cancelable || selecting) {
				touch = undefined;
				return;
			}
			cancelAnimationFrame(frame);
			frame = 0;
			// Measured from here, so nothing jumps by what the decision took.
			take(now, event.timeStamp);
		}
		if (event.cancelable) event.preventDefault();
		event.stopPropagation();
		const pulled = touch.from + (axis === "x" ? now.clientX - touch.x : now.clientY - touch.y);
		// Past its place it gives a little, less the further.
		at = pulled >= 0 ? pulled : (pulled * size() * 0.3) / (size() - 0.3 * pulled) / 2;
		moves = [...moves.filter(({ t }) => event.timeStamp - t <= WINDOW), { at, t: event.timeStamp }];
		paint(at, size());
	};
	/** Lets go: it stays or goes by where the finger was heading. */
	const drop = (event?: TouchEvent) => {
		const taken = touch?.taken === true;
		touch = undefined;
		follow(undefined);
		if (!taken) return;
		const [first, last] = [moves[0]!, moves.at(-1)!];
		const moving = event?.type === "touchend" && event.timeStamp - last.t <= RESTED && last.t > first.t;
		const velocity = moving ? (last.at - first.at) / (last.t - first.t) : 0;
		const leaves = event?.type === "touchend" && velocity > -TURNED && (velocity > FLICK || at > size() * FAR);
		if (leaves) {
			open = false;
			away();
		}
		settle(velocity);
	};
	const end = (event: TouchEvent) => {
		if ([...event.changedTouches].some(({ identifier }) => identifier === touch?.id)) drop(event);
	};

	const options = { capture: true, passive: false };
	panel.addEventListener("touchstart", start, options);
	panel.addEventListener("touchmove", move, options);
	panel.addEventListener("touchend", end, options);
	panel.addEventListener("touchcancel", end, options);
	return {
		go: (next, now = false) => {
			// Already on its way there (a finger sent it): its speed is its own.
			if (next === open && !now) return;
			const placed = frame === 0 && touch?.taken !== true;
			if (placed) at = open ? 0 : size();
			open = next;
			touch = undefined;
			if (now) return rest();
			paint(at, size());
			settle(0);
		},
		come: () => {
			at = size();
			open = true;
			paint(at, at);
			settle(0);
		},
		stop: () => {
			cancelAnimationFrame(frame);
			follow(undefined);
			panel.removeEventListener("touchstart", start, options);
			panel.removeEventListener("touchmove", move, options);
			panel.removeEventListener("touchend", end, options);
			panel.removeEventListener("touchcancel", end, options);
		},
	};
}

/** Whether nothing from `target` up to `panel` wants a sideways drag: a field, a slider, code or a table scrolled on. */
export function freeSideways(target: Element, panel: Element): boolean {
	if (target.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']") !== null) return false;
	for (let each: Element | null = target; each !== null && each !== panel; each = each.parentElement) {
		const style = getComputedStyle(each);
		if (style.touchAction === "none") return false;
		if (each.scrollWidth > each.clientWidth && /auto|scroll/.test(style.overflowX) && each.scrollLeft > 0)
			return false;
	}
	return true;
}
