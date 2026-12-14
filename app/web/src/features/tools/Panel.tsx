// The controls of the two tools, one body each: Base and Grid. `StageBar` shows a body in a
// pop-up card over the bottom bar. `ToolHead` is the top row of a card:
// its name and, for Grid, the on/off switch. A body is groups split by thin lines. Base: the main
// choice at full width, then its settings. Grid: Opacity, By cm or By parts with its Step or
// Parts, then the paper block (`features/size`).
import { GRID_CM } from "@/features/size/paper";
import SizeCard from "@/features/size/SizeCard";
import type { SizeState } from "@/features/size/useSize";
import { Knob, Segment, Toggle, ToggleRow } from "@/ui/fields";
import { BASE_NAMES, baseIndex } from "./baseName";
import {
	BASES,
	GRID_PARTS_MAX,
	GRID_PARTS_MIN,
	LABELS,
	type Look,
	MIXES_MAX,
	MIXES_MIN,
	OPACITY_MIN,
	type SetLook,
	type StageId,
	VALUES_GRAY,
} from "./settings";

type Props = {
	look: Look;
	onLook: SetLook;
};

/** What one tool card takes: its tool, the look, its setter and the paper of the photo. */
export type ToolCardProps = Props & {
	id: StageId;
	/** The paper or canvas of the photo, shown in the Grid card. */
	size: SizeState;
	/** How many shapes and mixes the drawn Shapes picture has, or null while it is not drawn. */
	shapeFacts?: { shapes: number; mixes: number } | null;
};

/** "1 shape" or "48 shapes". */
const countOf = (n: number, one: string, many = `${one}s`) =>
	`${n} ${n === 1 ? one : many}`;

/** Changes the settings of one part of the look. */
const setter =
	(p: Props) =>
	<K extends keyof Look>(id: K, v: Partial<Look[K]>) =>
		p.onLook((s) => ({ ...s, [id]: { ...s[id], ...v } }));

/** The top row of a tool card: its name and (Grid) the on/off switch. The mode shows in the
 * main choice right below, so the head does not repeat it. */
export function ToolHead(p: Props & { id: StageId }) {
	const s = p.look;
	const set = setter(p);
	const title = { base: "Base", grid: "Grid" }[p.id];
	return (
		<div className="flex min-h-(--icon-btn-bar) items-center gap-2">
			<h2 className="min-w-0 flex-1 text-sm font-medium">{title}</h2>
			{p.id !== "base" && (
				<Toggle
					testid={`layer-${p.id}`}
					label={`Show ${title}`}
					on={s[p.id].on}
					onChange={(on) => set(p.id, { on })}
				/>
			)}
		</div>
	);
}

/** A thin line between the groups of a card. */
const Rule = () => <div className="my-0.5 h-px bg-separator" />;

/** The controls of one tool: the main choice at full width, then its settings (Grid: Opacity, Step, paper). */
export function ToolBody(p: ToolCardProps) {
	const s = p.look;
	const set = setter(p);
	/** The `value` and `onChange` of a field that holds one setting of one part. */
	const bind = <K extends keyof Look, F extends keyof Look[K]>(
		id: K,
		key: F,
	) => ({
		value: s[id][key],
		onChange: (v: Look[K][F]) =>
			set(id, { [key]: v } as unknown as Partial<Look[K]>),
	});
	const dim = p.id !== "base" && !s[p.id].on;
	return (
		<div
			data-testid="tools"
			className={`atelier-tools -mx-1 flex max-h-[min(60dvh,30rem)] flex-col gap-1.5 overflow-y-auto overscroll-contain px-1 transition-opacity ${dim ? "opacity-60" : ""}`}
		>
			{p.id === "base" && (
				<>
					<Segment
						bare
						testid="base"
						label="Show"
						options={BASE_NAMES}
						value={baseIndex(s.base.kind)}
						onChange={(i) => set("base", { kind: BASES[i]?.id ?? "photo" })}
					/>
					{s.base.kind !== "photo" && <Rule />}
					{s.base.kind === "values" && (
						<>
							<Segment
								stacked
								testid="values-preset"
								label="Tones"
								options={LABELS.valuesPreset}
								{...bind("values", "preset")}
							/>
							<Knob
								testid="values-detail"
								label="Detail"
								// Gray has no steps, so Detail does nothing there
								disabled={s.values.preset === VALUES_GRAY}
								{...bind("values", "detail")}
							/>
						</>
					)}
					{s.base.kind === "shapes" && (
						<>
							<Knob
								testid="shapes-detail"
								label="Detail"
								{...bind("shapes", "detail")}
							/>
							<Knob
								testid="shapes-mixes"
								label="Mixes"
								min={MIXES_MIN}
								max={MIXES_MAX}
								step={1}
								{...bind("shapes", "mixes")}
							/>
							<ToggleRow
								testid="shapes-numbers"
								label="Numbers"
								on={s.shapes.numbers}
								onChange={(numbers) => set("shapes", { numbers })}
							/>
							{p.shapeFacts && (
								<p
									data-testid="shapes-facts"
									className="text-xs text-muted tabular-nums"
								>
									{countOf(p.shapeFacts.shapes, "shape")},{" "}
									{countOf(p.shapeFacts.mixes, "mix", "mixes")}
								</p>
							)}
						</>
					)}
					{s.base.kind === "charcoal" && (
						<>
							<Segment
								stacked
								testid="charcoal-style"
								label="Style"
								options={LABELS.charcoalStyle}
								{...bind("charcoal", "style")}
							/>
							<Knob
								testid="charcoal-grain"
								label="Grain"
								{...bind("charcoal", "grain")}
							/>
							<Knob
								testid="charcoal-edges"
								label="Edges"
								{...bind("charcoal", "edges")}
							/>
							<Knob
								testid="charcoal-smudge"
								label="Smudge"
								{...bind("charcoal", "smudge")}
							/>
						</>
					)}
				</>
			)}
			{p.id === "grid" && (
				<>
					<Knob
						testid="opacity-grid"
						label="Opacity"
						min={OPACITY_MIN}
						{...bind("grid", "opacity")}
					/>
					<Segment
						testid="grid-by"
						label="Grid by"
						options={LABELS.gridBy}
						{...bind("grid", "by")}
					/>
					{s.grid.by === 1 ? (
						<Knob
							testid="grid-parts"
							label="Parts each way"
							min={GRID_PARTS_MIN}
							max={GRID_PARTS_MAX}
							step={1}
							{...bind("grid", "parts")}
						/>
					) : (
						<Knob
							testid="grid-step"
							label="Step, cm"
							steps={GRID_CM}
							{...bind("grid", "cm")}
						/>
					)}
					<Rule />
					{p.size.whole && (
						<SizeCard
							choice={p.size.choice}
							onChange={p.size.set}
							photoW={p.size.whole.width}
							photoH={p.size.whole.height}
							stepCm={s.grid.on && s.grid.by === 0 ? s.grid.cm : null}
						/>
					)}
				</>
			)}
		</div>
	);
}
