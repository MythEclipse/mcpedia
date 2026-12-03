/**
 * The app's own presentation primitives.
 *
 * ## WHY THIS FILE EXISTS
 *
 * @ui-sdk/react ships behaviour, not looks: a `Button` renders a native
 * `<button>` with the right keyboard and pending semantics and no styles at
 * all. That is the correct split, but it means every call site would otherwise
 * repeat the same six Tailwind classes for "the primary action" and drift from
 * its neighbour within a week.
 *
 * So the visual vocabulary lives here, once, and call sites name an intent
 * (`variant="solid"`, `size="sm"`) instead of a class list. Anything genuinely
 * one-off still takes `className`, which is appended last.
 *
 * ## WHY BUTTONS ARE NOT `Link`s
 *
 * TanStack's `Link` renders an `<a>`, and a link that navigates is a link —
 * wrapping it in a button would give it button semantics it does not have
 * (no `Enter`-only activation, no `role="button"`, and it breaks
 * open-in-new-tab). `LinkButton` styles an anchor to match `Btn` instead, so the
 * two look identical while each keeps its own correct semantics.
 */
import { Button } from "@ui-sdk/react/button"
import { Separator } from "@ui-sdk/react/separator"
import type { ComponentProps, ReactNode } from "react"
import { cx } from "#/lib/cx"

/* ------------------------------------------------------------------ button */

type BtnVariant = "solid" | "outline" | "ghost" | "danger"
type BtnSize = "sm" | "md"

/**
 * The shared button chrome.
 *
 * Kept as a function rather than two class constants because `LinkButton` needs
 * the identical string on an `<a>`; a copy of it would be the drift this file
 * is here to prevent.
 */
function buttonClass(variant: BtnVariant, size: BtnSize, extra?: string) {
	return cx(
		// Shape and type. The mono face on a control is the Ledger tell: chrome is
		// telemetry, prose is sans.
		"inline-flex items-center justify-center gap-1.5 rounded-[var(--radius)]",
		"font-mono font-medium whitespace-nowrap select-none",
		"transition-colors duration-150",
		// A control is never allowed to be the widest thing on the page by
		// accident, so it wraps its own label rather than the container's.
		"disabled:opacity-45 disabled:cursor-not-allowed disabled:pointer-events-none",
		size === "sm" ? "h-7 px-2.5 text-[11px]" : "h-9 px-3.5 text-xs",
		variant === "solid" &&
			"bg-[var(--brand)] text-[var(--brand-fg)] border border-[var(--brand)] hover:bg-[var(--brand-hover)] hover:border-[var(--brand-hover)]",
		variant === "outline" &&
			"bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-color)] hover:bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]",
		variant === "ghost" &&
			"bg-transparent text-[var(--text-muted)] border border-transparent hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]",
		variant === "danger" &&
			"bg-transparent text-[var(--danger)] border border-[color-mix(in_oklab,var(--danger)_35%,transparent)] hover:bg-[var(--danger-soft)]",
		extra,
	)
}

export function Btn({
	variant = "outline",
	size = "md",
	className,
	...props
}: ComponentProps<typeof Button> & {
	variant?: BtnVariant
	size?: BtnSize
}) {
	return (
		<Button
			className={buttonClass(variant, size, className as string | undefined)}
			{...props}
		/>
	)
}

/**
 * An anchor that looks like `Btn`.
 *
 * A native `<a>` rather than a router `Link` because half the call sites are
 * real navigations (`/create` and `/login` deliberately full-load so the
 * session cookie is seen by the server first — see screens/login.tsx).
 */
export function LinkButton({
	href,
	variant = "outline",
	size = "md",
	className,
	children,
	...props
}: ComponentProps<"a"> & {
	href: string
	variant?: BtnVariant
	size?: BtnSize
}) {
	return (
		<a href={href} className={buttonClass(variant, size, className)} {...props}>
			{children}
		</a>
	)
}

/* -------------------------------------------------------------- icon button */

/**
 * A square, icon-only control.
 *
 * The `aria-label` is required rather than optional: an icon button with no
 * accessible name is the single most common a11y defect in a toolbar, and
 * making the prop mandatory is the cheapest way to stop shipping one.
 */
export function IconButton({
	label,
	className,
	size = "md",
	children,
	...props
}: ComponentProps<"button"> & { label: string; size?: BtnSize }) {
	return (
		<button
			type="button"
			aria-label={label}
			title={label}
			className={cx(
				"inline-flex items-center justify-center rounded-[var(--radius)]",
				"text-[var(--text-muted)] hover:text-[var(--text-primary)]",
				"hover:bg-[var(--bg-elevated)] border border-transparent",
				"hover:border-[var(--border-color)] transition-colors cursor-pointer",
				"disabled:opacity-45 disabled:cursor-not-allowed",
				size === "sm" ? "h-6 w-6" : "h-8 w-8",
				className,
			)}
			{...props}
		>
			{children}
		</button>
	)
}

/* -------------------------------------------------------------------- chips */

/**
 * A monospace label for metadata: a count, a slug, a tag, a status.
 *
 * `tone` is the whole colour vocabulary. `neutral` for facts, `accent` for the
 * live/current one, the three signal tones for state.
 */
