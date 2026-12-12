// The Calibrate part of My paints: fit one tube to a photo of swatches. The painter picks the paint
// and the mixing ratio, then takes three colors from the photo (the bare paper, the paint alone, the
// paint mixed with white) with the three Take buttons. A Take waits for the next click on the photo
// (`Picker.tsx` reads it, `session.ts` holds it). With all three, the panel shows the photo color,
// the catalogue paint ("before") and the fitted paint ("after"), the color difference left, and Save
// and Reset for the paint (`calibrate.ts`, `fitbox.ts`). The same panel shows in the My paints card
// and, once a press on the photo has shut that card, docked at the bottom right of the stage, so a
// calibration is never lost to a click.
import { Button } from "@heroui/react";
import { useMemo } from "react";
import { Segment } from "@/ui/fields";
import { IconButton } from "@/ui/icons";
import { type Compare, calibrate, RATIOS } from "./calibrate";
import { css, hex } from "./color";
import { resetFit, saveFit, useFits } from "./fitbox";
import { FAMILIES, PAINTS } from "./paints";
import {
	arm,
	clearSamples,
	closeSession,
	ensurePicker,
	type Kind,
	pickPaint,
	pickRatio,
	useSession,
} from "./session";
import type { Rgb } from "./spectral";

const TAKES: readonly { kind: Kind; button: string }[] = [
	{ kind: "paper", button: "Take paper" },
	{ kind: "paint", button: "Take paint" },
	{ kind: "tint", button: "Take paint + white" },
];

const RATIO_NAMES = RATIOS.map((n) => `1:${n}`);

/** One color chip with a small caption under it. */
function Chip(p: { color: Rgb; caption: string; testid: string }) {
	return (
		<div className="flex w-12 flex-col gap-0.5">
			<div
				data-testid={p.testid}
				data-color={hex(p.color)}
				className="h-7 rounded-(--radius-chip) border border-separator"
				style={{ backgroundColor: css(p.color) }}
			/>
			<span className="text-[0.65rem] leading-none text-muted">
				{p.caption}
			</span>
		</div>
	);
}

/** Before and after for one fitted color. */
function CompareRow(p: { name: string; label: string; c: Compare }) {
	const { c } = p;
	return (
		<div
			data-testid={`calibrate-compare-${p.name}`}
			data-error={c.error.toFixed(2)}
			className="flex flex-col gap-1"
		>
			<span className="font-medium">{p.label}</span>
			<div className="flex gap-2">
				<Chip
					color={c.sample}
					caption="Photo"
					testid={`calibrate-sample-${p.name}`}
				/>
				<Chip
					color={c.before}
					caption="Before"
					testid={`calibrate-before-${p.name}`}
				/>
				<Chip
					color={c.after}
					caption="After"
					testid={`calibrate-after-${p.name}`}
				/>
			</div>
			<span
				data-testid={`calibrate-error-${p.name}`}
				className="text-[0.7rem] text-muted"
			>
				Difference left {c.error.toFixed(1)}, before {c.errorBefore.toFixed(1)}.
			</span>
		</div>
	);
}

