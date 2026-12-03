/**
 * The sidebar: a filter box over every section's folder tree.
 *
 * ## WHY THIS IS NOT A `Tree`
 *
 * @ui-sdk/react's `Tree` is a selection widget — arrow keys move a highlight and
 * Enter selects a row. This sidebar is a NAVIGATION list: every row is a link,
 * so the browser's own link semantics (middle-click, open in new tab, the status
 * bar) are the point, and wrapping them in a treeitem would take those away in
 * exchange for a keyboard model that duplicates Tab. It is a `<nav>` of nested
 * lists, which is what it actually is.
 *
 * ## WHY THE INDENT IS A BORDER, NOT MARGIN
 *
 * Each nested level draws a 1px spine at its own left edge. That is the only
 * depth cue in the tree, and it is what lets a reader see at a glance how deep a
 * page sits — a margin alone leaves a deep branch floating with nothing to
 * follow back to its parent.
 *
 * ## WHY THE COLLAPSE STATE IS NOT PERSISTED
 *
 * It is per-visit and per-browser. A reader who collapsed a noisy folder last
 * week and cannot find it now has no way to discover that the row exists; the
 * default (expanded) is the one that never hides content.
 */
import { useRouterState } from "@tanstack/react-router"
import {
	ChevronRight,
	FileText,
	Folder,
	FolderOpen,
	Plus,
	X,
} from "lucide-react"
import { useMemo, useState } from "react"
import { DocLink } from "#/components/DocLink"
import { InlineSearchBar } from "#/components/SearchBar"
import { useDocumentsQuery, useSectionsQuery } from "#/lib/queries"
import type { TreeNode } from "#/lib/shape"
import { buildFolderTree, sectionMeta } from "#/lib/shape"

/**
 * One row and, when it is an open folder, its children.
 *
 * `pathname` rather than a matched route id: the same row is the active one for
 * `/docs/setup` and for every deeper URL under it, which is a prefix test and
 * not a route match.
 */
function TreeNodeItem({
	node,
	pathname,
	collapsed,
	onToggle,
}: {
	node: TreeNode
	pathname: string
	collapsed: Record<string, boolean>
	onToggle: (slug: string) => void
}) {
	const isFolder = node.children.length > 0
	const isActive = pathname === `/${node.slug}`
	const isCollapsed = collapsed[node.slug] ?? false

	return (
		<li>
			<div
				className={[
					"group flex items-center gap-1 rounded-[var(--radius)] pr-1 transition-colors",
					isActive
						? "bg-[var(--bg-elevated)] text-[var(--text-primary)]"
						: "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
				].join(" ")}
			>
				{/*
				 * The chevron is its own button so that toggling a folder does not
				 * navigate into it — the two are different intentions and one control
				 * cannot serve both. It sits before the link so the link's own hit area
				 * covers the label, which is what a reader aims at.
				 */}
				{isFolder ? (
					<button
						type="button"
						onClick={() => onToggle(node.slug)}
						aria-label={isCollapsed ? "Expand folder" : "Collapse folder"}
						aria-expanded={!isCollapsed}
						className="shrink-0 cursor-pointer rounded p-1 text-[var(--text-dim)] transition-colors hover:text-[var(--text-primary)]"
					>
						<ChevronRight
							className={[
								"h-3 w-3 transition-transform duration-150",
								isCollapsed ? "" : "rotate-90",
							].join(" ")}
						/>
					</button>
				) : (
					<span className="w-[22px] shrink-0" aria-hidden />
				)}

				<DocLink
					to={node.slug}
					title={node.title || node.name}
					aria-current={isActive ? "page" : undefined}
					className={[
						"flex min-w-0 flex-1 items-center gap-1.5 py-1.5 text-xs",
						isActive ? "font-semibold" : "",
					].join(" ")}
				>
					<span className="shrink-0 text-[var(--text-dim)]">
						{isFolder ? (
							isCollapsed ? (
								<Folder className="h-3.5 w-3.5" />
							) : (
								<FolderOpen className="h-3.5 w-3.5" />
							)
						) : (
							<FileText className="h-3.5 w-3.5" />
						)}
					</span>
					<span className="truncate">{node.title || node.name}</span>
				</DocLink>

				{isFolder && !isActive && (
					<span className="shrink-0 font-mono text-[10px] text-[var(--text-dim)]">
						{node.docCount}
					</span>
				)}
			</div>

			{isFolder && !isCollapsed && (
				<ul className="ml-2.5 mt-0.5 space-y-px border-l border-[var(--border-color)] pl-1.5">
					{node.children.map((child) => (
						<TreeNodeItem
							key={child.slug}
							node={child}
							pathname={pathname}
							collapsed={collapsed}
							onToggle={onToggle}
						/>
					))}
				</ul>
			)}
		</li>
	)
}

