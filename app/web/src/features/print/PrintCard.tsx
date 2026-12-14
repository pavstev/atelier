// The Print PDF card of the bottom bar: the sheet (Auto, A4, A3, Letter), Tile or Fit when the
// picture is too big for the sheet, the footer switch, a tiny preview of the sheet, the dpi line and
// the Save button. The PDF holds the base on show at its real size in cm, with the Grid and its
// labels as vectors when the Grid is on. The choice is kept on this device. Loaded the first time
// the card opens.
import { Button } from "@heroui/react";
import { useMemo, useState } from "react";
import type { SizeState } from "@/features/size/useSize";
import { BASES, callFor, LABELS, type Look } from "@/features/tools/settings";
import { KEYS, loadJson, usePersisted } from "@/lib/storage";
import { errText } from "@/lib/util";
import { Segment, ToggleRow } from "@/ui/fields";
import {
	autoSheet,
	cleanPrint,
	dayText,
	dpiOf,
	dpiText,
	fileName,
	footerFits,
	type Mode,
	type Plan,
	pictureCm,
	picturePx,
	planPrint,
	SHARP_DPI,
	SHEETS,
	type SheetId,
	type Size,
	scaleText,
	sheetOf,
	sizeText,
} from "./layout";
import { makePrint, saveFile } from "./render";

const SHEET_OPTIONS = ["Auto", ...SHEETS.map((s) => s.label)];
const MODES: Mode[] = ["tile", "fit"];

/** The base as the footer names it: "Values, Five" or "Photo". */
function baseName(look: Look): string {
	const kind = look.base.kind;
	const label = BASES.find((b) => b.id === kind)?.label ?? "Photo";
	if (kind === "values")
		return `${label}, ${LABELS.valuesPreset[look.values.preset] ?? ""}`;
	if (kind === "charcoal")
		return `${label}, ${LABELS.charcoalStyle[look.charcoal.style] ?? ""}`;
	return label;
}

/** The one line that says what the PDF will hold. */
function factOf(plan: Plan, pic: Size): string {
	const sheet = sheetOf(plan.sheet).label;
	if (plan.mode === "single")
		return `${sizeText(pic)} at true size on one ${sheet} page.`;
	if (plan.mode === "fit")
		return `Too big for ${sheet}: one page at ${scaleText(plan.scale)}. The Grid cells are not true cm.`;
	return `Too big for ${sheet}: ${plan.cols * plan.rows} pages at 100% (${plan.cols} across, ${plan.rows} down), and an overview page.`;
}

/** A small picture of the photo for the preview, as a data URL. */
function thumbOf(photo: ImageData): string {
	const k = 160 / Math.max(photo.width, photo.height);
	const w = Math.max(1, Math.round(photo.width * k));
	const h = Math.max(1, Math.round(photo.height * k));
	const full = document.createElement("canvas");
	full.width = photo.width;
	full.height = photo.height;
	full.getContext("2d")?.putImageData(photo, 0, 0);
	const small = document.createElement("canvas");
	small.width = w;
	small.height = h;
	const g = small.getContext("2d");
	if (!g) return "";
	g.imageSmoothingQuality = "high";
	g.drawImage(full, 0, 0, w, h);
	return small.toDataURL("image/jpeg", 0.8);
}

/** The first page of the PDF in small: the sheet, the picture on it and (tiles) the tile edges. */
function Preview(p: { plan: Plan; pic: Size; thumb: string }) {
	const page = p.plan.pages[0];
	if (!page) return null;
	const { sheet, at, scale } = page;
	const tiles = p.plan.mode === "tile" ? p.plan.tiles : [];
	return (
		<svg
			data-testid="print-preview"
			role="img"
			aria-label={`Preview of the first page, ${sheetOf(p.plan.sheet).label}`}
			viewBox={`0 0 ${sheet.w} ${sheet.h}`}
			className="mx-auto h-36 w-auto rounded-sm shadow-sm"
		>
			<rect x={0} y={0} width={sheet.w} height={sheet.h} fill="#fff" />
			<image
				href={p.thumb}
				x={at.x}
				y={at.y}
				width={at.w}
				height={at.h}
				preserveAspectRatio="none"
			/>
			{tiles.map((t) => (
				<rect
					key={`${t.x},${t.y}`}
					x={at.x + t.x * scale}
					y={at.y + t.y * scale}
					width={t.w * scale}
					height={t.h * scale}
					fill="none"
					stroke="#111"
					strokeWidth={sheet.w / 200}
				/>
			))}
		</svg>
	);
}

