/**
 * The app shell: header, sidebar, footer.
 *
 * ## THE COLUMN
 *
 * Header 56px, then a 288px sidebar that is its own scroll container and sticks
 * below the header, then the reading column. The column is capped at 4xl and
 * widens to 5xl on very wide screens — a line of prose is unreadable past about
 * 80 characters, and the TOC rail on a document page lives OUTSIDE that cap, so
 * widening the window adds margin rather than longer lines.
 *
 * ## WHY THE SIDEBAR SCROLLS INDEPENDENTLY
 *
 * `h-[calc(100vh-3.5rem)]` plus its own `overflow-y-auto`: with the header
 * sticky and the page body scrolling, a long sidebar would otherwise scroll away
 * and a reader three screens into a document would have no navigation. The
 * `no-print` class is what keeps all of this out of the PDF.
 *
 * ## THE FOOTER IS CONTENT-SHAPED
 *
 * It names the site, says what it is, and links to the two ways of reading it.
 * It used to render a status ribbon — database engine, search backend product
 * name, a service port — which is the deployment describing itself to a reader
 * who came for the content.
 */
import { Outlet } from "@tanstack/react-router"
import { SearchLink } from "#/components/DocLink"
import Header from "#/components/Header"
import Sidebar from "#/components/Sidebar"
import { SITE_NAME, SITE_TAGLINE } from "#/lib/site"

export function Shell() {
	return (
		<>
			{/*
			 * The announcement target. Kept in the tree (not `display: none`) so a
			 * live region that receives text is still announced; `hidden` on the
			 * wrapper is the accessible way to hide it from sight.
			 */}
			<div hidden>
				<div id="a11y-live-region" aria-live="polite" aria-atomic="true" />
			</div>

			<Header />

			<div className="mx-auto flex w-full max-w-7xl flex-1">
				<aside className="no-print sticky top-14 hidden h-[calc(100vh-3.5rem)] w-72 shrink-0 overflow-y-auto border-r border-[var(--border-color)] bg-[var(--bg-app)] lg:block">
					<Sidebar />
				</aside>

				<main className="min-w-0 flex-1">
					<div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 sm:py-10 xl:max-w-5xl print:m-0 print:max-w-none print:p-0">
						<Outlet />
					</div>
				</main>
			</div>

			<footer className="no-print border-t border-[var(--border-color)] bg-[var(--bg-surface)] py-6 text-xs text-[var(--text-muted)]">
				<div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 sm:flex-row sm:px-8">
					<p className="text-center text-[var(--text-muted)] sm:text-left">
						<span className="font-semibold text-[var(--text-primary)]">
							{SITE_NAME}
						</span>
						<span className="mx-1.5 text-[var(--border-strong)]">·</span>
						{SITE_TAGLINE}
					</p>

					<nav
						aria-label="Footer"
						className="flex shrink-0 items-center gap-3 font-mono text-[11px]"
					>
						<a
							href="/docs"
							className="transition-colors hover:text-[var(--text-primary)]"
						>
							Browse
						</a>
						<span aria-hidden className="text-[var(--border-strong)]">
							/
						</span>
						<SearchLink className="transition-colors hover:text-[var(--text-primary)]">
							Search
						</SearchLink>
						<span aria-hidden className="text-[var(--border-strong)]">
							/
						</span>
						<a
							href="/export/pdf"
							className="transition-colors hover:text-[var(--text-primary)]"
						>
							Print
						</a>
					</nav>
				</div>
			</footer>
		</>
	)
}
