/**
 * The export/print view. Printing is 100% client-side.
 *
 * NOTHING HERE TOUCHES A HEADLESS BROWSER OR A SERVER RENDERER. "Print" is
 * `window.print()` — the browser's own print dialog, which the user drives to
 * "Save as PDF". That is the same mechanism the Next version used and it is the
 * thing the task requires to keep working, so it is preserved verbatim rather
 * than replaced with a PDF library. The reason it still works unchanged is that
 * the page loads src/styles.css, whose @media print block (in theme.css) is what
 * actually strips the chrome and applies the page breaks.
 *
 * The data arrives over oRPC (documents.export) instead of an in-process
 * @mcpedia/core call, but every piece of local logic is unchanged:
 *   - filter/sort run on the client via the same stateless helpers
 *   - the summary is used as-is; only `documents` is re-filtered locally
 *
 * ## THE THREE DOWNLOAD BUTTONS ARE ALL CLIENT-SIDE
 *
 * `Download .md` and `Download .docx` build their file in the tab and hand it to
 * the browser via a Blob; `Print / Save PDF` is `window.print()`. None of them
 * calls a server. That is a correction, not a preference: the .docx button used
 * to be DISABLED with a title claiming the export "still runs on the Next app's
 * /api/export route", and DocActions linked straight at that route — which had
 * been deleted with the Next tree, so the link downloaded the SPA's HTML shell
 * under a .docx name and reported success. See lib/export-docx.ts for the probe
 * showing the docx package needs no Node API.
 *
 * ## WHY THE PAPER STAYS WHITE IN DARK MODE
 *
 * `.print-container` is hard-coded to white with slate text. It is not an
 * oversight and it is not a token: this element is a preview of the sheet that
 * comes out of the printer, and a dark-mode export that prints black pages is a
 * defect. The toolbar around it follows the theme; the paper does not.
 *
 * ## WHY THE CHECKBOXES ARE NATIVE
 *
 * The TOC and page-break toggles are plain `<input type="checkbox">`. The
 * alternative — `Switch` from @ui-sdk — announces itself as a switch, which
 * means "takes effect immediately", while these two settings change what the
 * NEXT print does. A checkbox is the honest control for a setting that is read
 * when the export runs. They are styled to the theme instead.
 */
import {
	compileExportMarkdown,
	type Document,
	type ExportData,
	type ExportSortOption,
	extractDocCategory,
	extractDocDifficulty,
	extractDocPoints,
	sortExportDocuments,
} from "@mcpedia/core/export-helpers"
import {
	ArrowLeft,
	BookOpen,
	Check,
	Copy,
	FileDown,
	FileText,
	Loader2,
	Printer,
} from "lucide-react"
import { useMemo, useState } from "react"
import { Btn, Chip, Eyebrow, LinkButton } from "#/components/ui"
import { downloadBlob } from "../lib/download"
import { downloadExportDocx } from "../lib/export-docx"
import { exportFilename } from "../lib/export-filename"
import { EXPORT_FALLBACK } from "../lib/site"
import { isExportableDocument } from "../routes/export-pdf-params"
import Markdown from "./Markdown"

/**
 * Re-exported so PdfExportView.test.ts's import keeps pointing at the real
 * implementation. The function now lives in lib/export-filename because the
 * document toolbar's .docx export needs the same rule; see that module.
 */
export { exportFilename }

/** Frontmatter keys that are already shown as a labelled field, or are noise. */
const REDUNDANT_EXTRA_KEYS = new Set([
	"category",
	"points",
	"score",
	"pts",
	"difficulty",
	"solved",
	"author",
	"authors",
	"scope",
	"slug",
	"event",
	"challenge",
	"path",
])

/**
 * The extra frontmatter fields worth printing under a challenge's heading.
 *
 * Ported from PdfExportView's inline Object.entries(...).filter(...). Kept as a
 * pure function because it encodes a real decision — which keys are dropped —
 * and because that decision is invisible once it is a JSX expression.
 */
export function printableExtraFields(
	extra: Record<string, unknown>,
): { key: string; value: string }[] {
	const out: { key: string; value: string }[] = []
	for (const [key, value] of Object.entries(extra)) {
		const lowerKey = key.toLowerCase()
		if (REDUNDANT_EXTRA_KEYS.has(lowerKey)) continue
		// Empty values render as "author: " with nothing after it, which looks
		// like a bug in the generated PDF.
		if (value === null || value === undefined || value === "") continue
		out.push({ key, value: String(value) })
	}
	return out
}

interface PdfExportViewProps {
	exportData: ExportData
	backHref: string
}

