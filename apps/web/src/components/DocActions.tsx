/**
 * The document toolbar: copy, share, export, edit.
 *
 * ## WHY THE COPY BUTTONS GO THROUGH THE CLIPBOARD API AND REPORT BACK
 *
 * `navigator.clipboard.writeText` resolves whether or not the write was
 * permitted in some browsers, and rejects in others (an insecure origin, a
 * denied permission). A button that shows "Copied" optimistically therefore lies
 * in exactly the case the reader cares about. Each handler awaits the write and
 * only then flips its own label — and the two labels are separate pieces of
 * state, because a reader can copy the markdown and then the link.
 *
 * ## WHY THE .docx BUTTON CARRIES ITS OWN WORKING STATE
 *
 * It builds the file in the tab: a dynamic import plus the OpenXML build is not
 * instant on a long document. `Btn`'s own `pending` support cannot help here
 * because the action is fired from `onClick` rather than returned as a Promise
 * — see the note on `downloadDocumentDocx` below. Without a visible working
 * state a slow click looks exactly like a broken one.
 *
 * ## WHY THE EDIT LINK IS A PLAIN ANCHOR
 *
 * Editing is a write surface and lives on the /create route group, whose
 * `beforeLoad` owns the gate. `/login?redirect=` is a different route group and
 * a plain query string, so a TanStack `Link` would add typing constraints for
 * no benefit.
 */
import { Check, Copy, Edit3, FileDown, FileText, Share2 } from "lucide-react"
import { useState } from "react"
import { DocLink } from "#/components/DocLink"
import { Btn, LinkButton } from "#/components/ui"
import { downloadDocumentDocx } from "#/lib/export-docx"
import { exportFilename } from "#/lib/export-filename"

interface DocActionsProps {
	slug: string
	title: string
	section: string
	body: string
	canEdit: boolean
}

export default function DocActions({
	slug,
	title,
	section,
	body,
	canEdit,
}: DocActionsProps) {
	const [copied, setCopied] = useState<"markdown" | "link" | null>(null)
	const [docxState, setDocxState] = useState<"idle" | "working" | "error">(
		"idle",
	)

	/**
	 * Write to the clipboard, then report.
	 *
	 * The catch is not decorative: on a plain-http origin `writeText` rejects
	 * outright, and swallowing that would show "Copied" for a copy that never
	 * happened. A failure leaves the label unchanged, which is the honest answer.
	 */
	async function copy(text: string, which: "markdown" | "link") {
		try {
			await navigator.clipboard.writeText(text)
			setCopied(which)
			setTimeout(() => setCopied(null), 2000)
		} catch {
			setCopied(null)
		}
	}

	async function downloadDocx() {
		setDocxState("working")
		try {
			await downloadDocumentDocx(
				{ slug, title, section, body },
				`${exportFilename(title)}.docx`,
			)
			setDocxState("idle")
		} catch {
			// A failure here is a build problem (an out-of-memory tab, a busted
			// chunk), not a network one, so there is nothing to retry against.
			// Surfacing it on the button keeps the message next to the control
			// that caused it.
			setDocxState("error")
			setTimeout(() => setDocxState("idle"), 3000)
		}
	}

	return (
		<div className="flex shrink-0 flex-wrap items-center gap-1.5">
			<Btn
				variant="ghost"
				size="sm"
				onClick={() => void copy(body, "markdown")}
				title="Copy raw markdown content"
			>
				{copied === "markdown" ? (
					<>
						<Check className="h-3.5 w-3.5 text-[var(--ok)]" />
						<span className="text-[var(--ok)]">Copied</span>
					</>
				) : (
					<>
						<Copy className="h-3.5 w-3.5" />
						<span>Markdown</span>
					</>
				)}
			</Btn>

			<Btn
				variant="ghost"
				size="sm"
				onClick={() => void copy(window.location.href, "link")}
				title="Copy link to this page"
			>
				{copied === "link" ? (
					<>
						<Check className="h-3.5 w-3.5 text-[var(--ok)]" />
						<span className="text-[var(--ok)]">Copied</span>
					</>
				) : (
					<>
						<Share2 className="h-3.5 w-3.5" />
						<span>Link</span>
					</>
				)}
			</Btn>

			{/* The `/export` suffix is part of the slug the SPA route recognises
			    (routes/document.tsx handles it), so this is a normal doc link. */}
			<DocLink
				to={`${slug}/export`}
				title="Export this page to a printable PDF"
				className="inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius)] border border-transparent bg-transparent px-2.5 font-mono text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
			>
				<FileDown className="h-3.5 w-3.5" />
				<span>PDF</span>
			</DocLink>

			<Btn
				variant="ghost"
				size="sm"
				onClick={() => void downloadDocx()}
				disabled={docxState === "working"}
				title="Download an editable Word file"
			>
				{docxState === "working" ? (
					<>
						<span
							aria-hidden
							className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"
						/>
						<span>Building…</span>
					</>
				) : docxState === "error" ? (
					<>
						<FileText className="h-3.5 w-3.5 text-[var(--danger)]" />
						<span className="text-[var(--danger)]">Failed</span>
					</>
				) : (
					<>
						<FileText className="h-3.5 w-3.5" />
						<span>Word</span>
					</>
				)}
			</Btn>

			<LinkButton
				href={
					canEdit
						? `/create?slug=${encodeURIComponent(slug)}`
						: `/login?redirect=/${slug}`
				}
				variant="outline"
				size="sm"
			>
				<Edit3 className="h-3.5 w-3.5" />
				<span>Edit</span>
			</LinkButton>
		</div>
	)
}
