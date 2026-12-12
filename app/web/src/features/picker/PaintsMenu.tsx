// The "My paints" menu: the card of the bottom bar button next to the color picker. It lists the
// catalogue (`paints.ts`) by family, each tube with its color and name and a checkbox. The painter
// ticks the tubes they own; the picker's mix advice then uses only those (`mix.ts`, at most three per
// recipe). White and black are always on. The choice is saved on this device (`paintbox.ts`).
// Below the list is the Calibrate part (`CalibratePanel.tsx`): it fits a tube to a photo of swatches.
// This card is a lazy chunk: it holds the catalogue and the color model for the dots.
import { Button } from "@heroui/react";
import { useEffect, useMemo } from "react";
import CalibratePanel from "./CalibratePanel";
import { css } from "./color";
import { useFits } from "./fitbox";
import { masstone, PAINTS, STARTER } from "./mix";
import { ALWAYS, setMyPaints, useMyPaints } from "./paintbox";
import { FAMILIES } from "./paints";
import { host } from "./session";

export default function PaintsMenu() {
	const mine = useMyPaints();
	const fits = useFits();
	// the color of each tube on its own, as the picker card shows it (a calibrated tube as fitted)
	// biome-ignore lint/correctness/useExhaustiveDependencies: `fits` changes what `masstone` reads
	const dots = useMemo(() => PAINTS.map((_, i) => css(masstone(i))), [fits]);
	// the docked calibration card stays away while this card shows the same controls
	useEffect(() => {
		host(true);
		return () => host(false);
	}, []);
	const toggle = (id: string, on: boolean) =>
		setMyPaints(on ? [...mine, id] : mine.filter((x) => x !== id));
	const extra = mine.filter(
		(id) => !ALWAYS.includes(id as never) && PAINTS.some((p) => p.id === id),
	).length;

	return (
		<div data-testid="paints-menu" className="flex flex-col gap-2 text-xs">
			<div className="flex items-center justify-between gap-2">
				<h3 className="text-xs font-semibold">My paints</h3>
				<Button
					size="sm"
					variant="ghost"
					data-testid="paints-reset"
					onPress={() => setMyPaints(STARTER)}
				>
					Start set
				</Button>
			</div>
			<p className="text-muted">
				Tick the tubes you own. The color picker mixes only from these, with at
				most three paints in a recipe. White and black are always on.
			</p>
			{FAMILIES.map((family) => (
				<fieldset
					key={family}
					className="m-0 flex flex-col gap-0.5 border-0 p-0"
				>
					<legend className="mb-0.5 p-0 text-[0.65rem] tracking-wide text-muted uppercase">
						{family}
					</legend>
					{PAINTS.flatMap((paint, i) => {
						if (paint.family !== family) return [];
						const fixed = ALWAYS.includes(paint.id as never);
						const on = mine.includes(paint.id);
						return [
							<label
								key={paint.id}
								title={paint.pigment}
								className="flex min-h-7 cursor-pointer items-center gap-2 rounded-(--radius-chip) px-1 hover:bg-default has-[:disabled]:cursor-default"
							>
								<input
									type="checkbox"
									data-testid={`paint-${paint.id}`}
									className="size-3.5 shrink-0 accent-accent"
									checked={on}
									disabled={fixed}
									onChange={(e) => toggle(paint.id, e.target.checked)}
								/>
								<span
									aria-hidden="true"
									className="size-4 shrink-0 rounded-full border border-separator"
									style={{ backgroundColor: dots[i] }}
								/>
								<span className="min-w-0 flex-1 truncate">{paint.name}</span>
								{fixed && <span className="text-muted">always on</span>}
								{fits[paint.id] && (
									<span
										data-testid={`paint-fit-${paint.id}`}
										className="text-muted"
									>
										calibrated
									</span>
								)}
							</label>,
						];
					})}
				</fieldset>
			))}
			<p data-testid="paints-count" className="text-muted">
				{extra === 0
					? "Only white and black are on."
					: `${extra} more ${extra === 1 ? "paint" : "paints"} on, besides white and black.`}
			</p>
			<div className="border-t border-separator pt-2">
				<CalibratePanel where="card" />
			</div>
		</div>
	);
}