export function Chip({
	tone = "neutral",
	className,
	children,
}: {
	tone?: "neutral" | "accent" | "ok" | "warn" | "danger" | "info"
	className?: string
	children: ReactNode
}) {
	return (
		<span
			className={cx(
				"inline-flex items-center gap-1 rounded-[var(--radius)] border px-1.5 py-0.5",
				"font-mono text-[10px] leading-tight whitespace-nowrap",
				tone === "neutral" &&
					"bg-[var(--bg-elevated)] border-[var(--border-color)] text-[var(--text-muted)]",
				tone === "accent" &&
					"bg-[var(--accent-soft)] border-[color-mix(in_oklab,var(--accent)_35%,transparent)] text-[var(--accent)]",
				tone === "ok" &&
					"bg-[var(--ok-soft)] border-[color-mix(in_oklab,var(--ok)_35%,transparent)] text-[var(--ok)]",
				tone === "warn" &&
					"bg-[var(--warn-soft)] border-[color-mix(in_oklab,var(--warn)_35%,transparent)] text-[var(--warn)]",
				tone === "danger" &&
					"bg-[var(--danger-soft)] border-[color-mix(in_oklab,var(--danger)_35%,transparent)] text-[var(--danger)]",
				tone === "info" &&
					"bg-[var(--info-soft)] border-[color-mix(in_oklab,var(--info)_35%,transparent)] text-[var(--info)]",
				className,
			)}
		>
			{children}
		</span>
	)
}

/* ------------------------------------------------------------------- panels */

/**
 * The one card.
 *
 * A hairline box on the surface colour, with the sharp radius and NO shadow.
 * `--shadow-card` exists for the two places that float above the page (the
 * header, a popup) and a page full of shadowed boxes is exactly the look this
 * design avoids — depth here comes from the hairline, not from elevation.
 */
export function Panel({
	className,
	children,
	as: As = "div",
}: {
	className?: string
	children: ReactNode
	as?: "div" | "section" | "aside" | "article"
}) {
	return (
		<As
			className={cx(
				"bg-[var(--bg-surface)] border border-[var(--border-color)]",
				"rounded-[var(--radius-lg)]",
				className,
			)}
		>
			{children}
		</As>
	)
}

/* ---------------------------------------------------------------- headings */

/**
 * The small mono label above a block: "FOLDER STRUCTURE", "REVISION HISTORY".
 *
 * `as` exists because this is a heading visually and often a `<h2>` in the
 * document outline, but inside a card it is sometimes just a caption. Passing
 * the level keeps the outline honest without a second component.
 */
export function Eyebrow({
	as: As = "h2",
	icon,
	children,
	className,
}: {
	as?: "h1" | "h2" | "h3" | "div"
	icon?: ReactNode
	children: ReactNode
	className?: string
}) {
	return (
		<As
			className={cx(
				"flex items-center gap-1.5 font-mono text-[10px] font-semibold",
				"uppercase tracking-[0.14em] text-[var(--text-muted)]",
				className,
			)}
		>
			{icon}
			<span>{children}</span>
		</As>
	)
}

/**
 * The rule under a section heading.
 *
 * A `Separator` from ui-sdk rather than a `<div class="border-t">`: it carries
 * `role="separator"` and its orientation, which is the difference between "a
 * line" and "a division a screen reader announces".
 */
export function Rule({ className }: { className?: string }) {
	return (
		<Separator
			decorative
			className={cx("h-px w-full bg-[var(--border-color)]", className)}
		/>
	)
}

/* -------------------------------------------------------------- empty state */

/**
 * The "nothing here" block.
 *
 * Every list in the app needs one, and a bare sentence floating in whitespace
 * reads as a rendering bug rather than as an empty result. The dashed border is
 * the signal that it is a placeholder, not content.
 */
export function Empty({
	icon,
	title,
	description,
	action,
	className,
}: {
	icon?: ReactNode
	title: string
	description?: string
	action?: ReactNode
	className?: string
}) {
	return (
		<div
			className={cx(
				"flex flex-col items-center justify-center gap-2 text-center",
				"border border-dashed border-[var(--border-color)]",
				"rounded-[var(--radius-lg)] bg-[var(--bg-surface)] px-6 py-12",
				className,
			)}
		>
			{icon && <div className="text-[var(--text-dim)]">{icon}</div>}
			<p className="text-sm font-semibold text-[var(--text-primary)]">
				{title}
			</p>
			{description && (
				<p className="max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
					{description}
				</p>
			)}
			{action && <div className="mt-2">{action}</div>}
		</div>
	)
}

/* ----------------------------------------------------------------- skeleton */

/** A loading placeholder shaped like the thing that is loading. */
export function Skeleton({ className }: { className?: string }) {
	return (
		<div
			aria-hidden
			className={cx(
				"animate-pulse rounded-[var(--radius)] bg-[var(--bg-elevated)]",
				className,
			)}
		/>
	)
}

/* ---------------------------------------------------------------- data list */

/**
 * A label/value pair, as used by the document metadata block and the dashboard.
 *
 * `dt`/`dd` rather than two spans: this is a description list, and saying so
 * costs nothing and gives the pair an association that styling alone cannot.
 */
export function Field({
	label,
	children,
	className,
}: {
	label: string
	children: ReactNode
	className?: string
}) {
	return (
		<div className={cx("flex flex-col gap-0.5 min-w-0", className)}>
			<dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
				{label}
			</dt>
			<dd className="truncate text-xs text-[var(--text-secondary)]">
				{children}
			</dd>
		</div>
	)
}
