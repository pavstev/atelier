// The left panel: the photo list, full height. The first row holds the logo (fixed to the window
// corner in `App.tsx`) and, on its right, the icon buttons: add and search. In an installed
// app with a title bar overlay (a wide window) those buttons sit in the title bar instead, level
// with the logo, and the panel starts under the bar. Under it one flat list of the photos on this
// device (`PhotoRow`, newest first), which scrolls inside itself. Search narrows the list. A
// photo that is picked scrolls into view. The panel hides fully; the handle on its edge
// (`EdgeHandle`) brings it back. Photos can be dropped on the panel from the system. Everything
// stays on the device.
import { ScrollShadow, SearchField } from "@heroui/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTitleSlot } from "@/pwa/useTitleSlot";
import { IconButton } from "@/ui/icons";
import PanelShell from "@/ui/PanelShell";
import { useFileDrop } from "@/ui/useFileDrop";
import PhotoRow from "./PhotoRow";
import { matches, words } from "./search";
import type { Doc } from "./store";

type Props = {
	photos: Doc[];
	activeId: string | null;
	/** Hidden; the edge handle shows it again. */
	collapsed: boolean;
	onSelect: (id: string) => void;
	onAdd: () => void;
	/** Files dropped on the panel. */
	onFiles: (files: File[]) => void;
	onRename: (id: string, name: string) => void;
	onRemove: (id: string) => void;
};

export default function Files(p: Props) {
	const [query, setQuery] = useState("");
	const [searching, setSearching] = useState(false);
	const scroller = useRef<HTMLDivElement>(null);
	const slot = useTitleSlot();

	const drop = useFileDrop(p.onFiles);

	/** Closing the box clears it, so a hidden filter never hides photos. */
	const closeSearch = () => {
		setQuery("");
		setSearching(false);
	};

	const terms = useMemo(() => words(query), [query]);
	const narrowed = terms.length > 0;
	const shown = useMemo(
		() => p.photos.filter((d) => matches(d, terms)),
		[p.photos, terms],
	);

	// A photo that is picked: scroll its row into view once, after the render that shows it.
	const scrollPending = useRef(false);
	const { activeId } = p;
	// biome-ignore lint/correctness/useExhaustiveDependencies: the id is the trigger
	useEffect(() => {
		scrollPending.current = true;
	}, [activeId]);
	useEffect(() => {
		if (!scrollPending.current) return;
		const row = scroller.current?.querySelector('[data-active="true"]');
		if (!row) return;
		scrollPending.current = false;
		row.scrollIntoView({ block: "nearest" });
	});

	const tools = (
		<>
			<IconButton
				label="Add photos"
				icon="plus"
				testid="photo-add"
				variant="primary"
				onPress={p.onAdd}
			/>
			<IconButton
				label="Search photos"
				icon="search"
				testid="photo-search-toggle"
				pressed={searching}
				onPress={() => (searching ? closeSearch() : setSearching(true))}
			/>
		</>
	);

	return (
		<PanelShell
			label="Photos"
			testid="files"
			collapsed={p.collapsed}
			className={drop.over ? "ring-2 ring-accent ring-inset" : ""}
			{...drop.props}
		>
			{slot ? (
				createPortal(
					<div className="ml-auto flex shrink-0 items-center gap-1">
						{tools}
					</div>,
					slot,
				)
			) : (
				<div className="flex h-(--logo-h) shrink-0 items-center justify-end gap-1">
					{tools}
				</div>
			)}
			{searching && (
				<SearchField
					autoFocus
					aria-label="Search photos"
					value={query}
					onChange={setQuery}
					className="w-full"
				>
					<SearchField.Group className="h-8">
						<SearchField.SearchIcon />
						<SearchField.Input
							data-testid="photo-search"
							placeholder="Search photos"
							onKeyDown={(e) => {
								// Esc closes the box and clears it
								if (e.key === "Escape") {
									e.stopPropagation();
									closeSearch();
								}
							}}
						/>
						<SearchField.ClearButton data-testid="photo-search-clear" />
					</SearchField.Group>
				</SearchField>
			)}
			{narrowed && (
				<p
					data-testid="photo-count"
					className="px-1 text-xs text-muted"
					aria-live="polite"
				>
					{shown.length} of {p.photos.length}
				</p>
			)}

			<ScrollShadow
				ref={scroller}
				data-testid="photo-scroll"
				className="atelier-scroll -m-1 flex min-h-24 flex-1 flex-col gap-2 p-1"
			>
				<div className="flex min-h-full shrink-0 flex-col">
					{p.photos.length > 0 && shown.length === 0 && (
						<p className="px-1 text-xs text-muted">No photo matches.</p>
					)}
					{shown.length > 0 && (
						<ul data-testid="photos" className="flex flex-col">
							{shown.map((d) => (
								<PhotoRow
									key={d.id}
									d={d}
									active={d.id === p.activeId}
									terms={terms}
									onSelect={p.onSelect}
									onRename={p.onRename}
									onRemove={p.onRemove}
								/>
							))}
						</ul>
					)}
				</div>
			</ScrollShadow>
		</PanelShell>
	);
}