export default function CalibratePanel(p: { where: "card" | "dock" }) {
	const session = useSession();
	const fits = useFits();
	const { paintId, whiteParts, armed, samples } = session;
	const saved = fits[paintId];
	const ratio = (RATIOS as readonly number[]).indexOf(whiteParts);
	const taken = (["paper", "paint", "tint"] as const).filter(
		(k) => samples[k],
	).length;
	const { paper, paint, tint } = samples;
	const result = useMemo(
		() =>
			paper && paint && tint
				? calibrate(paintId, whiteParts, { paper, paint, tint })
				: null,
		[paintId, whiteParts, paper, paint, tint],
	);

	const take = (kind: Kind) => {
		arm(kind);
		ensurePicker();
	};
	const hint = armed
		? `Click the photo on the ${
				armed === "paper"
					? "bare white paper"
					: armed === "paint"
						? "thick swatch of paint"
						: `swatch of paint mixed with white (${RATIO_NAMES[ratio] ?? "1:4"})`
			}.`
		: taken < 3
			? "Take the three colors from the photo, one by one."
			: null;

	return (
		<div
			data-testid="calibrate-panel"
			data-where={p.where}
			className="flex flex-col gap-2 text-xs"
		>
			<div className="flex min-h-6 items-center justify-between gap-2">
				<h3 className="text-xs font-semibold">Calibrate a paint</h3>
				{p.where === "dock" && (
					<IconButton
						icon="close"
						label="Close calibration"
						size="row"
						testid="calibrate-close"
						placement="bottom"
						onPress={closeSession}
					/>
				)}
			</div>
			{p.where === "card" && (
				<p className="text-muted">
					Photograph swatches of one tube on white paper, in one even light.
					Take the paper, the paint alone and the paint mixed with white from
					the photo. The mixer then uses your tube.
				</p>
			)}
			<label className="flex items-center justify-between gap-2 text-muted">
				Paint
				<select
					data-testid="calibrate-paint"
					aria-label="Paint to calibrate"
					value={paintId}
					onChange={(e) => pickPaint(e.target.value)}
					className="h-(--icon-btn-bar) min-w-0 flex-1 rounded-field border border-border bg-field px-2 text-xs text-field-foreground atelier-focus"
				>
					{FAMILIES.map((family) => {
						const list = PAINTS.filter(
							(x) => x.family === family && x.id !== "white",
						);
						if (list.length === 0) return null;
						return (
							<optgroup key={family} label={family}>
								{list.map((x) => (
									<option key={x.id} value={x.id}>
										{x.name}
										{fits[x.id] ? " (calibrated)" : ""}
									</option>
								))}
							</optgroup>
						);
					})}
				</select>
			</label>
			<Segment
				label="Paint to white"
				options={RATIO_NAMES}
				value={Math.max(0, ratio)}
				onChange={(i) => pickRatio(RATIOS[i] ?? 4)}
				testid="calibrate-ratio"
			/>
			<div className="flex flex-col gap-1.5">
				{TAKES.map(({ kind, button }) => {
					const color = samples[kind];
					return (
						<div key={kind} className="flex items-center gap-2">
							<Button
								size="sm"
								variant={armed === kind ? "primary" : "secondary"}
								className="flex-1"
								data-testid={`calibrate-take-${kind}`}
								data-armed={armed === kind}
								data-taken={color !== undefined}
								aria-pressed={armed === kind}
								onPress={() => take(kind)}
							>
								{button}
							</Button>
							<span
								data-testid={`calibrate-taken-${kind}`}
								data-color={color ? hex(color) : ""}
								role="img"
								aria-label={
									color
										? `${button}: taken, color ${hex(color)}`
										: `${button}: not taken`
								}
								className="h-6 w-10 shrink-0 rounded-(--radius-chip) border border-separator"
								style={color ? { backgroundColor: css(color) } : undefined}
							/>
						</div>
					);
				})}
			</div>
			{hint && (
				<p data-testid="calibrate-hint" className="text-muted">
					{hint}
				</p>
			)}
			{result && !result.ok && (
				<p
					data-testid="calibrate-message"
					role="status"
					className="text-warning"
				>
					{result.message}
				</p>
			)}
			{result?.ok && (
				<div
					data-testid="calibrate-result"
					data-error={Math.max(
						result.masstone.error,
						result.tint.error,
					).toFixed(2)}
					className="flex flex-col gap-2 border-t border-separator pt-2"
				>
					<CompareRow name="masstone" label="Paint alone" c={result.masstone} />
					<CompareRow
						name="tint"
						label={`Paint and white, ${RATIO_NAMES[ratio] ?? ""}`}
						c={result.tint}
					/>
				</div>
			)}
			<p
				data-testid="calibrate-status"
				data-saved={saved !== undefined}
				className="text-muted"
			>
				{saved
					? "This paint is calibrated."
					: "This paint uses the catalogue values."}
			</p>
			<div className="flex flex-wrap gap-1.5">
				<Button
					size="sm"
					variant="primary"
					data-testid="calibrate-save"
					isDisabled={!result?.ok}
					onPress={() => result?.ok && saveFit(paintId, result.fit)}
				>
					Save
				</Button>
				<Button
					size="sm"
					variant="secondary"
					data-testid="calibrate-reset"
					isDisabled={!saved}
					onPress={() => resetFit(paintId)}
				>
					Reset this paint
				</Button>
				<Button
					size="sm"
					variant="ghost"
					data-testid="calibrate-clear"
					isDisabled={taken === 0}
					onPress={clearSamples}
				>
					Clear samples
				</Button>
			</div>
		</div>
	);
}