export default function PrintCard(p: {
	/** The photo as the stage shows it (already cut to the paper when the cut is on). */
	photo: ImageData;
	/** The photo name. */
	name: string;
	size: SizeState;
	look: Look;
}) {
	const { photo, look, size } = p;
	const [choice, setChoice] = usePersisted(KEYS.print, () =>
		loadJson(KEYS.print, cleanPrint),
	);
	const [busy, setBusy] = useState(false);
	const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
	const whole = size.whole ?? { width: photo.width, height: photo.height };
	const pic = pictureCm(size.choice, whole.width, whole.height);
	const sheet: SheetId =
		choice.sheet === "auto" ? autoSheet(pic) : choice.sheet;
	const plan = planPrint(pic, sheet, choice.mode);
	const tooBig = plan.mode !== "single";
	const base =
		look.base.kind === "photo" ? null : callFor(look.base.kind, look);
	const px = picturePx(photo.width, photo.height, base !== null);
	// the dpi on paper: a fitted page prints the picture smaller, so its dots sit closer
	const dpi = dpiOf(px.w, pic.w * plan.scale);
	const grid = look.grid.on
		? {
				stepCm:
					look.grid.by === 1
						? {
								x: pic.w / look.grid.parts,
								y: pic.h / look.grid.parts,
								parts: look.grid.parts,
							}
						: look.grid.cm,
				opacity: look.grid.opacity / 100,
			}
		: null;
	const thumb = useMemo(() => thumbOf(photo), [photo]);
	const noFooter = choice.footer && plan.pages.some((pg) => !footerFits(pg));
	const name = fileName(p.name, pic, sheet, plan.mode);

	const save = async () => {
		setBusy(true);
		setNote(null);
		try {
			const blob = await makePrint(photo, base, {
				plan,
				pic,
				grid,
				footer: choice.footer
					? {
							name: p.name,
							pic,
							stepCm: grid ? grid.stepCm : null,
							base: baseName(look),
							date: dayText(new Date()),
						}
					: null,
			});
			saveFile(blob, name);
			setNote({ ok: true, text: `Saved ${name}.` });
		} catch (e) {
			setNote({ ok: false, text: `The PDF failed: ${errText(e)}` });
		} finally {
			setBusy(false);
		}
	};

	return (
		<div data-testid="print" className="flex flex-col gap-2">
			<h2 className="flex min-h-(--icon-btn-bar) items-center text-sm font-medium">
				Print PDF
			</h2>
			<Segment
				testid="print-sheet"
				label="Sheet"
				options={SHEET_OPTIONS}
				value={
					choice.sheet === "auto"
						? 0
						: 1 + SHEETS.findIndex((s) => s.id === choice.sheet)
				}
				onChange={(i) =>
					setChoice((c) => ({
						...c,
						sheet: i === 0 ? "auto" : (SHEETS[i - 1]?.id ?? "a4"),
					}))
				}
			/>
			{tooBig && (
				<Segment
					testid="print-mode"
					label="Too big"
					options={["Tile", "Fit"]}
					value={MODES.indexOf(choice.mode)}
					onChange={(i) =>
						setChoice((c) => ({ ...c, mode: MODES[i] ?? "tile" }))
					}
				/>
			)}
			<ToggleRow
				testid="print-footer"
				label="Footer"
				on={choice.footer}
				onChange={(footer) => setChoice((c) => ({ ...c, footer }))}
			/>
			<div className="my-0.5 h-px bg-separator" />
			<Preview plan={plan} pic={pic} thumb={thumb} />
			<p data-testid="print-fact" className="text-xs text-muted">
				{factOf(plan, pic)}
				{noFooter ? " No room for the footer on this sheet." : ""}
			</p>
			<p
				data-testid="print-dpi"
				data-dpi={Math.round(dpi)}
				data-soft={dpi < SHARP_DPI ? "true" : undefined}
				className={`text-xs ${dpi < SHARP_DPI ? "text-warning" : "text-muted"}`}
			>
				{dpiText(dpi)}
			</p>
			<Button
				variant="primary"
				fullWidth
				size="sm"
				data-testid="print-save"
				isDisabled={busy}
				onPress={() => void save()}
			>
				{busy ? "Making the PDF..." : "Save PDF"}
			</Button>
			{note && (
				<p
					data-testid={note.ok ? "print-done" : "print-error"}
					aria-live="polite"
					className={`text-xs ${note.ok ? "text-muted" : "text-danger"}`}
				>
					{note.text}
				</p>
			)}
		</div>
	);
}
