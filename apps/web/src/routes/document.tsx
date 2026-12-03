/**
 * The document / folder / export route (`/:section/*`).
 *
 * Ported from app/[section]/[...slug]/page.tsx, which was the worst offender:
 * a Next server component importing getDocument, listDocuments,
 * getExportDocuments, classifyPath and extractFoldersForSection from
 * @mcpedia/core, plus WEBHOOK_SECRET from @mcpedia/config. All of that is now
 * HTTP. The decisions the page used to make in-process are made here from two
 * queries:
 *
 *   documents.folderInfo  -> "doc" | "folder" | "none", the classification
 *   documents.get         -> the document, or null
 *
 * WHAT IS DELIBERATELY NOT HERE: the editing form. `DocForm` is a write surface
 * and lives on the /create route group, where its route's beforeLoad is what
 * gates it. Porting an in-place editor onto THIS read-only route would need the
 * gate duplicated here for no gain, so the toolbar's Edit button is a plain link
 * to /login (this route renders with `canEdit` false).
 *
 * ## THE EXPORT PATHS ARE REAL NOW
 *
 * `/:section/export` and `/:section/<folder>/export` render the printable export
 * view via InlineExport. They previously rendered a placeholder that pointed at
 * the Next app's route, which had already been deleted — so every "Export PDF"
 * button in the app landed on an explanation of missing work that was in fact
 * already available in the browser bundle. See routes/inline-export.tsx.
 */
import { Link, notFound, useParams } from "@tanstack/react-router"
import {
	CheckCircle2,
	Clock,
	FileDown,
	FileText,
	Folder,
	Tag,
	Target,
	Trophy,
	XCircle,
	Zap,
} from "lucide-react"
import DocActions from "#/components/DocActions"
import { DocLink } from "#/components/DocLink"
import { EmptyState } from "#/components/EmptyState"
import Markdown from "#/components/Markdown"
import RelatedGrid from "#/components/RelatedGrid"
import RevisionList from "#/components/RevisionList"
import TOC from "#/components/TOC"
import { Chip, Eyebrow } from "#/components/ui"
import {
	type DocumentResult,
	useDocumentQuery,
	useDocumentsQuery,
	useFolderInfoQuery,
	useMeQuery,
	useSectionsQuery,
} from "#/lib/queries"
import type { DocSummary } from "#/lib/shape"
import {
	customFieldEntries,
	customFieldLabel,
	exportTargetSlug,
	folderContents,
	isExportPath,
	joinSlug,
	readingTime,
	sectionMeta,
	sectionsOrDefaults,
	slugToTitle,
} from "#/lib/shape"
import { SITE_NAME } from "#/lib/site"
import { InlineExport, inlineExportTarget } from "#/routes/inline-export"
import { isAdmin } from "#/screens/gate"

/**
 * The custom frontmatter badges.
 *
 * CTF documents carry points, difficulty, category and event, and the original
 * page surfaced them as coloured chips. The classification order is preserved
 * exactly — value shape first (number, boolean, array), then value pattern —
 * because it decides which chip a `difficulty: "hard"` gets and the two orders
 * disagree on that document.
 *
 * The colours now come from the theme's five signal tokens rather than from
 * Tailwind's palette. `emerald-500` on a warm paper background was a third
 * colour family the rest of the page never used; `--ok` is the same green the
 * queue badge and the copy confirmation already speak in.
 */
function CustomFieldBadges({ doc }: { doc: Record<string, unknown> }) {
	const entries = customFieldEntries(doc)
	if (entries.length === 0) return null

	return (
		<div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-color)] pt-3.5">
			{entries.map(([key, value]) => {
				const label = customFieldLabel(key)
				let tone: "neutral" | "ok" | "warn" | "danger" = "neutral"
				let displayValue: string
				let IconComponent = Tag

				if (typeof value === "number") {
					IconComponent = Target
					displayValue = `${value} pts`
				} else if (typeof value === "boolean") {
					tone = value ? "ok" : "danger"
					IconComponent = value ? CheckCircle2 : XCircle
					displayValue = value ? "Solved" : "Pending"
				} else if (Array.isArray(value)) {
					IconComponent = Folder
					displayValue = value.join(", ")
				} else {
					const v = String(value).toLowerCase()
					if (/^(easy|simple|beginner)/i.test(v)) {
						tone = "ok"
						displayValue = "Easy"
					} else if (/^(medium|intermediate)/i.test(v)) {
						tone = "warn"
						displayValue = "Medium"
					} else if (/^(hard|expert|advanced)/i.test(v)) {
						tone = "danger"
						displayValue = "Hard"
					} else if (
						/^(pwn|web|crypto|misc|forensic|reverse|binary)/i.test(v)
					) {
						IconComponent = Zap
						displayValue = v.toUpperCase()
					} else if (/ctf|def.?con|event/i.test(v)) {
						IconComponent = Trophy
						displayValue = String(value)
					} else {
						displayValue = String(value)
					}
				}

				return (
					<Chip key={key} tone={tone}>
						<IconComponent className="h-3 w-3 opacity-70" />
						<span className="font-sans text-[var(--text-muted)]">{label}:</span>
						<span>{displayValue}</span>
					</Chip>
				)
			})}
		</div>
	)
}

