// The color picker over the stage. While it is on, the cursor is a crosshair, a ring shows the area
// that is read, and a card follows the mouse: the color on the left (the top half is the photo, the
// bottom half is what the recipe makes) and, on the right, how many parts of each of "my paints"
// (`paintbox.ts`, `PaintsMenu.tsx`) to mix for it.
// A click or a tap holds that color: the ring stays at the spot of the photo (it stays there while
// you zoom or move the photo) and the card docks at the bottom right of the stage, on the baseline of
// the bar, or above the bar when the stage is too narrow for both side by side; the legend column
// ends above it. A held card is a real control: copy the recipe, let it go. The card also shows the
// Munsell value (V0 to V10) of the color. The recipe is in whole parts. A held skin color also shows
// its skin string (a warm and a cool mix), and every held card says that acrylic dries darker. Esc
// lets it go. A swatch of the Values or Shapes legend holds its color in the card too.
// The card reads the shown picture, whatever the base is. A drag still moves the photo.
// A calibration (`CalibratePanel.tsx`, `session.ts`) takes over the clicks: a Take button waits for a
// click, which gives the color of the bare photo there; no recipe card shows, and the calibration
// card docks at the bottom right in place of a held card (unless the My paints card shows it).
// Keyboard: the stage takes the focus, the arrow keys move the probe (Shift for big steps) and
// Enter holds the color. A screen reader hears the held recipe as a status message.
import {
	type RefObject,
	useEffect,
	useEffectEvent,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { Layers } from "@/features/tools/settings";
import { IconButton } from "@/ui/icons";
import { ARROWS, tapListeners } from "@/ui/pointer";
import CalibratePanel from "./CalibratePanel";
import { css, hex, ink, munsellValue } from "./color";
import { useFits } from "./fitbox";
import {
	type Mix,
	masstone,
	mixFor,
	PAINTS,
	type Rgb,
	recipeWords,
	type SkinString,
	skinString,
} from "./mix";
import { useMyPaints } from "./paintbox";
import { colorAround } from "./sample";
import { disarm, getSession, give, useSession } from "./session";

/** A color held from outside the photo (a legend swatch), with its name for the card. */
export type Fixed = { rgb: Rgb; label: string };

/** How much of the photo is averaged: one fixed patch, as a radius in screen px at the moment of
 * the pick. A patch is what a painter matches; a single pixel of a grainy photo is not. */
const PATCH_PX = 6;

/** The card's width, in px, and a first guess of its height; the real height is measured. */
const CARD_W = 304;
const CARD_H = 290;
/** The space, in px, the card keeps from the edge of the stage. */
const EDGE = 4;
/** The gap between the cursor and the card, in px. */
const GAP = 18;
/** A held card docks at the bottom right of the stage: this far from the right edge (the edge of the
 * legend column and the status pill) and from the bottom (the baseline of the bar), in px. */
const DOCK_RIGHT = 12;
const DOCK_BOTTOM = 20;
/** The gap between a docked card and the bar when it sits above the bar, and the legend column, px. */
const DOCK_GAP = 12;
/** The room a docked card leaves above it, in px: the pill row (52), the shortest legend column
 * (64) and a gap. */
const ABOVE_DOCK = 128;
/** A key step of the probe, in px; with Shift the big one. */
const KEY_STEP = 6;
const KEY_BIG = 30;

type Spot = { x: number; y: number };
/** A held spot: the photo pixel and the radius in photo pixels, so the ring grows with the zoom. */
type Pin = Spot & { r: number };

/** How the match reads: a color difference under 1 cannot be seen, under 3 is close. */
function verdict(error: number): string {
	if (error < 1) return "same to the eye";
	if (error < 3) return "close match";
	return "nearest mix";
}

/** The note on a held card: acrylic dries darker than it looks wet. */
const DRY =
	"Acrylic dries a little darker. Mix it a little lighter than the photo.";

/** The held card in words, for a screen reader and for the copy button. */
function heldWords(
	title: string,
	color: Rgb,
	mix: Mix,
	skin: SkinString | null,
): string {
	return [
		`${title}, color ${hex(color)}: ${recipeWords(mix)}. ${verdict(mix.error)}.`,
		skin &&
			`Skin string, one lightness, no black: warm ${recipeWords(skin.warm)}; cool ${recipeWords(skin.cool)}.`,
		DRY,
	]
		.filter(Boolean)
		.join(" ");
}

export default function Picker(p: {
	/** The stage box: the mouse, the touches and the keys are read from it. */
	box: RefObject<HTMLElement | null>;
	/** Where the mouse was (client px) while the picker loaded, and whether it was a tap. */
	startAt?: RefObject<{ x: number; y: number; tap: boolean } | null>;
	photo: ImageData;
	layers: Layers;
	hold: boolean;
	/** The view of the photo: where it sits in the box and how big. */
	view: { zoom: number; x: number; y: number };
	/** A color held from a legend swatch; it takes the card until a click or Esc. */
	fixed: Fixed | null;
	onFixed: (f: Fixed | null) => void;
}) {
	const { box, photo, layers, hold, view, fixed, onFixed } = p;
	const helpId = useId();
	// the paints the painter owns ("My paints"): the recipe uses only these
	const mine = useMyPaints();
	// the calibrations of the paints: the dots of the card follow them, and a recipe is read on them
	const fits = useFits();
	// biome-ignore lint/correctness/useExhaustiveDependencies: `fits` changes what `masstone` reads
	const dots = useMemo(() => PAINTS.map((_, i) => masstone(i)), [fits]);
	// a calibration under way (`session.ts`): a click takes a sample, and its card docks here
	const session = useSession();
	const calibrating = session.open;
	const dockShown = calibrating && !session.hosted;
	const card = useRef<HTMLDivElement>(null);
	// the mouse or the keyboard probe, in px from the top left of the box
	const [mouse, setMouse] = useState<Spot | null>(null);
	const [pin, setPin] = useState<Pin | null>(null);
	const [focused, setFocused] = useState(false);
	const [copied, setCopied] = useState<"yes" | "no" | null>(null);
	const [cardH, setCardH] = useState(CARD_H);
	// how far a docked card sits from the bottom: above the bar when the two would overlap
	const [dockBottom, setDockBottom] = useState(DOCK_BOTTOM);
	const [, setSized] = useState(0);

	const radius = () => PATCH_PX / view.zoom;
	const toPhoto = (s: Spot): Spot => ({
		x: (s.x - view.x) / view.zoom,
		y: (s.y - view.y) / view.zoom,
	});
	const release = () => {
		setPin(null);
		onFixed(null);
	};
	const holdAt = (s: Spot) => {
		// a calibration: the click takes the sample that waits for it, from the bare photo, and holds
		// no card; with none waiting, a click does nothing until the calibration is closed
		const now = getSession();
		if (now.open) {
			if (now.armed) {
				const at = toPhoto(s);
				const c = colorAround(photo, layers, true, at.x, at.y, radius());
				if (c) give(now.armed, c);
			}
			return;
		}
		setPin({ ...toPhoto(s), r: radius() });
		onFixed(null);
		setCopied(null);
	};

	// the events always read the latest props; the listeners are set once
	const onMove = useEffectEvent((e: PointerEvent, el: HTMLElement) => {
		if (e.pointerType !== "mouse") return;
		const r = el.getBoundingClientRect();
		setMouse({ x: e.clientX - r.left, y: e.clientY - r.top });
	});
	const onTap = useEffectEvent((e: PointerEvent, el: HTMLElement) => {
		const r = el.getBoundingClientRect();
		holdAt({ x: e.clientX - r.left, y: e.clientY - r.top });
	});
	const onEsc = useEffectEvent((e: KeyboardEvent) => {
		if (e.key !== "Escape") return;
		if (getSession().armed) disarm();
		else if (pin || fixed) release();
	});
	// the probe keys are read on the stage itself, before the page shortcuts (which move the photo)
	const onKey = useEffectEvent((e: KeyboardEvent, el: HTMLElement) => {
		if (e.target !== el || e.ctrlKey || e.metaKey || e.altKey) return;
		const at = mouse ?? { x: el.clientWidth / 2, y: el.clientHeight / 2 };
		if (e.key in ARROWS) {
			e.preventDefault();
			const [dx, dy] = ARROWS[e.key] as readonly [number, number];
			const step = e.shiftKey ? KEY_BIG : KEY_STEP;
			setMouse({
				x: Math.min(el.clientWidth, Math.max(0, at.x + dx * step)),
				y: Math.min(el.clientHeight, Math.max(0, at.y + dy * step)),
			});
		} else if (e.key === "Enter") {
			e.preventDefault();
			setMouse(at);
			holdAt(at);
		}
	});

	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const was = {
			cursor: el.style.cursor,
			tabindex: el.getAttribute("tabindex"),
			describedby: el.getAttribute("aria-describedby"),
		};
		el.style.cursor = "crosshair";
		el.tabIndex = 0;
		el.setAttribute("aria-describedby", helpId);
		const move = (e: PointerEvent) => onMove(e, el);
		const leave = () => setMouse(null);
		const { press, lift } = tapListeners((e) => onTap(e, el));
		const key = (e: KeyboardEvent) => onKey(e, el);
		const esc = (e: KeyboardEvent) => onEsc(e);
		const focus = () => setFocused(el.matches(":focus-visible"));
		const blur = () => setFocused(false);
		el.addEventListener("pointermove", move);
		el.addEventListener("pointerleave", leave);
		el.addEventListener("pointerdown", press);
		el.addEventListener("pointerup", lift);
		el.addEventListener("focus", focus);
		el.addEventListener("blur", blur);
		el.addEventListener("keydown", key);
		// capture: a tooltip or a menu that has the focus must not swallow the Esc
		window.addEventListener("keydown", esc, true);
		return () => {
			el.style.cursor = was.cursor;
			if (was.tabindex === null) el.removeAttribute("tabindex");
			else el.setAttribute("tabindex", was.tabindex);
			if (was.describedby === null) el.removeAttribute("aria-describedby");
			else el.setAttribute("aria-describedby", was.describedby);
			el.removeEventListener("pointermove", move);
			el.removeEventListener("pointerleave", leave);
			el.removeEventListener("pointerdown", press);
			el.removeEventListener("pointerup", lift);
			el.removeEventListener("focus", focus);
			el.removeEventListener("blur", blur);
			el.removeEventListener("keydown", key);
			window.removeEventListener("keydown", esc, true);
		};
	}, [box, helpId]);

	// a mouse move or a tap on the stage while the picker loaded: show or hold the card there at once
	const onStart = useEffectEvent((el: HTMLElement) => {
		const s = p.startAt?.current;
		if (!s) return;
		const r = el.getBoundingClientRect();
		if (s.x < r.left || s.x >= r.right || s.y < r.top || s.y >= r.bottom)
			return;
		const spot = { x: s.x - r.left, y: s.y - r.top };
		if (s.tap) holdAt(spot);
		else setMouse(spot);
	});
	useEffect(() => {
		if (box.current) onStart(box.current);
	}, [box]);

	// a color from the legend takes the focus to the card, so a screen reader reads it
	// (after the open card has given back its focus to its button)
	useEffect(() => {
		if (!fixed) return;
		const id = requestAnimationFrame(() => card.current?.focus());
		return () => cancelAnimationFrame(id);
	}, [fixed]);

	// what the card shows: a legend color, a held spot, or the spot under the mouse
	let color: Rgb | null = null;
	let at: Spot | null = null;
	let ring = 0;
	let title = "Paint mix";
	if (calibrating) {
		// no recipe card while a calibration takes the clicks: only the ring shows where a click lands
		if (mouse) {
			at = mouse;
			ring = PATCH_PX;
		}
	} else if (fixed) {
		color = fixed.rgb;
		title = `Paint mix · ${fixed.label}`;
	} else if (pin) {
		color = colorAround(photo, layers, hold, pin.x, pin.y, pin.r);
		at = { x: view.x + pin.x * view.zoom, y: view.y + pin.y * view.zoom };
		ring = pin.r * view.zoom;
	} else if (mouse) {
		const s = toPhoto(mouse);
		color = colorAround(photo, layers, hold, s.x, s.y, radius());
		at = mouse;
		ring = PATCH_PX;
	}
	const mix = color ? mixFor(color, mine) : null;
	const pinned = !calibrating && (pin !== null || fixed !== null);
	// a held skin color also has its skin string (the memory in `mix.ts` keeps it between renders)
	const skin = pinned && color && mix?.skin ? skinString(color, mine) : null;
	const summary =
		pinned && color && mix ? heldWords(title, color, mix, skin) : "";

	// the real height of the card (it grows with a held card, a skin string and a wrapped recipe)
	useLayoutEffect(() => {
		const h = card.current?.offsetHeight;
		if (h && h !== cardH) setCardH(h);
	});
	// a window or stage resize moves the bar: measure again
	useEffect(() => {
		const el = box.current;
		if (!el) return;
		const watch = new ResizeObserver(() => setSized((n) => n + 1));
		watch.observe(el);
		return () => watch.disconnect();
	}, [box]);
	// a held card sits at the bottom right, on the baseline of the bar; when the bar reaches under
	// it (a narrow stage) it sits a gap above the bar instead, so it never covers the bar
	const docked = dockShown || (pinned && color !== null);
	useLayoutEffect(() => {
		const el = box.current;
		const bar = document.querySelector('[data-testid="stage-bar"]');
		let next = DOCK_BOTTOM;
		if (docked && el && bar) {
			const r = el.getBoundingClientRect();
			const b = bar.getBoundingClientRect();
			const cardLeft = r.right - DOCK_RIGHT - CARD_W;
			if (b.right + DOCK_GAP > cardLeft && b.left < r.right)
				next = Math.ceil((r.bottom - b.top + DOCK_GAP) / 4) * 4;
		}
		if (next !== dockBottom) setDockBottom(next);
	});
	// the legend column ends above a docked card (`--dock-h`, read by `LegendStrip.tsx`)
	const reserve = docked ? dockBottom + cardH + DOCK_GAP : 0;
	useLayoutEffect(() => {
		const area = box.current?.closest<HTMLElement>("[data-stage-area]");
		if (!area) return;
		if (reserve > 0) area.style.setProperty("--dock-h", `${reserve}px`);
		else area.style.removeProperty("--dock-h");
		return () => {
			area.style.removeProperty("--dock-h");
		};
	}, [box, reserve]);
	const room = box.current;
	let style: React.CSSProperties | null = null;
	if (docked) style = { right: DOCK_RIGHT, bottom: dockBottom };
	else if (at && color) {
		const left =
			room && at.x + GAP + CARD_W > room.clientWidth
				? at.x - GAP - CARD_W
				: at.x + GAP;
		// under the cursor, above it when it does not fit, and always inside the stage
		let top = at.y + GAP;
		if (room && top + cardH > room.clientHeight) top = at.y - GAP - cardH;
		if (room) top = Math.min(top, room.clientHeight - cardH - EDGE);
		style = { left: Math.max(EDGE, left), top: Math.max(EDGE, top) };
	}
	// a stage shorter than the card: the card scrolls and never leaves the stage
	if (style && room)
		style.maxHeight = docked
			? Math.max(160, room.clientHeight - dockBottom - ABOVE_DOCK)
			: room.clientHeight - EDGE - EDGE;

	const copy = async () => {
		try {
			await navigator.clipboard.writeText(summary);
			setCopied("yes");
		} catch {
			setCopied("no");
		}
	};

	return (
		<div className="pointer-events-none absolute inset-0 z-(--z-stage) overflow-hidden">
			<p id={helpId} className="sr-only">
				Color picker is on. Point at the photo to see the paint mix of a color.
				Click, or press Enter, to hold it. Arrow keys move the probe, with Shift
				in bigger steps. Escape lets it go.
			</p>
			<p role="status" className="sr-only">
				{pinned ? summary : ""}
				{copied === "yes" ? " Copied." : ""}
				{copied === "no" ? " The copy did not work." : ""}
			</p>
			{focused && (
				<div
					aria-hidden="true"
					className="absolute inset-0 ring-2 ring-accent ring-inset"
				/>
			)}
			{at && !fixed && (
				<span
					aria-hidden="true"
					data-testid={pin ? "picker-mark" : "picker-ring"}
					className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_#000]"
					style={{
						left: at.x,
						top: at.y,
						width: Math.max(12, ring * 2),
						height: Math.max(12, ring * 2),
					}}
				/>
			)}
			{dockShown && style && (
				// biome-ignore lint/a11y/useSemanticElements: a floating card, not a form group
				<div
					ref={card}
					role="group"
					aria-label="Calibrate a paint"
					data-testid="calibrate-dock"
					className="floating-card pointer-events-auto absolute flex w-76 flex-col gap-2 overflow-y-auto rounded-(--radius-card) p-3 text-xs outline-none"
					style={style}
				>
					<CalibratePanel where="dock" />
				</div>
			)}
			{color && mix && style && (
				<Card
					ref={card}
					color={color}
					dots={dots}
					mix={mix}
					mine={mine}
					skin={skin}
					pinned={pinned}
					title={title}
					style={style}
					copied={copied}
					onCopy={copy}
					onRelease={release}
				/>
			)}
		</div>
	);
}

