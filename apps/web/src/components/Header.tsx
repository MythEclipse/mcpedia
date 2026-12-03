import { Link, useRouterState } from "@tanstack/react-router"
/**
 * The site header.
 *
 * ## THE LAYOUT
 *
 * A 56px bar, sticky, on the glass surface: the mark and wordmark at the left,
 * the section switcher in the middle, the actions at the right. The bar is the
 * one place that floats above the page, which is why it — and only it — carries
 * the elevated backdrop.
 *
 * ## WHY THE MOBILE MENU IS A `Drawer`
 *
 * The previous version toggled a `<div>` inside the header, which meant: no
 * focus trap, no `Escape` handler, no focus return, and no inert page behind it.
 * Every one of those is a rule, not a nicety, and `Drawer` implements all of
 * them. It also brings the drag-to-dismiss gesture, which is what a phone user
 * reaches for.
 *
 * ## WHY THE SECTION LINKS ARE `DocLink`
 *
 * `DocLink` splits a slug into the `$section` / `$section/$` pair the router
 * actually registers (see components/DocLink.tsx). Writing `to={s.id}` here
 * would typecheck only for a one-segment id and silently break the moment a
 * section id contained a slash.
 */
import {
	Drawer,
	DrawerBackdrop,
	DrawerClose,
	DrawerContent,
	DrawerDescription,
	DrawerTitle,
	DrawerTrigger,
} from "@ui-sdk/react/drawer"
import { BookOpen, Lock, Menu, Plus, Search, X } from "lucide-react"
import { useState } from "react"
import CommandMenu from "#/components/CommandMenu"
import { DocLink, SearchLink } from "#/components/DocLink"
import ThemeToggle from "#/components/ThemeToggle"
import { LinkButton } from "#/components/ui"
import { useSectionsQuery } from "#/lib/queries"
import { sectionsOrDefaults } from "#/lib/shape"
import { SITE_NAME } from "#/lib/site"

export default function Header() {
	const pathname = useRouterState({ select: (s) => s.location.pathname })
	const [mobileOpen, setMobileOpen] = useState(false)
	const { data: liveSections } = useSectionsQuery()
	const sections = sectionsOrDefaults(liveSections)

	/** Whether the current URL is inside this section. */
	const inSection = (id: string) =>
		pathname === `/${id}` || pathname.startsWith(`/${id}/`)

	return (
		<header className="site-header no-print glass-nav sticky top-0 z-40 border-b border-[var(--border-color)]">
			<div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
				{/* Mark + wordmark */}
				<Link to="/" className="group flex shrink-0 items-center gap-2.5">
					<span className="flex h-7 w-7 items-center justify-center rounded-[var(--radius)] bg-[var(--brand)] text-[var(--brand-fg)]">
						<BookOpen className="h-4 w-4" />
					</span>
					<span className="text-sm font-semibold leading-none tracking-tight text-[var(--text-primary)]">
						{SITE_NAME}
					</span>
				</Link>

				{/*
				 * Section switcher. A single tab-stop row of links, with the current
				 * section marked by a copper underline — a border on the bottom edge
				 * rather than a filled pill, so the row does not jump in height when
				 * the active one changes.
				 */}
				<nav
					aria-label="Sections"
					className="hidden md:flex items-center gap-0.5"
				>
					{sections.map((s) => {
						const active = inSection(s.id)
						return (
							<DocLink
								key={s.id}
								to={s.id}
								aria-current={active ? "page" : undefined}
								className={[
									"flex items-center gap-1.5 border-b-2 px-2.5 py-1.5 text-xs transition-colors",
									active
										? "border-[var(--accent)] font-semibold text-[var(--text-primary)]"
										: "border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]",
								].join(" ")}
							>
								<span aria-hidden>{s.icon}</span>
								<span>{s.label}</span>
							</DocLink>
						)
					})}
				</nav>

				<div className="flex items-center gap-1.5">
					<CommandMenu />

					<SearchLink
						className="rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] md:hidden"
						title="Search the wiki"
					>
						<Search className="h-4 w-4" />
					</SearchLink>

					<LinkButton
						href="/create"
						variant="solid"
						size="sm"
						className="hidden sm:inline-flex"
					>
						<Plus className="h-3.5 w-3.5" />
						<span>New page</span>
					</LinkButton>

					<a
						href="/login"
						aria-current={pathname === "/login" ? "page" : undefined}
						className={[
							"flex items-center gap-1.5 rounded-[var(--radius)] px-2 py-1.5 text-xs transition-colors",
							pathname === "/login"
								? "bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]"
								: "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
						].join(" ")}
						title="Sign in"
					>
						<Lock className="h-3.5 w-3.5" />
						<span className="hidden sm:inline">Sign in</span>
					</a>

					<div className="flex items-center border-l border-[var(--border-color)] pl-1.5">
						<ThemeToggle />
					</div>

					{/* Mobile menu. `md:hidden` on the trigger keeps one tab stop per
					    viewport rather than hiding the drawer behind CSS only. */}
					<Drawer open={mobileOpen} onOpenChange={setMobileOpen} side="end">
						<DrawerTrigger
							aria-label="Open navigation"
							className="rounded-[var(--radius)] p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] md:hidden"
						>
							<Menu className="h-5 w-5" />
						</DrawerTrigger>
						<DrawerBackdrop className="fixed inset-0 z-50 bg-[var(--scrim)]" />
						<DrawerContent className="fixed inset-y-0 right-0 z-50 flex w-80 max-w-[85vw] flex-col border-l border-[var(--border-color)] bg-[var(--bg-surface)]">
							<div className="flex items-center justify-between border-b border-[var(--border-color)] px-4 py-3">
								<div>
									<DrawerTitle className="text-sm font-semibold text-[var(--text-primary)]">
										Navigation
									</DrawerTitle>
									<DrawerDescription className="font-mono text-[11px] text-[var(--text-muted)]">
										{sections.length} sections
									</DrawerDescription>
								</div>
								<DrawerClose
									aria-label="Close navigation"
									className="rounded-[var(--radius)] p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
								>
									<X className="h-4 w-4" />
								</DrawerClose>
							</div>

							<nav
								aria-label="Sections"
								className="flex-1 space-y-0.5 overflow-y-auto p-3"
							>
								{sections.map((s) => {
									const active = inSection(s.id)
									return (
										<DocLink
											key={s.id}
											to={s.id}
											onClick={() => setMobileOpen(false)}
											aria-current={active ? "page" : undefined}
											className={[
												"flex items-center gap-2 rounded-[var(--radius)] px-2.5 py-2 text-xs transition-colors",
												active
													? "bg-[var(--bg-elevated)] font-semibold text-[var(--text-primary)]"
													: "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]",
											].join(" ")}
										>
											<span aria-hidden>{s.icon}</span>
											<span className="truncate">{s.label}</span>
										</DocLink>
									)
								})}
							</nav>

							<div className="grid grid-cols-2 gap-2 border-t border-[var(--border-color)] p-3">
								<SearchLink
									onClick={() => setMobileOpen(false)}
									className="flex items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] py-2 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
								>
									<Search className="h-3.5 w-3.5" />
									<span>Search</span>
								</SearchLink>
								<LinkButton href="/create" variant="solid" size="md">
									<Plus className="h-3.5 w-3.5" />
									<span>New page</span>
								</LinkButton>
							</div>
						</DrawerContent>
					</Drawer>
				</div>
			</div>
		</header>
	)
}
