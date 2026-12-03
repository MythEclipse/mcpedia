/**
 * The search console (`/search?q=...&mode=...`).
 *
 * Ported from app/search/page.tsx. Two Next-specific things are gone:
 *
 *  - `useSearchParams` + `router.replace` URL syncing is now TanStack Router's
 *    own search-param handling. `validateSearch` parses and defaults `q` and
 *    `mode`, so a hand-rolled "does the URL match?" effect would only fight the
 *    router; `router.navigate({ search })` writes the URL when the query or
 *    mode changes, which is what the old effect was doing.
 *
 *  - `Suspense` existed because `useSearchParams` opts a Next page into
 *    client-side rendering. TanStack loaders and hooks read the location
 *    synchronously, so there is nothing to suspend on.
 *
 * ## WHY THE MODE SWITCH IS A `SegmentedControl`
 *
 * Three mutually exclusive options, one tab stop, arrow keys between them, and
 * the selection announced as a radio group — that is the widget's whole contract
 * and it is exactly what a match-mode switch is. The previous version rendered
 * three `<button>`s in a row, which gives three tab stops and no grouping, so a
 * keyboard user had to tab through each option to learn what the current one was.
 */
import { useNavigate, useSearch } from "@tanstack/react-router"
import {
	SegmentedControl,
	SegmentedControlIndicator,
	SegmentedControlItem,
} from "@ui-sdk/react/segmented-control"
import { SearchX } from "lucide-react"
import { useEffect, useState } from "react"
import { DocLink } from "#/components/DocLink"
import { EmptyState, ErrorState } from "#/components/EmptyState"
import SearchBar from "#/components/SearchBar"
import { Chip, Eyebrow } from "#/components/ui"
import { useDebounced, useSearchQuery, useSectionsQuery } from "#/lib/queries"
import type { SearchMode } from "#/lib/shape"
import { parseSearchMode, SEARCH_MODES, sectionsOrDefaults } from "#/lib/shape"

/**
 * Starter queries, drawn from the corpus rather than from the stack.
 *
 * Two of the previous entries ("bullmq worker", "caddy reverse proxy") named
 * infrastructure components and were kept only because the search backend did
 * not care what it searched. They are replaced with terms the documents
 * actually carry, so a first-time reader clicking one gets a result.
 */
const SUGGESTIONS = [
	"stack alignment",
	"ret2win",
	"buffer overflow",
	"RSA",
	"memory dump",
	"reverse engineering",
	"buffer",
]

/** The search params this route reads, with their defaults. */
export function validateSearch(params: Record<string, unknown>): {
	q: string
	mode: SearchMode
} {
	const q = typeof params.q === "string" ? params.q : ""
	const mode = parseSearchMode(
		typeof params.mode === "string" ? params.mode : null,
	)
	return { q, mode }
}

