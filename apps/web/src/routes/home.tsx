/**
 * The home page (`/`).
 *
 * ## WHAT IT IS NOW
 *
 * A door into the corpus, in four movements: what this is and how to search it;
 * how much is in it; what it covers; what changed recently. It used to be a
 * landing page for the deployment — a hero addressed to agents, a metric derived
 * from a tool count, an interactive architecture diagram, and copy-paste client
 * configs. A reader who arrived for a document had to scroll past all of it.
 *
 * ## WHY THE SEARCH BOX IS A FORM
 *
 * `<form action="/search" method="get">` with `name="q"` is the no-JavaScript
 * path: the browser performs the GET and the query lands in the URL. With
 * scripting, the submit handler intercepts and asks the router instead, so the
 * query cache survives. One control, both behaviours, no feature detection.
 *
 * ## WHY THE SECTION CARDS ARE A GRID AND THE RECENT LIST IS A GRID TOO
 *
 * They are different questions. The section grid answers "what is in here",
 * which is a map and wants to be scanned. The recent list answers "what is new",
 * which is a feed and wants to be read top-left to bottom-right. Same visual
 * weight, different reading order — so they are two blocks, not one list.
 */
import { useNavigate } from "@tanstack/react-router"
import {
	ArrowRight,
	BookOpen,
	Clock,
	FileText,
	Folder,
	Layers,
	Plus,
	Search,
	Tag,
} from "lucide-react"
import { useState } from "react"
import { DocLink, SearchLink } from "#/components/DocLink"
import SearchBar from "#/components/SearchBar"
import { Chip, Eyebrow, LinkButton } from "#/components/ui"
import { useDocumentsQuery, useSectionsQuery } from "#/lib/queries"
import type { DocSummary } from "#/lib/shape"
import {
	buildFolderTree,
	byUpdatedDesc,
	docsInSection,
	sectionMeta,
	sectionsOrDefaults,
} from "#/lib/shape"
import { SITE_NAME, SITE_TAGLINE } from "#/lib/site"
import { countUniqueTags } from "#/routes/dashboard-data"

/**
 * The first five entries of a section, as an indented list.
 *
 * `buildFolderTree` is shared with the sidebar and the section page. The Next
 * home page had its own copy with a subtly different leaf rule, which is why
 * this is one function now rather than three.
 */
function SectionTree({
	section,
	docs,
}: {
	section: string
	docs: DocSummary[]
}) {
	const tree = buildFolderTree(docsInSection(docs, section), section)
	if (tree.length === 0) {
		return (
			<p className="py-1 font-mono text-[11px] text-[var(--text-dim)]">
				No pages
			</p>
		)
	}
	return (
		<ul className="space-y-px">
			{tree.slice(0, 5).map((node) => (
				<li key={node.slug}>
					<DocLink
						to={node.slug}
						title={node.title || node.name}
						className="group flex items-center gap-1.5 rounded-[var(--radius)] px-1 py-1 text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
					>
						{node.isLeaf && node.children.length === 0 ? (
							<FileText className="h-3 w-3 shrink-0 text-[var(--text-dim)]" />
						) : (
							<Folder className="h-3 w-3 shrink-0 text-[var(--text-dim)]" />
						)}
						<span className="truncate">{node.title || node.name}</span>
					</DocLink>
				</li>
			))}
		</ul>
	)
}

