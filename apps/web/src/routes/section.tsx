/**
 * The section index (`/:section`).
 *
 * ## THE SHAPE
 *
 * A breadcrumb, a masthead naming the section and its size, the folder tree, and
 * then every page in the section ordered by recency. The tree answers "how is
 * this organised"; the list answers "what is in it". They are the same documents
 * and both are worth having — the tree for a reader who knows what they want,
 * the list for one who does not.
 *
 * ## WHY THE FOLDER TREE IS NOT A `Tree` FROM @ui-sdk
 *
 * Every row is a link. `Tree` is a selection widget — it moves a highlight with
 * the arrow keys and reports a selected value — which is the wrong contract for
 * a list where each row is a destination and middle-click should open a tab. The
 * nesting is drawn with an indented hairline spine, which is the same depth cue
 * the sidebar uses.
 *
 * ## WHY THE MASTHEAD HAS NO CARD
 *
 * A bordered box around a heading and a count, on a page whose entire content is
 * also bordered boxes, makes the page read as a stack of equal-weight panels.
 * The masthead is separated by the rule beneath it instead, so it is visibly the
 * page's own title rather than the first card in a list.
 */
import { Link, useParams } from "@tanstack/react-router"
import { Clock, FileDown, FileText, Folder, Plus } from "lucide-react"
import { DocLink } from "#/components/DocLink"
import { Chip, Eyebrow, LinkButton } from "#/components/ui"
import { useDocumentsQuery, useSectionsQuery } from "#/lib/queries"
import type { TreeNode } from "#/lib/shape"
import {
	buildFolderTree,
	byUpdatedDesc,
	docsInSection,
	sectionMeta,
	sectionsOrDefaults,
} from "#/lib/shape"
import { SITE_NAME } from "#/lib/site"

/**
 * The folder tree, with the current path highlighted.
 *
 * Takes the pathname rather than a matched-segment id because the section page
 * is reached by many URLs (`/docs`, `/docs/setup/install`) and the active row is
 * defined by prefix, not by an exact route match.
 */
function TreeList({
	nodes,
	pathname,
}: {
	nodes: TreeNode[]
	pathname: string
}) {
	return (
		<ul className="space-y-px">
			{nodes.map((node) => {
				const isFolder = node.children.length > 0
				const isActive = pathname === `/${node.slug}`
				const hasActiveChild = pathname.startsWith(`/${node.slug}/`)

				return (
					<li key={node.slug}>
						<DocLink
							to={node.slug}
							aria-current={isActive ? "page" : undefined}
							className={[
								"flex items-center justify-between gap-2 rounded-[var(--radius)] px-2 py-1.5 text-xs transition-colors",
								isActive
									? "border border-[var(--border-color)] bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]"
									: hasActiveChild
										? "text-[var(--text-primary)]"
										: "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
							].join(" ")}
						>
							<span className="flex min-w-0 items-center gap-1.5">
								<span className="shrink-0 text-[var(--text-dim)]">
									{isFolder ? (
										<Folder className="h-3.5 w-3.5" />
									) : (
										<FileText className="h-3.5 w-3.5" />
									)}
								</span>
								<span className="truncate font-medium">
									{node.title || node.name}
								</span>
							</span>
							{isFolder && (
								<span className="shrink-0 font-mono text-[10px] text-[var(--text-dim)]">
									{node.docCount}
								</span>
							)}
						</DocLink>

						{node.children.length > 0 && (
							<div className="ml-3 mt-px border-l border-[var(--border-color)] pl-2">
								<TreeList nodes={node.children} pathname={pathname} />
							</div>
						)}
					</li>
				)
			})}
		</ul>
	)
}