export function SearchPage() {
	const { q: initialQ, mode: initialMode } = useSearch({ from: "/search" })
	const navigate = useNavigate({ from: "/search" })

	// Seeded from the URL, then owned by local state so typing is instant.
	// The URL catches up below; it does not drive every keystroke.
	const [query, setQuery] = useState(initialQ)
	const [mode, setMode] = useState<SearchMode>(initialMode)
	const [selectedSection, setSelectedSection] = useState<string>("all")

	// A back/forward navigation changes the URL out from under local state.
	useEffect(() => setQuery(initialQ), [initialQ])
	useEffect(() => setMode(initialMode), [initialMode])

	const { data: liveSections } = useSectionsQuery()
	const sections = sectionsOrDefaults(liveSections)

	// Debounced so a fast typist produces one request, not one per character.
	const debouncedQuery = useDebounced(query, 180)
	const {
		data: hits = [],
		isPending,
		isError,
		error,
		refetch,
	} = useSearchQuery(debouncedQuery, mode, 30)

	const loading = isPending && debouncedQuery.trim().length > 0

	const filteredHits =
		selectedSection === "all"
			? hits
			: hits.filter((r) => r.section === selectedSection)

	// Keep the URL shareable without blocking a keystroke on history writes.
	//
	// The search object is passed as a VALUE, not a reducer, because validateSearch
	// types `q` as `string` (never undefined) — a reducer that dropped the key on
	// an empty query would not typecheck, and dropping it is also not what we
	// want: `?mode=hybrid` alone is a valid shareable URL for a blank search.
	useEffect(() => {
		const q = query.trim()
		if (q === initialQ) return
		void navigate({
			search: { q, mode },
			replace: true,
		})
		// `initialQ` is intentionally excluded: this writes the URL FROM the
		// query, so reacting to it would loop. `navigate` is stable.
	}, [query, mode]) // eslint-disable-line react-hooks/exhaustive-deps

	function handleModeChange(newMode: SearchMode) {
		setMode(newMode)
		const q = query.trim()
		void navigate({
			search: { q, mode: newMode },
			replace: true,
		})
	}

	return (
		<div className="max-w-4xl space-y-8">
			<header>
				<h1 className="mb-2 text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
					Search
				</h1>
				<p className="max-w-2xl text-xs leading-relaxed text-[var(--text-muted)] sm:text-sm">
					Search every page in the wiki. Keyword matching finds the exact words;
					semantic search finds the same idea in different ones.
				</p>
			</header>

			{/* --------------------------------------------------- the console */}
			<div className="space-y-4">
				<SearchBar
					value={query}
					onChange={setQuery}
					placeholder="Search by keywords, challenge names, tools, concepts…"
					autoFocus
					onClear={() => setQuery("")}
				/>

				<div className="flex flex-col justify-between gap-3 border-t border-[var(--border-color)] pt-3 sm:flex-row sm:items-center">
					<div className="flex items-center gap-2">
						<Eyebrow as="div" className="text-[var(--text-dim)]">
							Match
						</Eyebrow>
						<SegmentedControl
							value={mode}
							onValueChange={(value) => {
								if (value) handleModeChange(value as SearchMode)
							}}
							className="flex gap-px rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] p-px"
						>
							<SegmentedControlIndicator className="rounded-[var(--radius)] bg-[var(--bg-surface)] shadow-[0_0_0_1px_var(--border-strong)]" />
							{SEARCH_MODES.map((m) => (
								<SegmentedControlItem
									key={m.id}
									value={m.id}
									title={m.desc}
									className="cursor-pointer rounded-[var(--radius)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] data-[checked]:font-semibold data-[checked]:text-[var(--text-primary)]"
								>
									{m.label}
								</SegmentedControlItem>
							))}
						</SegmentedControl>
					</div>

					<div className="flex flex-wrap items-center gap-1">
						<button
							type="button"
							aria-pressed={selectedSection === "all"}
							onClick={() => setSelectedSection("all")}
							className={[
								"cursor-pointer rounded-[var(--radius)] px-2 py-1 font-mono text-[11px] transition-colors",
								selectedSection === "all"
									? "bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)] shadow-[inset_0_-2px_0_var(--accent)]"
									: "text-[var(--text-dim)] hover:text-[var(--text-primary)]",
							].join(" ")}
						>
							All
						</button>
						{sections.map((s) => (
							<button
								key={s.id}
								type="button"
								aria-pressed={selectedSection === s.id}
								onClick={() => setSelectedSection(s.id)}
								className={[
									"cursor-pointer rounded-[var(--radius)] px-2 py-1 font-mono text-[11px] transition-colors",
									selectedSection === s.id
										? "bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)] shadow-[inset_0_-2px_0_var(--accent)]"
										: "text-[var(--text-dim)] hover:text-[var(--text-primary)]",
								].join(" ")}
							>
								{s.label}
							</button>
						))}
					</div>
				</div>
			</div>

			{isError && (
				<ErrorState
					message={(error as Error)?.message}
					onRetry={() => void refetch()}
				/>
			)}

			{loading && (
				<div
					role="status"
					aria-live="polite"
					className="flex items-center justify-center gap-2.5 py-12 font-mono text-[11px] text-[var(--text-muted)]"
				>
					<span
						aria-hidden
						className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--text-muted)] border-t-transparent"
					/>
					<span>Searching…</span>
				</div>
			)}

			{!loading && query.trim() && filteredHits.length === 0 && !isError && (
				<EmptyState
					title="No matching pages"
					description="Try a different match mode above, or different words."
					icon={SearchX}
				/>
			)}

			{!loading && !query.trim() && (
				<div className="rounded-[var(--radius-lg)] border border-dashed border-[var(--border-color)] bg-[var(--bg-surface)] px-6 py-8 text-center">
					<p className="mb-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-dim)]">
						Try searching for
					</p>
					<div className="flex flex-wrap justify-center gap-1.5">
						{SUGGESTIONS.map((term) => (
							<button
								key={term}
								type="button"
								onClick={() => setQuery(term)}
								className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-color)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
							>
								{term}
							</button>
						))}
					</div>
				</div>
			)}

			{!loading && filteredHits.length > 0 && (
				<div className="space-y-3">
					<div
						className="flex items-center justify-between font-mono text-[11px] text-[var(--text-dim)]"
						aria-live="polite"
					>
						<span>
							{filteredHits.length} result
							{filteredHits.length !== 1 ? "s" : ""}
						</span>
						<span>
							ranked by {SEARCH_MODES.find((m) => m.id === mode)?.label ?? mode}
						</span>
					</div>

					<ul className="border-t border-[var(--border-color)]">
						{filteredHits.map((r) => (
							<li key={r.slug}>
								<DocLink
									to={r.slug}
									className="group block border-b border-[var(--border-color)] py-3.5 transition-colors hover:bg-[var(--bg-surface)]"
								>
									<div className="mb-1.5 flex items-center justify-between gap-3">
										<div className="flex min-w-0 items-center gap-2">
											<Chip tone="neutral">
												<span className="uppercase">{r.section}</span>
											</Chip>
											<span className="truncate font-mono text-[11px] text-[var(--text-dim)]">
												/{r.slug}
											</span>
										</div>
										<span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--text-dim)]">
											{r.score.toFixed(3)}
										</span>
									</div>

									<h2 className="mb-1 text-sm font-semibold text-[var(--text-primary)] group-hover:underline">
										{r.title}
									</h2>

									{r.snippet && (
										<p
											className="line-clamp-2 text-xs leading-relaxed text-[var(--text-muted)] [&>mark]:bg-transparent [&>mark]:font-semibold [&>mark]:text-[var(--accent)]"
											// Snippet arrives pre-sanitised by Postgres ts_headline
											// (keyword/hybrid) or as a plain chunk substring
											// (semantic); <mark> is the point of rendering it.
											// biome-ignore lint/security/noDangerouslySetInnerHtml: value escaped by sanitizeSnippet in normalizeSearchHits; only <mark> survives
											dangerouslySetInnerHTML={{ __html: r.snippet }}
										/>
									)}
								</DocLink>
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	)
}