const SORT_OPTIONS: { value: ExportSortOption; label: string }[] = [
	{ value: "category_points", label: "category, then points" },
	{ value: "points_desc", label: "points, highest first" },
	{ value: "difficulty", label: "difficulty, easy to hard" },
	{ value: "title", label: "title, A–Z" },
	{ value: "path", label: "directory path" },
	{ value: "updated_at", label: "recently updated" },
]

export default function PdfExportView({
	exportData,
	backHref,
}: PdfExportViewProps) {
	const { summary, documents: initialDocs } = exportData

	// Filter out any leftover index / meta files.
	const cleanDocs = useMemo(
		() => initialDocs.filter((d) => isExportableDocument(d)),
		[initialDocs],
	)

	const [sortBy, setSortBy] = useState<ExportSortOption>("category_points")
	const [showTOC, setShowTOC] = useState(cleanDocs.length > 1)
	const [pageBreaks, setPageBreaks] = useState(true)
	const [selectedCategory, setSelectedCategory] = useState<string>("all")
	const [copiedMd, setCopiedMd] = useState(false)
	const [docxState, setDocxState] = useState<"idle" | "working" | "error">(
		"idle",
	)

	// The section name arrives on the summary, resolved server-side from the
	// `sections` table. It used to come from a hardcoded getSectionMeta() here,
	// which could not reflect a rename — the browser has no access to the
	// registry, which is why the label is part of the payload.
	const sectionLabel = summary.sectionLabel

	const allCategories = useMemo(() => {
		const set = new Set<string>()
		for (const doc of cleanDocs) set.add(extractDocCategory(doc))
		return Array.from(set).sort()
	}, [cleanDocs])

	const filteredAndSortedDocs = useMemo(() => {
		let docs = [...cleanDocs]
		if (selectedCategory !== "all") {
			docs = docs.filter(
				(d) =>
					extractDocCategory(d).toLowerCase() ===
					selectedCategory.toLowerCase(),
			)
		}
		return sortExportDocuments(docs, sortBy)
	}, [cleanDocs, selectedCategory, sortBy])

	const currentTotalPoints = useMemo(
		() =>
			filteredAndSortedDocs.reduce((sum, d) => sum + extractDocPoints(d), 0),
		[filteredAndSortedDocs],
	)

	function handlePrint() {
		window.print()
	}

	/**
	 * Copy the compiled markdown.
	 *
	 * Awaited, unlike the original fire-and-forget call: on an insecure origin
	 * `writeText` rejects, and a button that reports "Copied" for a copy that
	 * never happened is a small lie the user discovers by pasting nothing.
	 */
	async function handleCopyMarkdown() {
		const md = compileExportMarkdown({
			summary,
			documents: filteredAndSortedDocs,
		})
		try {
			await navigator.clipboard.writeText(md)
			setCopiedMd(true)
			setTimeout(() => setCopiedMd(false), 2000)
		} catch {
			setCopiedMd(false)
		}
	}

	function handleDownloadMarkdown() {
		const md = compileExportMarkdown({
			summary,
			documents: filteredAndSortedDocs,
		})
		downloadBlob(
			new Blob([md], { type: "text/markdown;charset=utf-8" }),
			`${exportFilename(summary.title)}.md`,
		)
	}

	/**
	 * Build the .docx from what is ON SCREEN and download it.
	 *
	 * `filteredAndSortedDocs` rather than `cleanDocs` is deliberate: the toolbar
	 * lets the user filter by category and re-sort, and the summary is rebuilt
	 * from that same filtered set so the cover's document count, total points and
	 * table of contents all agree with the list beneath them. Exporting the
	 * unfiltered set would produce a file that contradicts the preview.
	 *
	 * `pageBreaks` is passed through from the checkbox, so the download matches
	 * what `window.print()` would produce beside it.
	 */
	async function handleDownloadDocx() {
		setDocxState("working")
		try {
			await downloadExportDocx(
				{
					// The summary is re-derived from the filtered set for the reason
					// above. `sectionLabel` and the scope fields are carried over
					// from the server's summary: they come from the `sections`
					// registry, which the browser cannot read.
					summary: {
						...summary,
						totalDocuments: filteredAndSortedDocs.length,
						totalPoints: currentTotalPoints,
					},
					documents: filteredAndSortedDocs,
				},
				`${exportFilename(summary.title, EXPORT_FALLBACK)}.docx`,
				{ pageBreaks },
			)
			setDocxState("idle")
		} catch {
			// A failure here is a build problem in the tab (a busted lazy chunk,
			// an out-of-memory document), not a network one — there is nothing to
			// retry against, so the message belongs on the button that caused it.
			setDocxState("error")
			setTimeout(() => setDocxState("idle"), 3000)
		}
	}

	const total = filteredAndSortedDocs.length

	return (
		<div className="pb-16 print:pb-0">
			{/* Toolbar — screen only; theme.css hides .no-print when printing. */}
			<aside className="no-print export-toolbar mb-8 space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-4 sm:p-5">
				<div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
					<div className="flex items-start gap-3">
						<LinkButton href={backHref} variant="outline" size="sm">
							<ArrowLeft className="h-3.5 w-3.5" />
							<span>Back</span>
						</LinkButton>

						<div className="min-w-0">
							<Eyebrow>{sectionLabel} · export</Eyebrow>
							<h2 className="mt-1 truncate text-sm font-bold text-[var(--text-primary)]">
								{summary.title}
							</h2>
							<p className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
								{total} {total === 1 ? "page" : "pages"}
								{currentTotalPoints > 0 && ` · ${currentTotalPoints} pts`}
							</p>
						</div>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						<Btn
							variant="outline"
							size="sm"
							onClick={() => void handleCopyMarkdown()}
						>
							{copiedMd ? (
								<>
									<Check className="h-3.5 w-3.5 text-[var(--ok)]" />
									<span className="text-[var(--ok)]">Copied</span>
								</>
							) : (
								<>
									<Copy className="h-3.5 w-3.5" />
									<span>Copy markdown</span>
								</>
							)}
						</Btn>

						<Btn variant="outline" size="sm" onClick={handleDownloadMarkdown}>
							<FileDown className="h-3.5 w-3.5" />
							<span>.md</span>
						</Btn>

						{/*
						 * .docx is built in the tab by lib/export-docx.ts and handed to
						 * the browser as a Blob. It used to be `disabled` with a title
						 * blaming the Next app's /api/export route — a route that no
						 * longer exists in this repo. The state is threaded through the
						 * button because the dynamic import plus the OpenXML build is not
						 * instant on a large export, and a slow click otherwise looks
						 * identical to a broken one.
						 */}
						<Btn
							variant="outline"
							size="sm"
							onClick={() => void handleDownloadDocx()}
							disabled={docxState === "working"}
						>
							{docxState === "working" ? (
								<>
									<Loader2 className="h-3.5 w-3.5 animate-spin" />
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
									<span>.docx</span>
								</>
							)}
						</Btn>

						<Btn variant="solid" size="sm" onClick={handlePrint}>
							<Printer className="h-3.5 w-3.5" />
							<span>Print / Save PDF</span>
						</Btn>
					</div>
				</div>

				{/* ----------------------------------------------- options */}
				<div className="flex flex-col justify-between gap-3 border-t border-[var(--border-color)] pt-3 sm:flex-row sm:items-center">
					<label className="flex items-center gap-2">
						<span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
							sort
						</span>
						<select
							value={sortBy}
							onChange={(e) => setSortBy(e.target.value as ExportSortOption)}
							className="cursor-pointer rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
						>
							{SORT_OPTIONS.map((option) => (
								<option key={option.value} value={option.value}>
									{option.label}
								</option>
							))}
						</select>
					</label>

					<div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
						{cleanDocs.length > 1 && (
							<label className="flex cursor-pointer select-none items-center gap-1.5">
								<input
									type="checkbox"
									checked={showTOC}
									onChange={(e) => setShowTOC(e.target.checked)}
									className="h-3 w-3 cursor-pointer accent-[var(--accent)]"
								/>
								<span>Contents page</span>
							</label>
						)}

						<label className="flex cursor-pointer select-none items-center gap-1.5">
							<input
								type="checkbox"
								checked={pageBreaks}
								onChange={(e) => setPageBreaks(e.target.checked)}
								className="h-3 w-3 cursor-pointer accent-[var(--accent)]"
							/>
							<span>Page break per page</span>
						</label>
					</div>
				</div>

				{/* ------------------------------------------------ filter */}
				{allCategories.length > 1 && (
					<div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-color)] pt-3">
						<span className="mr-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-dim)]">
							filter
						</span>
						<button
							type="button"
							onClick={() => setSelectedCategory("all")}
							className="cursor-pointer"
						>
							<Chip tone={selectedCategory === "all" ? "accent" : "neutral"}>
								all ({cleanDocs.length})
							</Chip>
						</button>
						{allCategories.map((cat) => {
							const count = cleanDocs.filter(
								(d) =>
									extractDocCategory(d).toLowerCase() === cat.toLowerCase(),
							).length
							const active =
								selectedCategory.toLowerCase() === cat.toLowerCase()
							return (
								<button
									key={cat}
									type="button"
									onClick={() => setSelectedCategory(cat)}
									className="cursor-pointer"
								>
									<Chip tone={active ? "accent" : "neutral"}>
										{cat} ({count})
									</Chip>
								</button>
							)
						})}
					</div>
				)}
			</aside>

			{/*
			 * The sheet. `print-container` is the class the print stylesheet keys
			 * on; the white-on-slate palette is deliberate here and does not
			 * follow the theme, because this element previews the paper.
			 */}
			<main className="print-container mx-auto max-w-4xl rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-white px-4 py-6 text-slate-900 sm:px-8 print:m-0 print:max-w-none print:rounded-none print:border-none print:p-0">
				<header className="doc-header mb-8 border-b border-slate-300 pb-4 print:mb-2.5 print:pb-1.5">
					<h1 className="mb-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl print:mb-0.5 print:text-lg">
						{summary.title}
					</h1>
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs text-slate-500 print:gap-x-1.5 print:gap-y-0.5 print:text-[7.5pt]">
						<span>
							{total} {total === 1 ? "page" : "pages"}
						</span>
						{currentTotalPoints > 0 && (
							<span>· {currentTotalPoints.toLocaleString()} points</span>
						)}
						<span>
							·{" "}
							{new Date(summary.generatedAt).toLocaleDateString(undefined, {
								dateStyle: "long",
							})}
						</span>
					</div>
				</header>

				{showTOC && total > 1 && (
					<section className="toc-section mb-10 border-b border-slate-200 pb-6 print:mb-2.5 print:border-slate-300 print:pb-1.5">
						<h2 className="mb-3 flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-slate-700 print:mb-1 print:text-[8pt]">
							<BookOpen className="h-3.5 w-3.5 print:h-3 print:w-3" />
							<span>Contents</span>
						</h2>
						<ol className="list-inside list-decimal space-y-1.5 text-xs text-slate-800 print:space-y-0.5 print:text-[7.5pt]">
							{filteredAndSortedDocs.map((doc, idx) => {
								const cat = extractDocCategory(doc)
								const pts = extractDocPoints(doc)
								return (
									<li key={doc.slug} className="print:leading-tight">
										<a
											href={`#ch-${idx + 1}`}
											className="font-medium text-slate-900 hover:underline"
										>
											{doc.title}
										</a>
										<span className="ml-2 font-mono text-slate-500 print:ml-1">
											[{cat}
											{pts > 0 ? ` · ${pts} pts` : ""}]
										</span>
									</li>
								)
							})}
						</ol>
					</section>
				)}

				<div className="challenges-flow space-y-10 print:space-y-0">
					{filteredAndSortedDocs.map((doc: Document, idx: number) => {
						const chNum = idx + 1
						const cat = extractDocCategory(doc)
						const pts = extractDocPoints(doc)
						const diff = extractDocDifficulty(doc)
						const extra = printableExtraFields(doc.extraFields ?? {})

						return (
							<article
								key={doc.slug}
								id={`ch-${chNum}`}
								className={`challenge-entry ${
									pageBreaks && idx > 0 ? "page-break-before" : ""
								} pt-6 first:pt-0 print:border-b print:border-slate-200 print:pb-2 print:pt-2.5 print:last:border-none`}
							>
								<div className="challenge-header mb-4 border-b border-slate-200 pb-2 print:mb-1.5 print:border-slate-300 print:pb-1">
									<h2 className="mb-1.5 text-2xl font-bold leading-tight tracking-tight text-slate-950 print:mb-0.5 print:text-[11pt]">
										{chNum}. {doc.title}
									</h2>
									<div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs text-slate-600 print:gap-x-2 print:gap-y-0.5 print:text-[7.5pt]">
										<span>
											<strong>Category:</strong> {cat}
										</span>
										{pts > 0 && (
											<span>
												<strong>Points:</strong> {pts} pts
											</span>
										)}
										{diff && (
											<span>
												<strong>Difficulty:</strong> {diff}
											</span>
										)}
										{extra.map(({ key, value }) => (
											<span key={key}>
												<strong>{key}:</strong> {value}
											</span>
										))}
									</div>
								</div>

								<div className="prose prose-slate mb-8 max-w-none text-slate-900 print:mb-1">
									<Markdown source={doc.body} />
								</div>

								<hr className="my-8 border-slate-200 print:hidden" />
							</article>
						)
					})}
				</div>
			</main>
		</div>
	)
}