/** A folder that exists as a path and holds documents or subfolders. */
function FolderIndex({
	section,
	folderSlug,
	docs,
}: {
	section: string
	folderSlug: string
	docs: DocSummary[]
}) {
	const info = sectionMeta(section)
	const { folders, documents } = folderContents(docs, folderSlug)
	const folderName = slugToTitle(folderSlug.split("/").pop() ?? folderSlug)
	const itemCount = folders.length + documents.length

	return (
		<div className="space-y-10">
			<nav
				aria-label="Breadcrumb"
				className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-dim)]"
			>
				<Link
					to="/"
					className="transition-colors hover:text-[var(--text-primary)]"
				>
					{SITE_NAME}
				</Link>
				<span aria-hidden>/</span>
				<DocLink
					to={section}
					className="transition-colors hover:text-[var(--text-primary)]"
				>
					{info.label}
				</DocLink>
				{folderSlug
					.split("/")
					// The FIRST segment is the section itself, which the crumb
					// above already links — rendering it again produced
					// "Writeups / Writeups / Gemastik 2026" with links to
					// /writeups/writeups/…, a doubled path that 404s.
					//
					// folderSlug arrives as the FULL slug ("writeups/gemastik-2026"),
					// not a section-relative path, so the remaining segments are
					// re-joined with `section` to rebuild cumulative paths.
					.slice(1)
					.map((part, i, all) => {
						const path = `${section}/${all.slice(0, i + 1).join("/")}`
						const isLast = i === all.length - 1
						return (
							<span key={path} className="flex items-center gap-1.5">
								<span aria-hidden>/</span>
								<DocLink
									to={path}
									aria-current={isLast ? "page" : undefined}
									className={
										isLast
											? "font-semibold text-[var(--text-primary)]"
											: "transition-colors hover:text-[var(--text-primary)]"
									}
								>
									{slugToTitle(part)}
								</DocLink>
							</span>
						)
					})}
			</nav>

			<header className="border-b border-[var(--border-color)] pb-6">
				<div className="mb-2 flex items-center gap-2.5">
					<span
						aria-hidden
						className="flex h-9 w-9 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
					>
						<Folder className="h-4 w-4" />
					</span>
					<Eyebrow as="div" className="text-[var(--text-dim)]">
						Directory · {folderSlug}
					</Eyebrow>
				</div>

				<h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
					{folderName}
				</h1>

				<div className="mt-4 flex flex-wrap items-center gap-2">
					<Chip tone={itemCount > 0 ? "neutral" : "warn"}>
						{itemCount} {itemCount === 1 ? "item" : "items"}
					</Chip>
					<DocLink
						to={`/${folderSlug}/export`}
						title={`Export every page under ${folderName}`}
						className="inline-flex h-7 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-2.5 font-mono text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]"
					>
						<FileDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
						<span>Export PDF</span>
					</DocLink>
				</div>
			</header>

			{folders.length > 0 && (
				<section>
					<Eyebrow icon={<Folder className="h-3 w-3" />} className="mb-3">
						Subfolders · {folders.length}
					</Eyebrow>
					<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
						{folders.map((folder) => (
							<DocLink
								key={folder.name}
								to={`/${folderSlug}/${folder.name}`}
								className="group flex items-center gap-2.5 rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-3.5 transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
							>
								<Folder className="h-4 w-4 shrink-0 text-[var(--text-dim)]" />
								<div className="min-w-0 flex-1">
									<div className="truncate text-xs font-semibold text-[var(--text-primary)] group-hover:underline">
										{slugToTitle(folder.name)}
									</div>
									<div className="mt-0.5 font-mono text-[11px] text-[var(--text-dim)]">
										{folder.docCount} page{folder.docCount !== 1 ? "s" : ""}
									</div>
								</div>
							</DocLink>
						))}
					</div>
				</section>
			)}

			{documents.length > 0 && (
				<section>
					<Eyebrow icon={<FileText className="h-3 w-3" />} className="mb-3">
						Pages · {documents.length}
					</Eyebrow>
					<ul className="border-t border-[var(--border-color)]">
						{documents.map((doc) => (
							<li key={doc.slug}>
								<DocLink
									to={doc.slug}
									className="group flex items-center justify-between gap-4 border-b border-[var(--border-color)] py-3 transition-colors hover:bg-[var(--bg-surface)]"
								>
									<div className="flex min-w-0 items-center gap-2.5">
										<FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-dim)]" />
										<div className="min-w-0">
											<div className="truncate text-[13px] font-semibold text-[var(--text-primary)] group-hover:underline">
												{doc.title}
											</div>
											{doc.tags.length > 0 && (
												<div className="mt-1 flex flex-wrap gap-1.5">
													{doc.tags.slice(0, 4).map((t) => (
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
											{new Date(doc.updatedAt).toLocaleDateString(undefined, {
												month: "short",
												day: "numeric",
											})}
										</span>
									</time>
								</DocLink>
							</li>
						))}
					</ul>
				</section>
			)}

			{itemCount === 0 && (
				<EmptyState
					title="Nothing in this directory"
					description="This path exists but nothing is published under it."
					icon={Folder}
				/>
			)}
		</div>
	)
}

function DocumentView({
	fullSlug,
	doc,
}: {
	fullSlug: string
	doc: NonNullable<DocumentResult>
}) {
	const { data: liveSections } = useSectionsQuery()
	const info = sectionMeta(doc.section, sectionsOrDefaults(liveSections))

	/**
	 * Real admin state, replacing the hardcoded `canEdit={false}`.
	 *
	 * The Next page resolved `isAdmin()` in the server and threaded the boolean
	 * down. That is unavailable to a SPA loader, so it comes from `auth.me` — the
	 * same source /create's beforeLoad uses, through the same `isAdmin` predicate
	 * in #/screens/gate so the two cannot disagree about what admin means.
	 *
	 * `isAdmin(null)` is false, so an unreachable API renders read-only rather
	 * than offering edits that cannot save. That is UX: `revisions.restore` and
	 * the document writes are gated server-side, and this flag grants nothing.
	 */
	const { data: me } = useMeQuery()
	const canEdit = isAdmin(me ?? null)

	return (
		<div className="flex items-start gap-10">
			<article className="min-w-0 flex-1">
				<nav
					aria-label="Breadcrumb"
					className="mb-5 flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-dim)]"
				>
					<Link
						to="/"
						className="transition-colors hover:text-[var(--text-primary)]"
					>
						{SITE_NAME}
					</Link>
					{doc.slug.split("/").map((part, i, all) => {
						const crumb = all.slice(0, i + 1).join("/")
						const isLast = i === all.length - 1
						return (
							<span key={crumb} className="flex items-center gap-1.5">
								<span aria-hidden>/</span>
								<DocLink
									to={crumb}
									aria-current={isLast ? "page" : undefined}
									className={
										isLast
											? "font-semibold text-[var(--text-primary)]"
											: "transition-colors hover:text-[var(--text-primary)]"
									}
								>
									{i === 0 ? info.label : slugToTitle(part)}
								</DocLink>
							</span>
						)
					})}
				</nav>

				{/*
				 * The masthead is NOT a card. A bordered box around the title, on a
				 * page whose body is prose, makes the title read as one more block
				 * of content; the rule beneath it makes it read as the page's own
				 * heading. The metadata row sits inside that rule, so provenance
				 * belongs to the title rather than floating between sections.
				 */}
				<header className="mb-9 border-b border-[var(--border-color)] pb-5">
					<div className="mb-3 flex flex-wrap items-center gap-1.5">
						<Chip tone="accent">
							<span aria-hidden>{info.icon}</span>
							<span className="uppercase">{info.label}</span>
						</Chip>
						<span className="font-mono text-[11px] text-[var(--text-dim)]">
							{doc.type}
						</span>
						<span aria-hidden className="text-[var(--text-dim)]">
							·
						</span>
						<span className="flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
							<Clock className="h-3 w-3" />
							<span>{readingTime(doc.body)}</span>
						</span>
					</div>

					<div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
						<h1 className="min-w-0 flex-1 text-2xl font-bold leading-tight tracking-tight text-[var(--text-primary)] sm:text-3xl">
							{doc.title}
						</h1>

						<DocActions
							slug={doc.slug}
							title={doc.title}
							section={doc.section}
							body={doc.body}
							canEdit={canEdit}
						/>
					</div>

					<div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 font-mono text-[11px] text-[var(--text-muted)]">
						{doc.author && (
							<span className="flex items-center gap-1.5">
								<span className="flex h-4 w-4 items-center justify-center rounded-[var(--radius)] bg-[var(--brand)] font-mono text-[9px] font-bold text-[var(--brand-fg)]">
									{doc.author.charAt(0).toUpperCase()}
								</span>
								<span className="text-[var(--text-secondary)]">
									{doc.author}
								</span>
								<span aria-hidden className="text-[var(--text-dim)]">
									·
								</span>
							</span>
						)}
						<span>
							Updated{" "}
							{new Date(doc.updatedAt).toLocaleDateString(undefined, {
								month: "short",
								day: "numeric",
								year: "numeric",
							})}
						</span>
						{doc.tags.length > 0 && (
							<>
								<span aria-hidden className="text-[var(--text-dim)]">
									·
								</span>
								<span className="flex flex-wrap gap-1.5">
									{doc.tags.map((t) => (
										<span key={t} className="text-[var(--text-dim)]">
											#{t}
										</span>
									))}
								</span>
							</>
						)}
					</div>

					<CustomFieldBadges doc={{ ...doc }} />
				</header>

				{/* Below xl the outline sits above the body: there is no rail to put
				    it in, and a reader on a phone benefits from seeing the shape of
				    the page before scrolling into it. */}
				<div className="mb-8 rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 xl:hidden">
					<TOC source={doc.body} />
				</div>

				<div className="mb-16">
					<Markdown source={doc.body} />
				</div>

				<RelatedGrid slug={fullSlug} />

				{/* The revision history, restored to the document page. It rendered
				    here in the Next app and was dropped in the port, so the API's
				    revisions.* procedures had no UI at all. */}
				<RevisionList slug={fullSlug} canEdit={canEdit} />
			</article>

			<aside className="sticky top-20 hidden max-h-[calc(100vh-6rem)] w-56 shrink-0 overflow-y-auto border-l border-[var(--border-color)] pl-6 xl:block">
				<TOC source={doc.body} />
			</aside>
		</div>
	)
}

export function DocRoute() {
	const { section, _splat } = useParams({ from: "/$section/$" })

	// `/:section/export` and `/:section/<folder>/export` are the export views.
	// This used to render an EmptyState pointing at "the Next route until the
	// export helpers are ported" — a route deleted with the Next tree, for
	// helpers that are in fact allow-listed for the browser. Every "Export PDF"
	// button in the app (section hero, folder hero, document toolbar) links here,
	// so that placeholder was the whole PDF-export feature.
	if (isExportPath(section, _splat)) {
		const target = exportTargetSlug(section, _splat)
		return (
			<InlineExport
				section={section}
				target={inlineExportTarget(section, target)}
			/>
		)
	}

	return <DocOrFolder section={section} splat={_splat} />
}

/**
 * Decide between a document, a folder listing, and not-found.
 *
 * Three queries, each answering one question the Next page answered in-process:
 *   folderInfo -> is this path a doc, a folder, or nothing?
 *   get        -> the document, if it is one
 *   list       -> the section's documents, to list a folder's contents
 */
function DocOrFolder({ section, splat }: { section: string; splat?: string }) {
	const fullSlug = joinSlug(section, splat)
	const { data: info, isPending: infoPending } = useFolderInfoQuery(
		section,
		fullSlug,
	)
	const { data: doc, isPending: docPending } = useDocumentQuery(fullSlug)
	const { data: docs = [] } = useDocumentsQuery(section)

	if (infoPending) return <Pending label="Locating page…" />

	if (info?.classification === "none" || (!infoPending && !info)) {
		return (
			<EmptyState
				title="Not found"
				description={`Nothing is published at /${fullSlug}.`}
				icon={FileText}
				action={{ label: "Browse all pages", href: "/docs" }}
			/>
		)
	}

	if (info.classification === "folder") {
		return <FolderIndex section={section} folderSlug={fullSlug} docs={docs} />
	}

	if (docPending) return <Pending label="Loading page…" />
	if (!doc) {
		return (
			<EmptyState
				title="Not found"
				description={`Nothing is published at /${fullSlug}.`}
				icon={FileText}
				action={{ label: "Browse all pages", href: "/docs" }}
			/>
		)
	}

	return <DocumentView fullSlug={fullSlug} doc={doc} />
}

/** The loading state for a route whose data is in flight. */
function Pending({ label }: { label: string }) {
	return (
		<div
			role="status"
			aria-live="polite"
			className="flex items-center justify-center gap-2.5 py-20 font-mono text-[11px] text-[var(--text-muted)]"
		>
			<span
				aria-hidden
				className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--text-muted)] border-t-transparent"
			/>
			<span>{label}</span>
		</div>
	)
}

export { notFound }