function Card(p: {
	ref: RefObject<HTMLDivElement | null>;
	color: Rgb;
	/** The dot color of each paint of the catalogue: the paint on its own, as the model sees it. */
	dots: readonly Rgb[];
	mix: Mix;
	/** The ids of the paints the painter owns: the card lists these. */
	mine: readonly string[];
	/** The three skin mixes of a held skin color; null for any other card. */
	skin: SkinString | null;
	pinned: boolean;
	title: string;
	style: React.CSSProperties;
	copied: "yes" | "no" | null;
	onCopy: () => void;
	onRelease: () => void;
}) {
	const { mix } = p;
	// one row for each paint the painter owns, in catalogue order (the starting six: the six rows)
	const used = PAINTS.flatMap((paint, i) =>
		p.mine.includes(paint.id)
			? [{ paint, dot: p.dots[i] as Rgb, parts: mix.parts[i] ?? 0 }]
			: [],
	);
	// what the card says it measured: the paint mix, and how far off it is
	const made = mix.result;
	const off = mix.error;
	return (
		// biome-ignore lint/a11y/useSemanticElements: a floating card, not a form group
		<div
			ref={p.ref}
			role="group"
			aria-label={p.title}
			tabIndex={p.pinned ? -1 : undefined}
			aria-hidden={p.pinned ? undefined : true}
			data-testid="picker-card"
			data-pinned={p.pinned}
			data-color={hex(p.color)}
			data-mix={hex(made)}
			data-error={off.toFixed(2)}
			className={`floating-card absolute flex w-76 flex-col gap-2 overflow-y-auto rounded-(--radius-card) p-3 text-xs outline-none ${p.pinned ? "pointer-events-auto" : ""}`}
			style={p.style}
		>
			<div className="flex min-h-6 items-center justify-between gap-2">
				<h3 className="text-xs font-semibold">{p.title}</h3>
				{p.pinned && (
					<div className="flex items-center gap-1">
						{p.copied && (
							<span
								data-testid="picker-copied"
								className="text-[0.7rem] text-muted"
							>
								{p.copied === "yes" ? "Copied" : "Could not copy"}
							</span>
						)}
						<IconButton
							icon="copy"
							label="Copy the recipe"
							size="row"
							testid="picker-copy"
							placement="bottom"
							onPress={p.onCopy}
						/>
						<IconButton
							icon="close"
							label="Let go of this color"
							size="row"
							testid="picker-close"
							placement="bottom"
							onPress={p.onRelease}
						/>
					</div>
				)}
			</div>
			<div className="flex gap-3">
				<div className="flex w-14 shrink-0 flex-col gap-1">
					<div className="overflow-hidden rounded-(--radius-chip) border border-separator">
						<div
							data-testid="picker-swatch"
							className="flex h-9 items-end px-1 pb-0.5 text-[0.6rem] leading-none"
							style={{ backgroundColor: css(p.color), color: ink(p.color) }}
						>
							Photo
						</div>
						<div
							data-testid="picker-result"
							className="flex h-9 items-end px-1 pb-0.5 text-[0.6rem] leading-none"
							style={{
								backgroundColor: css(made),
								color: ink(made),
							}}
						>
							Mix
						</div>
					</div>
					<span
						data-testid="picker-value"
						className="text-[0.65rem] leading-tight text-muted"
					>
						{`V${munsellValue(p.color)}`}
					</span>
					<span
						data-testid="picker-verdict"
						className="text-[0.65rem] leading-tight text-muted"
					>
						{verdict(mix.error)}
					</span>
				</div>
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<ul className="flex flex-col gap-1" aria-label="Paint mix">
						{used.map(({ paint, dot, parts }) => (
							<li
								key={paint.id}
								data-testid={`picker-${paint.id}`}
								data-parts={parts}
								className={`flex items-center gap-1.5 ${parts === 0 ? "text-muted" : ""}`}
							>
								<Dot
									color={dot}
									className={`size-3 rounded-full ${parts === 0 ? "opacity-50" : ""}`}
								/>
								<span className="min-w-0 flex-1">{paint.name}</span>
								<span className="w-6 shrink-0 text-end tabular-nums">
									{parts}
								</span>
							</li>
						))}
					</ul>
					<p data-testid="picker-parts" className="font-medium">
						Parts: {recipeWords(mix)}
					</p>
				</div>
			</div>
			{!p.pinned && (
				<p className="text-muted">Click to hold this color. Esc lets it go.</p>
			)}
			{p.pinned && (
				<div className="flex flex-col gap-1.5 border-t border-separator pt-2">
					{p.skin && <SkinRows string={p.skin} />}
					<p
						data-testid="picker-dry"
						className="text-[0.7rem] leading-tight text-muted"
					>
						{DRY}
					</p>
				</div>
			)}
		</div>
	);
}

/** A small color dot or chip. It says nothing to a screen reader; the text of its row does. */
function Dot(p: { color: Rgb; className: string }) {
	return (
		<span
			aria-hidden="true"
			className={`shrink-0 border border-separator ${p.className}`}
			style={{ backgroundColor: css(p.color) }}
		/>
	);
}

/** Two mixes of one skin tone, a warm and a cool, of the same lightness and with no black. */
function SkinRows(p: { string: SkinString }) {
	const rows = [
		["Warm", p.string.warm],
		["Cool", p.string.cool],
	] as const;
	return (
		<ul
			data-testid="picker-skin"
			aria-label="Skin string: a warm and a cool mix of one lightness"
			className="flex flex-col gap-1"
		>
			{rows.map(([name, m]) => (
				<li
					key={name}
					data-testid={`picker-skin-${name.toLowerCase()}`}
					data-mix={hex(m.result)}
					className="flex items-center gap-1.5"
				>
					<Dot color={m.result} className="size-4 rounded-(--radius-chip)" />
					<span className="w-9 shrink-0 font-medium">{name}</span>
					<span className="min-w-0 flex-1 leading-tight">{recipeWords(m)}</span>
				</li>
			))}
		</ul>
	);
}
