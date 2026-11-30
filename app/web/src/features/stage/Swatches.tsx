// The legend column (`LegendStrip`). Values: one swatch per tone, with its Munsell value. Shapes: one
// swatch per mix, with its number. A press holds that color in the paint mix card of the color
// picker (`features/picker`).
import type { ComponentProps, ReactNode } from "react";
import type { Rgb } from "@/draw/calls";
import { css, hex, ink, munsellValue } from "@/features/picker/color";
import type { Fixed } from "@/features/picker/Picker";

/** The list of swatches. */
function Strip(p: { label: string; children: ReactNode }) {
	return (
		<ol
			data-testid="legend"
			aria-label={p.label}
			className="flex flex-col gap-1 text-xs"
		>
			{p.children}
		</ol>
	);
}

/**
 * One swatch: a button with `text` on the color. A press holds the color in the picker card as
 * `label`. `className` and `button` size and mark the item and its button; other props (data
 * attributes, a title) go to the item.
 */
function Swatch({
	tone,
	text,
	label,
	aria,
	onPick,
	className,
	button,
	...item
}: {
	tone: Rgb;
	text: string;
	label: string;
	aria: string;
	onPick?: (f: Fixed) => void;
	className: string;
	button: string;
} & Omit<ComponentProps<"li">, "children" | "className" | "style">) {
	return (
		<li
			data-testid="legend-swatch"
			className={`rounded-(--radius-chip) border ${className}`}
			style={{ backgroundColor: css(tone) }}
			{...item}
		>
			<button
				type="button"
				aria-label={aria}
				onClick={() => onPick?.({ rgb: tone, label })}
				className={`flex cursor-pointer items-center justify-center rounded-(--radius-chip) atelier-focus ${button}`}
				style={{ color: ink(tone) }}
			>
				{text}
			</button>
		</li>
	);
}

/**
 * The legend: one button per tone or mix. A press holds that color in the paint mix card. With
 * `numbered` (Shapes) a swatch shows its mix number, 1 to M as given (darkest first), the same
 * number the shapes carry; its Munsell value moves to the title. Else it shows its Munsell value.
 */
export function Legend(p: {
	tones: readonly Rgb[];
	label: string;
	numbered?: boolean;
	onPick: (f: Fixed) => void;
}) {
	return (
		<Strip label={p.label}>
			{p.tones.map((t, i) => {
				const v = `V${munsellValue(t)}`;
				const name = p.numbered ? `Mix ${i + 1}` : v;
				return (
					<Swatch
						// biome-ignore lint/suspicious/noArrayIndexKey: two mixes can share a color; the list never reorders
						key={`${i}-${t.join(",")}`}
						tone={t}
						text={p.numbered ? String(i + 1) : v}
						label={name}
						aria={`Paint mix for ${name} ${hex(t)}`}
						title={p.numbered ? v : undefined}
						onPick={p.onPick}
						className="size-9 border-separator"
						button="size-full"
					/>
				);
			})}
		</Strip>
	);
}
