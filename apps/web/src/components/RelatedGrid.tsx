/**
 * Pages related to the one being read.
 *
 * `useRelatedQuery` returns the nearest neighbours by embedding similarity. The
 * list is capped at four: a "related" block is a nudge toward the next page, and
 * a grid of twelve stops being a nudge and starts being a second search result
 * page.
 *
 * The skeleton renders the same four boxes at the same height as the real cards,
 * so the section does not jump when the data lands.
 */
import { Sparkles } from "lucide-react"
import { DocLink } from "#/components/DocLink"
import { Eyebrow } from "#/components/ui"
import { useRelatedQuery } from "#/lib/queries"
import { sectionMeta } from "#/lib/shape"

export default function RelatedGrid({ slug }: { slug: string }) {
	const { data, isPending, isError } = useRelatedQuery(slug, 4)
	const related = data ?? []

	if (isPending) {
		return (
			<div className="mt-12 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				{Array.from({ length: 4 }).map((_, i) => (
					<div
						key={i}
						className="h-[72px] animate-pulse rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)]"
					/>
				))}
			</div>
		)
	}

	if (isError || related.length === 0) return null

	return (
		<aside className="mt-12 border-t border-[var(--border-color)] pt-8">
			<Eyebrow icon={<Sparkles className="h-3 w-3" />} className="mb-3">
				Related pages
			</Eyebrow>

			<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
				{related.map((r) => {
					const info = sectionMeta(r.section)
					return (
						<DocLink
							key={r.slug}
							to={r.slug}
							className="group rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
						>
							<div className="mb-1.5 flex items-center justify-between gap-2">
								<span className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
									<span aria-hidden>{info.icon}</span>
									<span>{info.label}</span>
								</span>
								<time className="shrink-0 font-mono text-[11px] text-[var(--text-dim)]">
									{new Date(r.updatedAt).toLocaleDateString(undefined, {
										month: "short",
										day: "numeric",
									})}
								</time>
							</div>
							<h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:underline">
								{r.title}
							</h3>
						</DocLink>
					)
				})}
			</div>
		</aside>
	)
}
