/**
 * The "nothing here" and "that failed" panels.
 *
 * ## WHY THE EMPTY STATE HAS A DASHED BORDER
 *
 * An empty result rendered as a bare sentence in whitespace is indistinguishable
 * from a component that failed to render. The dashed hairline says "this is a
 * placeholder" without a shadow or a coloured box, which is the same vocabulary
 * the rest of the tree uses for structure.
 *
 * ## WHY `icon` IS A COMPONENT, NOT A NODE
 *
 * Call sites pass `icon={Folder}` — a lucide component. Taking the component
 * rather than a rendered element is what lets this file own the size and colour
 * of the glyph, so an empty state never renders a 40px icon because a caller
 * passed `className="w-10 h-10"`.
 */
import type { LucideIcon } from "lucide-react"
import { AlertTriangle, Inbox } from "lucide-react"
import { Btn } from "#/components/ui"

export function EmptyState({
	title = "No results",
	description,
	icon: Icon = Inbox,
	action,
}: {
	title?: string
	description?: string
	icon?: LucideIcon
	action?: { label: string; href: string }
}) {
	return (
		<div className="flex flex-col items-center justify-center gap-3 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-color)] bg-[var(--bg-surface)] px-6 py-14 text-center">
			<div className="flex h-9 w-9 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-dim)]">
				<Icon className="h-4 w-4" />
			</div>
			<div className="space-y-1">
				<p className="text-sm font-semibold text-[var(--text-primary)]">
					{title}
				</p>
				{description && (
					<p className="mx-auto max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
						{description}
					</p>
				)}
			</div>
			{action && (
				<a href={action.href} className="mt-1">
					<Btn variant="outline" size="sm">
						{action.label}
					</Btn>
				</a>
			)}
		</div>
	)
}

/**
 * The failure panel.
 *
 * Amber, not red: a failed read is usually a transient transport problem, and
 * red is reserved for the destructive confirmations (delete, restore). The
 * message is shown verbatim rather than replaced with a generic sentence,
 * because the API's own words are the only thing that says WHAT failed.
 */
export function ErrorState({
	message,
	onRetry,
}: {
	message?: string
	onRetry?: () => void
}) {
	return (
		<div
			role="alert"
			className="flex items-start gap-2.5 rounded-[var(--radius-lg)] border border-[color-mix(in_oklab,var(--warn)_35%,transparent)] bg-[var(--warn-soft)] p-3.5"
		>
			<AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--warn)]" />
			<div className="min-w-0 flex-1">
				<p className="text-xs font-semibold text-[var(--text-primary)]">
					Something went wrong
				</p>
				{message && (
					<p className="mt-1 break-words font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
						{message}
					</p>
				)}
			</div>
			{onRetry && (
				<Btn variant="outline" size="sm" onClick={onRetry} className="shrink-0">
					Retry
				</Btn>
			)}
		</div>
	)
}