export default function Sidebar() {
	const { data: docs = [] } = useDocumentsQuery()
	// Headings come from the registry, not from the id. Without the live list
	// `sectionMeta` falls back to the title-cased id, so this sidebar rendered
	// "📁 Ctf" next to a header nav rendering "🚩 CTF" — the same section named
	// two ways on one screen.
	const { data: liveSections } = useSectionsQuery()
	const [filterText, setFilterText] = useState("")
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
	const pathname = useRouterState({ select: (s) => s.location.pathname })

	function toggle(slug: string) {
		setCollapsed((prev) => ({ ...prev, [slug]: !prev[slug] }))
	}

	const filteredDocs = useMemo(() => {
		const needle = filterText.trim().toLowerCase()
		if (!needle) return docs
		return docs.filter(
			(d) =>
				d.title.toLowerCase().includes(needle) ||
				d.slug.toLowerCase().includes(needle) ||
				d.tags.some((t: string) => t.toLowerCase().includes(needle)),
		)
	}, [docs, filterText])

	const grouped = useMemo(() => {
		const ids = new Set(
			filteredDocs.map((d) => (d.section || "docs").toLowerCase()),
		)
		return [...ids]
			.map((id) => sectionMeta(id, liveSections))
			.sort((a, b) => a.label.localeCompare(b.label))
	}, [filteredDocs, liveSections])

	return (
		<nav
			aria-label="Contents"
			className="flex h-full select-none flex-col px-3 py-4"
		>
			<div className="mb-3">
				<InlineSearchBar
					value={filterText}
					onChange={setFilterText}
					placeholder="Filter pages…"
				/>
			</div>

			<div className="mb-2 flex items-center justify-between px-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-dim)]">
				<span>Contents</span>
				<span>
					{filteredDocs.length}
					{filterText ? `/${docs.length}` : ""}
				</span>
			</div>

			<div className="flex-1 space-y-4 overflow-y-auto pr-1">
				{grouped.map((section) => {
					const sectionDocs = filteredDocs.filter(
						(d) => (d.section || "docs").toLowerCase() === section.id,
					)
					if (sectionDocs.length === 0) return null
					// `buildFolderTree` builds from whatever list it is given — its
					// second argument is unused. Passing `filteredDocs` (every
					// section's documents) made each heading render the WHOLE corpus,
					// so "Docs" and "Notes" both listed the same pages. It takes
					// `sectionDocs`.
					const tree = buildFolderTree(sectionDocs, section.id)
					const active =
						pathname === `/${section.id}` ||
						pathname.startsWith(`/${section.id}/`)

					return (
						<div key={section.id}>
							<DocLink
								to={section.id}
								aria-current={
									pathname === `/${section.id}` ? "page" : undefined
								}
								className={[
									"mb-1 flex items-center justify-between gap-1.5 rounded-[var(--radius)] px-1.5 py-1",
									"font-mono text-[10px] font-semibold uppercase tracking-[0.12em] transition-colors",
									active
										? "text-[var(--text-primary)]"
										: "text-[var(--text-muted)] hover:text-[var(--text-primary)]",
								].join(" ")}
							>
								<span className="flex min-w-0 items-center gap-1.5">
									<span aria-hidden className="text-[11px]">
										{section.icon}
									</span>
									<span className="truncate">{section.label}</span>
								</span>
								<span className="font-mono text-[10px] font-normal text-[var(--text-dim)]">
									{sectionDocs.length}
								</span>
							</DocLink>

							<ul className="space-y-px">
								{tree.map((node) => (
									<TreeNodeItem
										key={node.slug}
										node={node}
										pathname={pathname}
										collapsed={collapsed}
										onToggle={toggle}
									/>
								))}
							</ul>
						</div>
					)
				})}

				{filteredDocs.length === 0 && (
					<div className="flex flex-col items-center gap-2 py-10 text-center">
						<p className="font-mono text-[11px] text-[var(--text-dim)]">
							No matching pages
						</p>
						{filterText && (
							<button
								type="button"
								onClick={() => setFilterText("")}
								className="flex cursor-pointer items-center gap-1 font-mono text-[10px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
							>
								<X className="h-3 w-3" />
								Clear filter
							</button>
						)}
					</div>
				)}
			</div>

			<div className="mt-auto border-t border-[var(--border-color)] pt-3">
				<a
					href="/create"
					className="flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] py-2 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated-hover)]"
				>
					<Plus className="h-3.5 w-3.5 text-[var(--text-muted)]" />
					<span>New page</span>
				</a>
			</div>
		</nav>
	)
}
