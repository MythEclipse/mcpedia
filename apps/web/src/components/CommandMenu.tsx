import { useNavigate } from "@tanstack/react-router"
/**
 * The command palette (⌘K / `/`).
 *
 * ## WHY `Command` FROM @ui-sdk AND NOT A HAND-ROLLED LISTBOX
 *
 * A palette is a combobox over a listbox: the input owns the highlight, arrow
 * keys move it, Enter runs it, Escape closes, and screen readers hear the
 * highlighted row announced. Every one of those is a documented ARIA pattern
 * with rules that are easy to get subtly wrong — and this file previously
 * re-implemented all of them by hand, including its own `selectedIndex`
 * arithmetic and a `keydown` listener on the input. `Command` maintains that
 * state, so the only thing left here is deciding WHICH rows exist.
 *
 * ## WHY `filter={false}`
 *
 * The two halves of this palette are filtered in different places. The quick
 * actions are a handful of local rows shown while the query is empty; the search
 * results come back from the API already ranked and already filtered. Letting
 * `Command` fuzzy-match on top of that would (a) hide server hits whose snippet
 * matched but whose title did not, and (b) re-rank results the search backend
 * ordered deliberately. So the filtering is ours and `Command` only owns the
 * highlight, the keyboard and the accessibility.
 *
 * ## WHY THE QUERY IS DEBOUNCED HERE AND NOT IN `Command`
 *
 * `Command`'s `query` is the highlight-driving value and changes on every
 * keystroke by design. The request behind it must not. `useDebounced` sits
 * between them: the input stays instant, the network call fires once the typist
 * pauses.
 */
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandGroupLabel,
	CommandInput,
	CommandItem,
	CommandItemIcon,
	CommandList,
	CommandSeparator,
} from "@ui-sdk/react/command"
import {
	Dialog,
	DialogBackdrop,
	DialogContent,
	DialogDescription,
	DialogShortcut,
	DialogTitle,
	DialogTrigger,
} from "@ui-sdk/react/dialog"
import { CornerDownLeft, Plus, Search } from "lucide-react"
import { useMemo, useState } from "react"
import { SearchLink } from "#/components/DocLink"
import { useDebounced, useSearchQuery, useSectionsQuery } from "#/lib/queries"
import { paletteSectionsFrom } from "#/lib/sections"

/**
 * A palette row. Two shapes, because two genuinely different things appear here:
 *
 *   - an APP route ("New page", "Search"), which is a fixed part of the
 *     application and carries a lucide icon component;
 *   - a SECTION, which is content: its label, glyph and subtitle come from the
 *     `sections` table, so a section registered through the API shows up here
 *     with no code change, and a renamed one is renamed here too.
 *
 * `icon` holds the former, `glyph` the latter. Keeping them distinct means the
 * section rows cannot silently fall back to a wrong lucide icon when the
 * database holds an emoji — which is what the section table holds by design.
 */
interface QuickAction {
	id: string
	title: string
	subtitle: string
	href: string
	icon?: React.ComponentType<{ className?: string }>
	glyph?: string
}

/**
 * The two shortcuts that are application surfaces rather than sections.
 *
 * Hardcoded on purpose: /create and /search are routes this app defines, not
 * entries in the section registry. Nothing an operator does to the registry
 * should remove or rename them.
 */
const APP_ACTIONS: QuickAction[] = [
	{
		id: "create-doc",
		title: "New page",
		subtitle: "Write a page in Markdown",
		icon: Plus,
		href: "/create",
	},
	{
		id: "hybrid-search",
		title: "Search",
		subtitle: "Search every page in the wiki",
		icon: Search,
		href: "/search",
	},
]