export function HomePage() {
	const { data: all = [], isPending: docsPending } = useDocumentsQuery()
	const { data: liveSections, isPending: sectionsPending } = useSectionsQuery()
	const sections = sectionsOrDefaults(liveSections)
	const navigate = useNavigate()

	// The hero search box is a doorway to /search, not a second search
	// implementation: it navigates with `?q=`, where the real console owns
	// debouncing, modes and results.
	const [query, setQuery] = useState("")

	const loading = docsPending || sectionsPending
	const recent = byUpdatedDesc(all).slice(0, 6)

	return (
		<div className="space-y-16">
			{/* ---------------------------------------------------------- hero */}
			<section className="pt-2">
				<h1 className="mb-2 text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
					{SITE_NAME}
				</h1>
				<p className="mb-7 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
					{SITE_TAGLINE}
				</p>

				<form
					action="/search"
					method="get"
					className="mb-6 max-w-2xl"
					onSubmit={(e) => {
						e.preventDefault()
						const q = query.trim()
						if (!q) return
						void navigate({ to: "/search", search: { q, mode: "hybrid" } })
					}}
				>
					<SearchBar
						value={query}
						onChange={setQuery}
						placeholder="Search the wiki…"
						onClear={() => setQuery("")}
						name="q"
					/>
					<input type="hidden" name="mode" value="hybrid" />
				</form>

				<div className="flex flex-wrap items-center gap-2">
					<DocLink
						to="docs"
						className="inline-flex h-9 items-center gap-2 rounded-[var(--radius)] border border-[var(--brand)] bg-[var(--brand)] px-3.5 text-xs font-semibold text-[var(--brand-fg)] transition-colors hover:border-[var(--brand-hover)] hover:bg-[var(--brand-hover)]"
					>
						<BookOpen className="h-4 w-4" />
						<span>Browse all pages</span>
						<ArrowRight className="h-3.5 w-3.5" />
					</DocLink>

					<SearchLink className="inline-flex h-9 items-center gap-2 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]">
						<Search className="h-4 w-4 text-[var(--text-muted)]" />
						<span>Search</span>
					</SearchLink>

					<LinkButton href="/create" variant="ghost" size="md">
						<Plus className="h-4 w-4" />
						<span>New page</span>
					</LinkButton>
				</div>
			</section>

			{/* ------------------------------------------------------- metrics */}
			{/*
			 * A single rule-separated row, not three cards. Three bordered boxes
			 * each holding one number is the most generic shape a dashboard can
			 * take; one row of label/value pairs reads as a masthead and takes a
			 * third of the vertical space.
			 */}
			<section className="grid grid-cols-3 divide-x divide-[var(--border-color)] border-y border-[var(--border-color)] py-5">
				<Metric
					icon={<FileText className="h-3.5 w-3.5" />}
					value={loading ? "—" : String(all.length)}
					label="Pages"
				/>
				<Metric
					icon={<Layers className="h-3.5 w-3.5" />}
					value={loading ? "—" : String(sections.length)}
					label="Sections"
				/>
				<Metric
					icon={<Tag className="h-3.5 w-3.5" />}
					value={loading ? "—" : String(countUniqueTags(all))}
					label="Tags"
				/>
			</section>

			{/* ------------------------------------------------------ sections */}
			<section>
				<Eyebrow icon={<Layers className="h-3 w-3" />} className="mb-4">
					Browse by section
				</Eyebrow>

				<div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
					{sections.map((s) => {
						const count = docsInSection(all, s.id).length
						return (
							<div
								key={s.id}
								className="flex flex-col rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 transition-colors hover:border-[var(--border-strong)]"
							>
								<div className="mb-2.5 flex items-start justify-between gap-2">
									<span aria-hidden className="text-lg leading-none">
										{s.icon}
									</span>
									<Chip tone={count > 0 ? "accent" : "neutral"}>
										{count} {count === 1 ? "page" : "pages"}
									</Chip>
								</div>

								<DocLink
									to={s.id}
									className="text-sm font-semibold text-[var(--text-primary)] hover:underline"
								>
									{s.label}
								</DocLink>
								{s.desc && (
									<p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
										{s.desc}
									</p>
								)}

								<div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5">
									<SectionTree section={s.id} docs={all} />
								</div>
							</div>
						)
					})}
				</div>
			</section>

			{/* -------------------------------------------------------- recent */}
			{recent.length > 0 && (
				<section>
					<div className="mb-4 flex items-center justify-between">
						<Eyebrow icon={<Clock className="h-3 w-3" />}>
							Recently updated
						</Eyebrow>
						<DocLink
							to="docs"
							className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
						>
							<span>All {all.length}</span>
							<ArrowRight className="h-3 w-3" />
						</DocLink>
					</div>

					<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
						{recent.map((d) => {
							const info = sectionMeta(d.section, sections)
							return (
								<DocLink
									key={d.slug}
									to={d.slug}
									className="group rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
								>
									<div className="mb-2 flex items-center justify-between gap-2">
										<span className="flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
											<span aria-hidden>{info.icon}</span>
											<span>{info.label}</span>
										</span>
										<time className="shrink-0 font-mono text-[11px] text-[var(--text-dim)]">
											{new Date(d.updatedAt).toLocaleDateString(undefined, {
												month: "short",
												day: "numeric",
											})}
										</time>
									</div>

									<h3 className="mb-2 truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:underline">
										{d.title}
									</h3>

									{d.tags.length > 0 && (
										<div className="flex flex-wrap gap-1">
											{d.tags.slice(0, 3).map((t) => (
												<span
													key={t}
													className="font-mono text-[10px] text-[var(--text-dim)]"
												>
													#{t}
												</span>
											))}
										</div>
									)}
								</DocLink>
							)
						})}
					</div>
				</section>
			)}
		</div>
	)
}

/**
 * One number in the masthead row.
 *
 * The value is mono and the label is mono-uppercase, so the three columns align
 * on their baselines regardless of the digits — which is the whole reason a
 * metric row reads as a masthead rather than as three unrelated boxes.
 */
function Metric({
	icon,
	value,
	label,
}: {
	icon: React.ReactNode
	value: string
	label: string
}) {
	return (
		<div className="flex flex-col items-center gap-0.5 px-2 first:pl-0 last:pr-0 sm:flex-row sm:items-baseline sm:justify-center sm:gap-2">
			<span className="text-[var(--text-dim)]" aria-hidden>
				{icon}
			</span>
			<span className="font-mono text-xl font-semibold tabular-nums text-[var(--text-primary)]">
				{value}
			</span>
			<span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
				{label}
			</span>
		</div>
	)
}
