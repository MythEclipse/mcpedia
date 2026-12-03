/**
 * Live queue status, polled.
 *
 * ## WHY THERE ARE STILL TWO COMPONENTS
 *
 * `QueueStrip` (the dashboard's chip strip) and `QueueBadge` (the one-line
 * summary) came from two different files on the Next side and behaved
 * differently: the strip always shows all five chips in a fixed order and hides
 * the delayed one at zero; the badge collapses to "index idle" when there is no
 * work at all. Merging them would silently change the dashboard, so they stay
 * two functions over one hook.
 *
 * ## WHY `role="status"` IS ON BOTH
 *
 * These update on a timer. Without a live region a screen reader user has no way
 * to learn that a job finished; the page just changes. `aria-live="polite"` on
 * the wrapper is what turns a poll into an announcement.
 *
 * ## THE FAILURE MODE THIS DESIGNED FOR
 *
 * The query runs with `retry: false`, and the API returns zeroed counters when
 * Redis is down. So the badge settles on "idle" rather than spinning forever —
 * a wrong-but-quiet reading is better here than an eternal spinner, because the
 * index genuinely cannot make progress while its queue is unreachable.
 */
import { AlertTriangle, CheckCircle2, Clock, Hourglass } from "lucide-react"
import { Chip } from "#/components/ui"
import { useQueueCounts } from "#/lib/queries"

export function QueueBadge() {
	const { data, error, isLoading } = useQueueCounts()

	if (isLoading) {
		return (
			<Chip tone="neutral">
				<Hourglass className="h-3 w-3 animate-spin" />
				queue…
			</Chip>
		)
	}

	if (error || !data) return null

	const total = data.waiting + data.active + data.delayed
	const hasWork = total > 0 || data.failed > 0

	if (!hasWork) {
		return (
			<Chip tone="ok">
				<CheckCircle2 className="h-3 w-3" />
				index idle
			</Chip>
		)
	}

	return (
		<span
			role="status"
			aria-live="polite"
			title={`waiting:${data.waiting} active:${data.active} delayed:${data.delayed} failed:${data.failed}`}
		>
			<Chip tone={data.failed > 0 ? "warn" : "neutral"}>
				{data.failed > 0 ? (
					<AlertTriangle className="h-3 w-3" />
				) : (
					<Clock className="h-3 w-3" />
				)}
				<span>
					q:{data.waiting}w · {data.active}a
					{data.delayed ? ` · ${data.delayed}d` : ""}
					{data.failed ? ` · ${data.failed}✕` : ""}
				</span>
			</Chip>
		</span>
	)
}

/**
 * The dashboard's queue strip — five chips, fixed order, delayed hidden at zero.
 *
 * Renders nothing until the first poll succeeds: the old page did
 * `if (!data) return null`, so the dashboard never reserved space for a strip
 * that has not loaded.
 */
export function QueueStrip() {
	const { data } = useQueueCounts()

	if (!data) return null

	const items: {
		label: string
		value: number
		tone: "neutral" | "info" | "ok" | "warn"
	}[] = [
		{ label: "waiting", value: data.waiting, tone: "neutral" },
		{ label: "active", value: data.active, tone: "info" },
		// Present only when non-zero. This is the strip's one behavioural
		// difference from the badge's inline summary.
		...(data.delayed
			? [{ label: "delayed", value: data.delayed, tone: "neutral" as const }]
			: []),
		{
			label: "failed",
			value: data.failed,
			tone: data.failed ? ("warn" as const) : ("neutral" as const),
		},
		{ label: "completed", value: data.completed, tone: "ok" },
	]

	return (
		<div
			role="status"
			aria-live="polite"
			className="flex flex-wrap items-center gap-1.5"
		>
			{items.map((it) => (
				<Chip key={it.label} tone={it.tone}>
					<span className="text-[var(--text-dim)]">{it.label}</span>
					<strong className="font-semibold">{it.value}</strong>
				</Chip>
			))}
		</div>
	)
}
