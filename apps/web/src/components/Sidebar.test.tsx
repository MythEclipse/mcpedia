/**
 * Render tests for the sidebar's per-section grouping.
 *
 * ## WHY THIS FILE EXISTS
 *
 * The sidebar renders one heading per section and a folder tree under each. It
 * built that tree from `filteredDocs` — every document in the corpus — instead
 * of from the section's own documents, so under "Docs" it listed the Docs pages
 * followed by the Notes pages followed by the Writeups pages, and the same under
 * every other heading. With one section in the fixture this is invisible, which
 * is why the existing route tests did not catch it: they seed a single section.
 *
 * The bug is a wrong ARGUMENT, not a wrong algorithm, so asserting on
 * `buildFolderTree` cannot see it — the function is correct. What has to be
 * asserted is the rendered sidebar, which is what this file does: each
 * document's title must appear under its own section heading and not under any
 * other.
 *
 * ## HOW "UNDER ITS OWN HEADING" IS TESTED WITHOUT A DOM
 *
 * The sidebar is a flat sequence of section blocks, so document order in the
 * markup is the whole structure. Each section's heading link is followed by its
 * `<ul>`. Asserting on the count of a title's occurrences, and on the substring
 * between two headings, is enough: if "Reading list" appears twice, one of those
 * two occurrences is under the wrong heading, whatever the markup.
 */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createMemoryHistory, RouterProvider } from "@tanstack/react-router"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { qk } from "#/lib/queries"
import type { DocSummary } from "#/lib/shape"
import { createAppRouter } from "#/routes"

/**
 * The fixtures are built as the literal shape `DocSummary` reads rather than
 * cast into it, so a field renamed on the real type fails here instead of being
 * silently erased by a cast.
 */
const docs: DocSummary[] = [
	{
		slug: "docs/getting-started",
		title: "Getting started",
		section: "docs",
		tags: ["setup"],
		updatedAt: new Date("2026-07-20T00:00:00Z").toISOString(),
	},
	{
		slug: "notes/reading-list",
		title: "Reading list",
		section: "notes",
		tags: ["books"],
		updatedAt: new Date("2026-06-11T00:00:00Z").toISOString(),
	},
]

function seededClient(): QueryClient {
	const client = new QueryClient({
		defaultOptions: {
			queries: { retry: false, staleTime: Infinity, gcTime: Infinity },
		},
	})
	client.setQueryData(qk.sections, [
		{ id: "docs", label: "Docs", docCount: 1 },
		{ id: "notes", label: "Notes", docCount: 1 },
	])
	client.setQueryData(qk.documents(undefined), docs)
	client.setQueryData(qk.documents("docs"), [docs[0]])
	client.setQueryData(qk.documents("notes"), [docs[1]])
	return client
}

async function renderUrl(url: string): Promise<string> {
	const router = createAppRouter()
	router.update({ history: createMemoryHistory({ initialEntries: [url] }) })
	await router.load()
	return renderToStaticMarkup(
		<QueryClientProvider client={seededClient()}>
			<RouterProvider router={router} />
		</QueryClientProvider>,
	)
}

/** How many times `needle` occurs in `haystack`. */
function occurrences(haystack: string, needle: string): number {
	return haystack.split(needle).length - 1
}

/**
 * The sidebar's own markup, from its `<nav>` to the matching `</nav>`.
 *
 * `renderToStaticMarkup` emits one flat string, so "inside the sidebar" has to
 * be recovered by depth-counting the tags. Slicing from `aria-label="Contents"`
 * to the end of the document is not enough — the reading column follows the
 * sidebar, and it lists the same documents under its own headings.
 *
 * Counting only `<nav` / `</nav>` is sound here because the sidebar contains no
 * nested `<nav>`; if it gains one, this returns a truncated slice and the
 * assertions fail loudly rather than passing on the wrong region.
 */
function sidebarMarkup(html: string): string {
	const start = html.indexOf('aria-label="Contents"')
	if (start === -1) return ""
	const open = html.lastIndexOf("<nav", start)
	if (open === -1) return ""

	let depth = 0
	for (const match of html.slice(open).matchAll(/<nav\b|<\/nav>/g)) {
		depth += match[0] === "</nav>" ? -1 : 1
		if (depth === 0) {
			return html.slice(open, open + (match.index ?? 0) + match[0].length)
		}
	}
	return html.slice(open)
}

describe("sidebar grouping", () => {
	it("lists a document only under its own section heading", async () => {
		const html = await renderUrl("/docs")

		// Scope to the sidebar. The section page's own content also lists its
		// documents, so counting occurrences in the whole page would count each
		// title twice for reasons that have nothing to do with this bug. The
		// slice must END at the sidebar's closing tag, not run to the end of the
		// document, or it swallows the main column again.
		const sidebar = sidebarMarkup(html)

		// Non-vacuous: the sidebar rendered at all. Without this, a render that
		// produced nothing would satisfy the "only once" assertions below.
		expect(sidebar).toContain("Getting started")

		// Counted as `>title<` rather than as the bare title, because each row
		// carries the title twice by design: once as the anchor's text and once
		// as its `title` attribute, which is the tooltip. Counting the bare
		// string would therefore read 2 for a correct row.
		//
		// One occurrence each means neither title leaked into the other
		// section's tree. The bug produced two rows, so four occurrences.
		expect(occurrences(sidebar, ">Getting started<")).toBe(1)
		expect(occurrences(sidebar, ">Reading list<")).toBe(1)
	})

	it("puts each document between its own heading and the next one", async () => {
		const html = await renderUrl("/docs")

		// Scope to the sidebar: the header nav ALSO links to /docs and /notes,
		// so searching the whole document for those hrefs finds the nav first
		// and the slice below would span the wrong markup.
		const sidebar = sidebarMarkup(html)
		expect(sidebar).not.toBe("")

		// Sections sort by label, so Docs precedes Notes. The slice from the
		// Docs heading link to the Notes one is the Docs block, and it must
		// contain the Docs page and not the Notes one.
		const docsAt = sidebar.indexOf('href="/docs"')
		const notesAt = sidebar.indexOf('href="/notes"')
		expect(docsAt).toBeGreaterThan(-1)
		expect(notesAt).toBeGreaterThan(docsAt)

		const docsBlock = sidebar.slice(docsAt, notesAt)
		expect(docsBlock).toContain("Getting started")
		expect(docsBlock).not.toContain("Reading list")
	})
})
