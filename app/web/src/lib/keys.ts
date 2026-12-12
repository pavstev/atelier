// Every localStorage key of the page, named once. No React here, so the e2e specs can import it.
// The values are the names saved on users' devices: never change one.
export const KEYS = {
	/** The look: base and Grid with their knobs. */
	state: "atelier-web-state",
	/** The layout: hidden panel and panel width. */
	layout: "atelier-web-layout",
	/** The list of photos (name, size, tiny preview). */
	docs: "atelier-web-kept",
	/** The id of the photo that was on screen last. */
	active: "atelier-web-active",
	/** The zoom and position of each photo, as shares of the fit zoom and of the stage. */
	views: "atelier-web-views",
	/** The paper or canvas chosen for each photo (Size tool): a map photo id -> choice. */
	sizes: "atelier-web-sizes",
	/** The paints the painter owns (the My paints menu): a list of paint ids. */
	paints: "atelier-web-paints",
	/** The calibration of each paint (My paints, Calibrate): a map paint id -> bend and strength. */
	paintFits: "atelier-web-paint-fits",
	/** The Print PDF choice: the sheet, Tile or Fit, and the footer switch. */
	print: "atelier-web-print",
	/** Stored files that no photo of the list owned, and when they were first seen so (`store/orphans.ts`). */
	orphans: "atelier-web-orphans",
} as const;
