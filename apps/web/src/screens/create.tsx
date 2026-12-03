import { Plus } from "lucide-react"
import { useEffect, useState } from "react"
import { Eyebrow } from "#/components/ui"
import { fetchFolderInfo } from "../lib/api"
import { useDocumentQuery } from "../lib/queries"
import { DEFAULT_SECTION } from "../lib/sections"
import DocForm from "./doc-form"

/**
 * /create — the SPA port of app/create/page.tsx, now also the EDIT page.
 *
 * ## WHAT CHANGED FROM THE SERVER COMPONENT
 *
 * The Next page ran `listDocuments()`, `listSections()` and
 * `extractFoldersForSection()` in the server, importing @mcpedia/core straight
 * into Postgres, and passed WEBHOOK_SECRET down as a prop. All three are gone:
 *
 *  - The database reads move to the route loader in routes.tsx, which calls
 *    documents.sections for the known ids. It deliberately does NOT call
 *    documents.list: the folder tree comes from documents.folderInfo, which the
 *    API computes server-side from that same list, so the browser never has to
 *    hold every slug just to derive folder names.
 *  - The secret prop is not reproduced (see doc-form.tsx).
 *
 * ## THE GATE IS IN BOTH PLACES
 *
 * The route's beforeLoad redirects to /login unless auth.me reports an admin
 * (see gate.ts). That is UX: it avoids rendering an editor that cannot save.
 * It is NOT the security boundary — a client-side redirect is a suggestion
 * anyone can skip. documents.create/update/remove stay gated in the procedure
 * and the form surfaces whatever the API says. The weaker check is never
 * treated as sufficient on its own.
 *
 * ## WHY FOLDERS ARE FETCHED HERE, NOT IN THE LOADER
 *
 * The folder tree is per-SECTION and the section is a form field the user
 * changes. Preloading one arbitrary section would make the dropdown correct
 * only for that one; fetching on section change keeps it correct for whichever
 * section is selected. The default section is fetched on mount so the common
 * case shows folders immediately.
 *
 * ## EDIT MODE IS THIS SAME ROUTE, KEYED BY ?slug=
 *
 * The document toolbar's Edit button used to link to `/<slug>?edit=1`, which the
 * document route explicitly did NOT handle — so it bounced to the login redirect
 * and editing was unreachable. Rather than teach the read-only document route to
 * be a write surface (and duplicate the admin gate there), Edit links here with
 * `?slug=`; this page already owns the gate, the section list and the folder
 * tree, so editing is a mode of it rather than a second editor.
 */

/** The section whose folder tree is fetched first. */
export { DEFAULT_SECTION, sectionIdsFrom } from "../lib/sections"

export interface CreatePageProps {
	/** Loader data: the sections that already exist. */
	sectionIds: string[]
	/**
	 * The slug being edited, from `?slug=`. Absent means create.
	 *
	 * Read from the search params rather than a path segment because a slug
	 * contains slashes and is not a single route segment; `?slug=writeups/x/y`
	 * is unambiguous where `/[section]/[...slug]/edit` would collide with the
	 * document route tree.
	 */
	editSlug?: string
}

export default function CreatePage({ sectionIds, editSlug }: CreatePageProps) {
	const isEdit = Boolean(editSlug)

	// The document being edited. Disabled when creating, so this costs nothing on
	// the create path.
	const { data: existing, isPending } = useDocumentQuery(editSlug ?? "")

	// The section drives the folder lookup below. It starts at the default and is
	// corrected to the loaded document's section once the edit payload arrives —
	// in an effect, because `useFoldersFor` must not be called with a value that
	// changes dependency identity on every render.
	const [activeSection, setActiveSection] = useState(
		existing?.section ?? DEFAULT_SECTION,
	)
	useEffect(() => {
		if (existing?.section) setActiveSection(existing.section)
	}, [existing?.section])

	const folders = useFoldersFor(activeSection)

	// Creating is immediately renderable; editing must wait for the body, or the
	// form would mount empty and then swap its contents under the user's cursor.
	if (isEdit && isPending) {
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
				<span>Loading page…</span>
			</div>
		)
	}

	return (
		<div className="space-y-8">
			<header className="border-b border-[var(--border-color)] pb-5">
				<div className="mb-2 flex items-center gap-2.5">
					<span
						aria-hidden
						className="flex h-9 w-9 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
					>
						<Plus className="h-4 w-4" />
					</span>
					<Eyebrow as="div" className="text-[var(--text-dim)]">
						{isEdit ? "Editing" : "Composing"}
					</Eyebrow>
				</div>

				<h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
					{isEdit ? "Edit page" : "New page"}
				</h1>

				<p className="mt-1.5 font-mono text-[11px] leading-relaxed text-[var(--text-muted)]">
					{isEdit ? (
						<>
							<span className="text-[var(--text-dim)]">{editSlug}</span>
							<span className="mx-1.5">·</span>
							saving appends a revision
						</>
					) : (
						"saving keeps every previous version in the page's history"
					)}
				</p>
			</header>

			<DocForm
				mode={isEdit ? "edit" : "create"}
				{...(editSlug ? { slug: editSlug } : {})}
				existingSections={sectionIds}
				existingFolders={{ [activeSection]: folders }}
				onSectionChange={setActiveSection}
				{...(isEdit && existing
					? {
							initial: {
								title: existing.title,
								body: existing.body,
								section: existing.section,
								type: existing.type,
								status: existing.status,
								tags: existing.tags,
								author: existing.author,
								extraFields: existing.extraFields,
							},
						}
					: {})}
			/>
		</div>
	)
}

/**
 * Folder names for one section, fetched on demand.
 *
 * A failed fetch leaves the list empty rather than raising: the parent-folder
 * select defaults to "(root of section)" and the form works without it, so a
 * folderInfo hiccup must not block creating a document at the section root.
 */
function useFoldersFor(section: string): string[] {
	const [folders, setFolders] = useState<string[]>([])

	useEffect(() => {
		const controller = new AbortController()
		let cancelled = false
		void (async () => {
			try {
				const info = await fetchFolderInfo(section, section, controller.signal)
				if (!cancelled) setFolders(info.folders)
			} catch {
				if (!cancelled) setFolders([])
			}
		})()
		return () => {
			cancelled = true
			controller.abort()
		}
	}, [section])

	return folders
}
