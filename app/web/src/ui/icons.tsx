// The icons of the page: one svg component, every path in one list, the `Tip` every icon-only
// control is wrapped in, and the square icon button with a tip that the panel and the stage use.
// 16 px grid, 2 stroke, every straight stroke centered on a whole number (see the note below).
import { Button, Tooltip } from "@heroui/react";
import type { ComponentProps, ReactNode } from "react";

// Why a 2 stroke on whole numbers: the icon shows at 16 CSS px, so one grid unit is one CSS
// pixel. A 2 unit stroke centered on a whole number covers whole pixels at 1x (2 px) and at 2x
// (4 px). A 1.6 stroke never does, so its straight edges came out soft. Every horizontal and
// vertical line below sits on a whole number. Curves and diagonals are free.
const ICONS = {
	plus: "M8 3v10M3 8h10",
	pen: "M2 14l1.5-4.5 7-7 3 3-7 7zM8 5l3 3",
	trash: "M3 5h10M6 5V3h4v2M5 5l1 8h4l1-8",
	search: "M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM11 11l3 3",
	sort: "M5 3v10M3 11l2 2 2-2M11 13V3M9 5l2-2 2 2",
	eye: "M2 8s2.5-4 6-4 6 4 6 4-2.5 4-6 4-6-4-6-4zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
	lock: "M3 7h10v6H3zM5 7V5a3 3 0 0 1 6 0v2",
	grid: "M2 2h4v4H2zM10 2h4v4h-4zM2 10h4v4H2zM10 10h4v4h-4z",
	unlock: "M3 7h10v6H3zM5 7V5a3 3 0 0 1 5.6-1.5",
	down: "M4 6l4 4 4-4",
	image: "M2 3h12v10H2zM2 12l4-4 3 3 2-2 3 3M11 6h.01",
	tones: "M8 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM8 2v12M8 5h2M8 8h3M8 11h2",
	shapes: "M2 13L6 3l5 10zM10 6h4v4h-4z",
	charcoal: "M3 10l6-6 3 3-6 6zM2 14h4M9 4l2-2",
	paper: "M4 2h5l3 3v9H4zM9 2v3h3",
	list: "M6 4h8M6 8h8M6 12h8M2 4h.01M2 8h.01M2 12h.01",
	pipette: "M11 2l3 3-2 2-3-3zM9 5l-5 5v2h2l5-5M4 12l-1 2",
	palette:
		"M8 2C4.7 2 2 4.5 2 8c0 3.5 2.5 6 5.5 6 1.2 0 1.5-.8 1-1.6-.5-.9 0-2.4 1.5-2.4h2c1.1 0 2-.8 2-2.5C14 4.5 11.3 2 8 2zM5 8h.01M7 5h.01M11 6h.01",
	close: "M4 4l8 8M12 4l-8 8",
	copy: "M7 7h6v7H7zM3 10V2h7",
	grip: "M6 3h.01M6 8h.01M6 13h.01M10 3h.01M10 8h.01M10 13h.01",
	left: "M10 3L5 8l5 5",
	right: "M6 3l5 5-5 5",
	folder: "M2 4h4l2 2h6v7H2z",
	move: "M2 8h7M6 5l3 3-3 3M13 3v10",
	printer: "M4 6V2h8v4M4 10H2V6h12v4h-2M4 10h8v4H4z",
} as const;

export type IconName = keyof typeof ICONS;

/** The two sizes of an icon button and of the icon in it (`--icon-btn-*` and `--icon-size-*` in the
 * theme): `bar` in a bar or a header, `row` inside a row, a handle or a banner. */
export type IconSize = "bar" | "row";

/** The classes of a bare icon-only Button (a Hero Button used without `IconButton`). */
export const ICON_BUTTON: Record<IconSize, string> = {
	bar: "size-(--icon-btn-bar) min-w-0 shrink-0",
	row: "size-(--icon-btn-row) min-w-0 shrink-0",
};

const ICON_SIZE: Record<IconSize, string> = {
	bar: "size-(--icon-size-bar)",
	row: "size-(--icon-size-row)",
};

/** One icon, the `bar` size unless a size or a class says otherwise. */
export function Icon(p: {
	name: IconName;
	size?: IconSize;
	className?: string;
}) {
	return (
		<svg
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			className={p.className ?? ICON_SIZE[p.size ?? "bar"]}
			aria-hidden="true"
		>
			<path d={ICONS[p.name]} />
		</svg>
	);
}

let tipMs: number | undefined;

/** How long the pointer rests on a button before its tip shows, for every tip on the page. The
 * one number is `--tooltip-delay` in the theme; this reads it once. */
export function tipDelay(): number {
	if (tipMs === undefined) {
		const css = getComputedStyle(document.documentElement)
			.getPropertyValue("--tooltip-delay")
			.trim();
		const ms = css.endsWith("ms") ? Number.parseFloat(css) : Number.NaN;
		tipMs = Number.isFinite(ms) ? ms : 400;
	}
	return tipMs;
}

type Place = "top" | "bottom" | "left" | "right";

/** A tip on any pressable child: the one wrapper every icon-only control uses, so they all look and
 * time alike. */
export function Tip(p: {
	text: string;
	placement?: Place;
	children: ReactNode;
}) {
	return (
		<Tooltip delay={tipDelay()}>
			{p.children}
			<Tooltip.Content
				placement={p.placement ?? "bottom"}
				// a tip never takes a pointer: after a menu closes its tip can stay under the button
				className="pointer-events-none"
			>
				{p.text}
			</Tooltip.Content>
		</Tooltip>
	);
}

type IconButtonProps = {
	/** The accessible name, and the tooltip text. */
	label: string;
	/** A shorter tooltip text when the accessible name is long (for example "Rename photo.jpg"). */
	tip?: string;
	icon: IconName;
	testid?: string;
	variant?: ComponentProps<typeof Button>["variant"];
	/** A toggle: sets `aria-pressed` and tints the button when on. */
	pressed?: boolean;
	/** Off, but still hoverable and focusable, so its tip can say why. Sets `aria-disabled`; a press does nothing. */
	disabled?: boolean;
	onPress?: () => void;
	/** Where the tooltip opens. */
	placement?: Place;
	/** `bar` (28 px, the default) or `row` (24 px, inside a list row). */
	size?: IconSize;
	className?: string;
	onPressStart?: () => void;
	onPressEnd?: () => void;
} & { [K in `data-${string}`]?: string | boolean };

/** A square icon button with a tooltip, 28 px (`bar`) or 24 px (`row`). Any `data-*` attribute is
 * passed to the button. It can sit under a `Dropdown` or `Popover` as their trigger. */
export function IconButton(p: IconButtonProps) {
	const {
		label,
		tip,
		icon,
		testid,
		variant,
		pressed,
		disabled,
		placement,
		size,
		...rest
	} = p;
	return (
		<Tip text={tip ?? label} placement={placement}>
			<Button
				isIconOnly
				size="sm"
				variant={pressed ? "secondary" : (variant ?? "ghost")}
				aria-label={label}
				aria-pressed={pressed}
				data-testid={testid}
				{...rest}
				{...(disabled ? { "aria-disabled": true, onPress: undefined } : {})}
				className={`${ICON_BUTTON[size ?? "bar"]} ${p.className ?? ""} ${disabled ? "pointer-events-auto! cursor-not-allowed opacity-50" : ""}`}
			>
				<Icon name={icon} size={size} />
			</Button>
		</Tip>
	);
}
