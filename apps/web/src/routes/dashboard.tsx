/**
 * /dashboard — corpus metrics, live queue strip, and a tag cloud.
 *
 * Ported from apps/web/app/dashboard/page.tsx. The structural change is forced
 * by the target platform: that page was an async server component calling
 * @mcpedia/core directly, and it had to become a route loader that fetches over
 * oRPC. Everything it computed from the data still happens, now in the browser
 * (see src/routes/dashboard-data.ts, where the shaping lives and is tested).
 *
 * The two client islands of the old page — the queue strip and the tag cloud —
 * stay islands. They poll on their own intervals rather than being folded into
 * the loader, because a queue that goes busy right now should update without a
 * navigation.
 *
 * BOTH ISLANDS RENDER null UNTIL THEIR FIRST SUCCESSFUL POLL, as before: the old
 * page did `if (!data) return null`, so the dashboard never reserved space for a
 * strip that has not loaded.
 *
 * ## WHAT THIS PAGE IS NOT
 *
 * It is not a status board for the deployment. It is a map of the corpus: how
 * much of it there is, how it divides, what it is about, and what moved
 * recently. The section bars are the whole point of the page — a reader can see
 * at a glance that one section is most of the wiki and another is a stub.
 */

import { ArrowUpRight, FileText, Layers, Plus, Tag } from "lucide-react"
import { QueueStrip } from "#/components/QueueBadge"
import TagCloud from "#/components/TagCloud"
import { Chip, Eyebrow, LinkButton } from "#/components/ui"
import { fetchDocuments, fetchSections } from "#/lib/api"
import {
	countUniqueTags,
	type DashboardData,
	recentDocuments,
	sectionShare,
} from "./dashboard-data"

/**
 * The loader, exported for src/routes.tsx.
 *
 * WHY THE ROUTE IS BUILT THERE AND NOT HERE. TanStack infers loader-data types
 * from the literal `createRoute({...})` call site and the assembled tree. A
 * route built inside a factory function loses that entirely — `useLoaderData`
 * degrades to `never`, which is not a type error you can see, it is a silently
 * untyped surface. So each route module exports its loader and its component,
 * and src/routes.tsx composes the tree from literals, where inference works.
 */
export async function dashboardLoader(): Promise<DashboardData> {
	// Independent reads, issued together: half the time-to-first-paint versus
	// awaiting in sequence.
	const [docs, sections] = await Promise.all([
		fetchDocuments(),
		fetchSections(),
	])
	return { docs, sections }
}

/**
 * The presentation, split from the route wiring so this module is only about
 * data flow. Every number comes from the loader; nothing fetches here.
 */
