// The frame of the side panel. It owns the width variable (`--left-w`, set on the window root,
// capped at half of the window), the glass look and the test attributes. The panel floats over the
// stage as an inset glass card and never moves the photo. A hidden panel is an empty stub; the handle
// on the panel edge shows it again.
import type { ComponentProps, ReactNode } from "react";

export default function PanelShell(
	p: {
		label: string;
		testid: string;
		collapsed: boolean;
		children: ReactNode;
	} & Pick<
		ComponentProps<"aside">,
		"className" | "onDragOver" | "onDragLeave" | "onDrop"
	>,
) {
	const { label, testid, collapsed, children, className, ...drag } = p;
	if (collapsed)
		return (
			<aside
				aria-label={label}
				data-testid={testid}
				data-collapsed="true"
				className="hidden"
			/>
		);
	return (
		<aside
			aria-label={label}
			data-testid={testid}
			data-collapsed="false"
			className={`glass fixed top-(--panel-top) bottom-(--panel-gap) left-(--panel-gap) z-(--z-panel) flex w-[min(var(--left-w),50vw)] flex-col gap-2 overflow-hidden rounded-(--radius-card) p-(--panel-pad) ${className ?? ""}`}
			{...drag}
		>
			{children}
		</aside>
	);
}