export function SectionPage() {
	const { section } = useParams({ from: "/$section/" })
	const { data: all = [] } = useDocumentsQuery()
	const { data: liveSections } = useSectionsQuery()

	const info = sectionMeta(section, sectionsOrDefaults(liveSections))
	const sectionDocs = docsInSection(all, section)
	const tree = buildFolderTree(sectionDocs, section)
	const pathname = `/${section}`

	return (
		<div className="space-y-10">
			{/* --------------------------------------------------- breadcrumb */}
			<nav
				aria-label="Breadcrumb"
				className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-dim)]"
			>
				<Link
					to="/"
					className="transition-colors hover:text-[var(--text-primary)]"
				>
					{SITE_NAME}
				</Link>
				<span aria-hidden>/</span>
				<span className="font-semibold text-[var(--text-muted)]">
					{info.label}
				</span>
			</nav>

			{/* ----------------------------------------------------- masthead */}
			<header className="border-b border-[var(--border-color)] pb-6">
				<div className="mb-2 flex items-center gap-2.5">
					<span
						aria-hidden
						className="flex h-9 w-9 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] text-lg"
					>
						{info.icon}
					</span>
					<Eyebrow as="div" className="text-[var(--text-dim)]">
						Section · {section}
					</Eyebrow>
				</div>

				<h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
					{info.label}
				</h1>

				{info.desc && (
					<p className="mt-2 max-w-2xl text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
						{info.desc}
					</p>
				)}

				<div className="mt-4 flex flex-wrap items-center gap-2">
					<Chip tone={sectionDocs.length > 0 ? "neutral" : "warn"}>
						{sectionDocs.length} {sectionDocs.length === 1 ? "page" : "pages"}
					</Chip>

					{sectionDocs.length > 0 && (
						<DocLink
							to={`${section}/export`}
							title={`Export every page in ${info.label}`}
							className="inline-flex h-7 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
						>
							<FileDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
							<span>Export PDF</span>
						</DocLink>
					)}

					<LinkButton href="/create" variant="solid" size="sm">
						<Plus className="h-3.5 w-3.5" />
						<span>New page</span>
					</LinkButton>
				</div>
			</header>

			{/* --------------------------------------------------- folder tree */}
			{tree.length > 0 && (
				<section>
					<Eyebrow icon={<Folder className="h-3 w-3" />} className="mb-3">
						Folder structure
					</Eyebrow>
					<TreeList nodes={tree} pathname={pathname} />
				</section>
			)}

			{/* --------------------------------------------------- all pages */}
			{sectionDocs.length > 0 ? (
				<section>
					<div className="mb-3 flex items-center justify-between">
						<Eyebrow icon={<FileText className="h-3 w-3" />}>
							All pages in {info.label}
						</Eyebrow>
						<span className="font-mono text-[10px] text-[var(--text-dim)]">
							newest first
						</span>
					</div>

					{/*
					 * Rows on hairlines, not cards. Twelve bordered cards at 80px each
					 * is 960px of chrome to show twelve titles; a divided list shows the
					 * same thing in half the height and lets the eye run down the titles.
					 */}
					<ul className="border-t border-[var(--border-color)]">
						{byUpdatedDesc(sectionDocs).map((d) => (
							<li key={d.slug}>
								<DocLink
									to={d.slug}
									className="group flex items-center justify-between gap-4 border-b border-[var(--border-color)] py-3 transition-colors hover:bg-[var(--bg-surface)]"
								>
									<div className="flex min-w-0 items-center gap-2.5">
										<FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" />
										<div className="min-w-0">
											<h3 className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:underline">
												{d.title}
											</h3>
											{d.tags.length > 0 && (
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
									</div>

									<time className="flex shrink-0 items-center gap-1 font-mono text-[11px] text-[var(--text-dim)]">
										<Clock className="h-3 w-3" />
										<span>
											{new Date(d.updatedAt).toLocaleDateString(undefined, {
												month: "short",
												day: "numeric",
												year: "numeric",
											})}
										</span>
									</time>
								</DocLink>
							</li>
						))}
					</ul>
				</section>
			) : (
				<div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-color)] bg-[var(--bg-surface)] px-6 py-14 text-center">
					<p className="text-sm font-semibold text-[var(--text-primary)]">
						No pages in this section yet
					</p>
					<p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-muted)]">
						Create the first one, or browse another section from the header.
					</p>
					<LinkButton
						href="/create"
						variant="outline"
						size="sm"
						className="mt-4"
					>
						<Plus className="h-3.5 w-3.5" />
						<span>New page</span>
					</LinkButton>
				</div>
			)}
		</div>
	)
}