export function DashboardView({ data }: { data: DashboardData }) {
	const { docs, sections } = data
	const totalTags = countUniqueTags(docs)
	const recent = recentDocuments(docs)

	return (
		<div className="max-w-5xl space-y-10">
			<header className="flex flex-col justify-between gap-4 border-b border-[var(--border-color)] pb-6 sm:flex-row sm:items-start">
				<div>
					<h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
						Overview
					</h1>
					<p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
						Every page in the wiki, by section and tag, with the most recent
						edits.
					</p>
				</div>
				<LinkButton href="/create" variant="solid" size="sm">
					<Plus className="h-3.5 w-3.5" />
					<span>New page</span>
				</LinkButton>
			</header>

			{/*
			 * One rule-separated row of numbers rather than three bordered cards.
			 * The cards made three single-value boxes the visual weight of the
			 * section breakdown below them, when they are a summary OF it.
			 */}
			<div className="grid grid-cols-3 divide-x divide-[var(--border-color)] border-y border-[var(--border-color)] py-5">
				<Stat
					icon={<FileText className="h-3.5 w-3.5" />}
					value={docs.length}
					label="Pages"
					note="in the wiki"
				/>
				<Stat
					icon={<Layers className="h-3.5 w-3.5" />}
					value={sections.length}
					label="Sections"
					note={sections.map((s) => s.id).join(" · ") || "none"}
				/>
				<Stat
					icon={<Tag className="h-3.5 w-3.5" />}
					value={totalTags}
					label="Tags"
					note="unique"
				/>
			</div>

			{/* Queue strip — polls on its own interval, renders nothing until it
			    has a first reading. */}
			<QueueStrip />

			<section>
				<Eyebrow icon={<Layers className="h-3 w-3" />} className="mb-4">
					Section breakdown
				</Eyebrow>

				{/*
				 * Bars, not a table. The question is "what share of the wiki is
				 * each section", which is a proportion — a number in a column
				 * makes the reader do the comparison the bar does for them.
				 *
				 * The bar is aria-hidden and the count beside it is not: a bar
				 * whose width means "68%" announces nothing useful, while the
				 * number is what a screen reader should read.
				 */}
				<div className="space-y-2.5">
					{sections.map((s) => {
						const pct = sectionShare(s.docCount, docs.length)
						return (
							<a
								key={s.id}
								href={`/${s.id}`}
								className="group flex items-center gap-3"
							>
								<span aria-hidden className="w-5 shrink-0 text-center text-sm">
									{s.icon}
								</span>
								<span className="w-28 shrink-0 truncate text-xs font-semibold text-[var(--text-primary)] group-hover:underline">
									{s.label}
								</span>
								<span
									aria-hidden
									className="h-1.5 flex-1 overflow-hidden rounded-[var(--radius-pill)] bg-[var(--bg-elevated)]"
								>
									<span
										className="block h-full rounded-[var(--radius-pill)] bg-[var(--brand)]"
										style={{ width: `${pct}%` }}
									/>
								</span>
								<span className="w-20 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
									{s.docCount} · {pct}%
								</span>
							</a>
						)
					})}
				</div>
			</section>

			<section>
				<TagCloud limit={30} />
			</section>

			{recent.length > 0 && (
				<section>
					<Eyebrow icon={<FileText className="h-3 w-3" />} className="mb-3">
						Recently updated
					</Eyebrow>

					<ul className="border-t border-[var(--border-color)]">
						{recent.map((d) => (
							<li key={d.slug}>
								<a
									href={`/${d.slug}`}
									className="group flex items-center justify-between gap-3 border-b border-[var(--border-color)] py-2.5 transition-colors hover:bg-[var(--bg-surface)]"
								>
									<div className="min-w-0">
										<div className="flex items-center gap-2">
											<Chip tone="neutral">
												<span className="uppercase">{d.section}</span>
											</Chip>
											<span className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:underline">
												{d.title}
											</span>
										</div>
										{(d.tags?.length ?? 0) > 0 && (
											<div className="mt-1 flex flex-wrap gap-1.5">
												{d.tags.slice(0, 4).map((t) => (
													<span
														key={t}
														className="font-mono text-[10px] text-[var(--text-dim)]"
													>
														#{t}
													</span>
												))}
											</div>
										)}
									</div>

									<span className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-[var(--text-dim)]">
										<time>
											{new Date(d.updatedAt).toLocaleDateString(undefined, {
												month: "short",
												day: "numeric",
											})}
										</time>
										<ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
									</span>
								</a>
							</li>
						))}
					</ul>
				</section>
			)}
		</div>
	)
}

/**
 * One figure in the summary row.
 *
 * The value is mono and tabular, the label mono-uppercase, the note the only
 * sans text — so the three columns line up on their baselines and the numbers
 * are the thing the eye lands on.
 */
function Stat({
	icon,
	value,
	label,
	note,
}: {
	icon: React.ReactNode
	value: number
	label: string
	note: string
}) {
	return (
		<div className="flex flex-col gap-0.5 px-4 first:pl-0 last:pr-0">
			<span className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
				<span aria-hidden className="text-[var(--text-dim)]">
					{icon}
				</span>
				{label}
			</span>
			<span className="font-mono text-2xl font-semibold tabular-nums leading-none text-[var(--text-primary)]">
				{value}
			</span>
			<span className="truncate font-mono text-[10px] text-[var(--text-dim)]">
				{note}
			</span>
		</div>
	)
}