export default function CommandMenu() {
	const [open, setOpen] = useState(false)
	const [query, setQuery] = useState("")
	const navigate = useNavigate()

	// Debounced so the palette does not fire a request per keystroke.
	const debouncedQuery = useDebounced(query, 180)
	const { data, isPending } = useSearchQuery(debouncedQuery, "hybrid", 10)
	const results = query.trim() ? (data ?? []) : []
	const loading = isPending && debouncedQuery.trim().length > 0

	// Section shortcuts come from the live registry, not from a table in this
	// file. `sectionsOrDefaults` is deliberately NOT used: its fallback id list
	// would advertise sections the operator deleted.
	const { data: liveSections } = useSectionsQuery()
	const quickActions = useMemo<QuickAction[]>(
		() => [...APP_ACTIONS, ...paletteSectionsFrom(liveSections)],
		[liveSections],
	)

	/**
	 * Run the highlighted row.
	 *
	 * The quick actions are static routes and the results are slugs, so both are
	 * resolved by the router rather than by assigning location.href — a full page
	 * load would throw away the query cache.
	 */
	function run(value: string) {
		setOpen(false)
		const action = quickActions.find((a) => a.id === value)
		if (action) {
			void navigate({ to: action.href })
			return
		}
		// Search results are keyed `hit:<slug>`; see the item list below.
		if (value.startsWith("hit:")) {
			void navigate({ to: `/${value.slice(4)}` })
		}
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				shortcut="mod+k"
				className="hidden cursor-pointer items-center gap-2 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] py-1.5 pl-2.5 pr-2 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] md:flex"
			>
				<Search className="h-3.5 w-3.5" />
				<span>Search</span>
				<DialogShortcut className="ml-2 rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-1.5 py-px text-[10px] text-[var(--text-dim)]" />
			</DialogTrigger>

			<DialogBackdrop className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px]" />
			<DialogContent className="fixed left-1/2 top-[12vh] z-50 w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[var(--shadow-pop)]">
				<DialogTitle className="sr-only">Command palette</DialogTitle>
				<DialogDescription className="sr-only">
					Search every page in the wiki, or jump to a section.
				</DialogDescription>

				<Command
					filter={false}
					onAction={run}
					query={query}
					onQueryChange={(next) => setQuery(next)}
					status={loading ? "loading" : undefined}
					loop
					autoHighlight
					// The base stylesheet sizes the command root at a fixed 22rem
					// and gives it its own border, radius and background. Inside
					// this dialog that leaves the palette's contents 352px wide in
					// a 672px panel — the input, the row highlight and the footer
					// all stop halfway across. The dialog is the surface here, so
					// the root takes its width and draws no chrome of its own.
					className="w-full border-0 bg-transparent"
				>
					<div className="flex items-center gap-2.5 border-b border-[var(--border-color)] bg-[var(--bg-elevated)] px-3.5 py-2.5">
						<Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
						<CommandInput
							aria-label="Search pages and sections"
							placeholder="Search pages, sections, tags…"
							className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none"
						/>
						{loading && (
							<span
								aria-hidden
								className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-[var(--text-muted)] border-t-transparent"
							/>
						)}
					</div>

					{/*
					 * `empty:hidden`: the base stylesheet renders this slot
					 * unconditionally, and it is only given padding when it has
					 * content — but our own `py-10` applied either way, leaving an
					 * 80px blank band between the input and the first group. Hidden
					 * when empty, padded when it actually carries the message.
					 */}
					<CommandEmpty className="empty:hidden px-4 py-10 text-center font-mono text-xs text-[var(--text-muted)]">
						{loading ? "Searching…" : `No pages matched "${query}"`}
					</CommandEmpty>

					<CommandList className="max-h-[22rem] overflow-y-auto p-1.5">
						{query.trim() === "" ? (
							<CommandGroup>
								<CommandGroupLabel className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-dim)]">
									Jump to
								</CommandGroupLabel>
								{quickActions.map((action) => {
									// A section row with no glyph gets no icon box at
									// all. The box is a bordered square, so rendering it
									// empty reads as a failed image load — and a section
									// registered through the API is allowed to carry no
									// icon. `action.glyph || action.icon` is the same
									// precedence the box's contents use.
									const hasIcon = Boolean(action.glyph || action.icon)
									return (
										<CommandItem
											key={action.id}
											value={action.id}
											className="flex cursor-pointer items-center gap-2.5 rounded-[var(--radius)] px-2 py-1.5 text-xs text-[var(--text-secondary)] data-[highlighted]:bg-[var(--bg-elevated)] data-[highlighted]:text-[var(--text-primary)]"
										>
											{hasIcon ? (
												<CommandItemIcon className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-muted)]">
													{action.glyph ? (
														<span className="text-xs leading-none">
															{action.glyph}
														</span>
													) : action.icon ? (
														<action.icon className="h-3.5 w-3.5" />
													) : null}
												</CommandItemIcon>
											) : (
												// A bare spacer of the same size, so every title
												// starts in the same column. Without it the
												// icon-less rows shift 34px left of the rows
												// above and the list reads as two lists.
												<span aria-hidden className="h-6 w-6 shrink-0" />
											)}
											<span className="min-w-0 flex-1">
												<span className="block font-semibold text-[var(--text-primary)]">
													{action.title}
												</span>
												<span className="block truncate text-[11px] text-[var(--text-muted)]">
													{action.subtitle}
												</span>
											</span>
										</CommandItem>
									)
								})}
							</CommandGroup>
						) : (
							<CommandGroup>
								<CommandGroupLabel className="px-2 py-1 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-dim)]">
									Pages
								</CommandGroupLabel>
								{results.map((hit) => (
									<CommandItem
										key={hit.slug}
										value={`hit:${hit.slug}`}
										className="flex cursor-pointer items-start gap-2.5 rounded-[var(--radius)] px-2 py-2 text-xs data-[highlighted]:bg-[var(--bg-elevated)]"
									>
										<span className="min-w-0 flex-1">
											<span className="mb-0.5 flex items-center gap-1.5">
												<span className="rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-1 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]">
													{hit.section}
												</span>
												<span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
													{hit.title}
												</span>
											</span>
											{hit.snippet && (
												<span
													className="mt-0.5 block truncate text-[11px] text-[var(--text-muted)] [&>mark]:bg-transparent [&>mark]:font-semibold [&>mark]:text-[var(--accent)]"
													// biome-ignore lint/security/noDangerouslySetInnerHtml: value escaped by sanitizeSnippet in normalizeSearchHits; only <mark> survives
													dangerouslySetInnerHTML={{ __html: hit.snippet }}
												/>
											)}
										</span>
										<span className="shrink-0 self-center font-mono text-[10px] text-[var(--text-dim)]">
											/{hit.slug}
										</span>
									</CommandItem>
								))}
							</CommandGroup>
						)}
					</CommandList>

					<CommandSeparator className="h-px bg-[var(--border-color)]" />

					<div className="flex items-center justify-between gap-3 bg-[var(--bg-elevated)] px-3.5 py-2 font-mono text-[10px] text-[var(--text-muted)]">
						<span className="flex items-center gap-3">
							<span className="flex items-center gap-1">
								<kbd className="rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-1">
									↑↓
								</kbd>
								move
							</span>
							<span className="flex items-center gap-1">
								<kbd className="rounded border border-[var(--border-color)] bg-[var(--bg-surface)] px-1">
									<CornerDownLeft className="inline h-2.5 w-2.5" />
								</kbd>
								open
							</span>
						</span>
						<SearchLink
							q={query}
							onClick={() => setOpen(false)}
							className="flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
						>
							Full search
						</SearchLink>
					</div>
				</Command>
			</DialogContent>
		</Dialog>
	)
}
