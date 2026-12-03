/**
 * The popular-tags cloud.
 *
 * ## WHY THE WEIGHT IS OPACITY AND NOT FONT SIZE
 *
 * A cloud whose tags vary in size reflows on every render: each tag's width
 * changes with its rank, so the line wrapping shifts when the counts change. The
 * Next version used opacity for the same reason and it is kept — the eye reads
 * relative frequency from the ink density without the layout moving.
 *
 * ## WHY THE HREF COMES FROM `searchHref`
 *
 * The tag has to be URL-encoded. A tag containing `#` or `&` written into the
 * query string unencoded silently truncates the search, which reads as "this tag
 * has no results" rather than as a bug.
 */
import { Tag } from "lucide-react"
import { Eyebrow } from "#/components/ui"
import { useTagsQuery } from "#/lib/queries"
import { searchHref } from "#/lib/shape"

/**
 * The query key for a tag list at a given limit.
 *
 * Re-exported from lib/queries rather than reimplemented here: the key and the
 * hook that uses it must not be able to drift, which is exactly what happened
 * while the key lived in this file and the query in another.
 */
export { qk as queryKeys } from "#/lib/queries"

/**
 * Font weight per tag, relative to the most common one.
 *
 * The Next component wrote `opacity: 0.45 + intensity * 0.55`, i.e. a range of
 * 0.45..1. That is kept. `max` is floored at 1 so a corpus where every tag has
 * count 0 cannot divide by zero.
 */
export function tagOpacity(count: number, max: number): number {
	const intensity = count / max
	return 0.45 + intensity * 0.55
}

export default function TagCloud({ limit = 24 }: { limit?: number }) {
	const { data, isLoading } = useTagsQuery(limit)
	const tags = data ?? []

	if (isLoading) {
		return (
			<div className="flex animate-pulse flex-wrap gap-1.5">
				{Array.from({ length: 8 }).map((_, i) => (
					<div
						key={i}
						className="h-6 w-16 rounded-[var(--radius)] bg-[var(--bg-elevated)]"
					/>
				))}
			</div>
		)
	}

	if (tags.length === 0) return null

	const max = Math.max(...tags.map((t) => t.count), 1)

	return (
		<div className="space-y-3">
			<div className="flex items-center gap-2">
				<Eyebrow icon={<Tag className="h-3 w-3" />}>Popular tags</Eyebrow>
				<span className="font-mono text-[11px] text-[var(--text-dim)]">
					{tags.length}
				</span>
			</div>

			<div className="flex flex-wrap gap-1.5">
				{tags.map(({ tag, count }) => (
					<a
						key={tag}
						href={searchHref(tag)}
						style={{ opacity: tagOpacity(count, max) }}
						className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-color)] bg-[var(--bg-surface)] py-0.5 pl-2 pr-1 font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
						title={`${count} document${count !== 1 ? "s" : ""}`}
					>
						<span>{tag}</span>
						<span className="rounded-[var(--radius-pill)] bg-[var(--bg-elevated)] px-1.5 text-[10px] font-semibold text-[var(--text-muted)]">
							{count}
						</span>
					</a>
				))}
			</div>
		</div>
	)
}
