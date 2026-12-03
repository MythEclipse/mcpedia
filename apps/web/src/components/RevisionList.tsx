/**
 * Revision history for one document, with restore.
 *
 * ## WHY THE CONFIRM IS A REAL DIALOG NOW
 *
 * Restoring overwrites the live body. It used to be confirmed with
 * `window.confirm`, which on a phone is a browser-chrome alert with the origin
 * in it, cannot be styled, cannot show which document is about to change, and
 * blocks the whole tab. `AlertDialog` from @ui-sdk/react is a real modal: it
 * traps focus, returns focus to the button that opened it, announces the title
 * and description, and refuses an outside press by design — which is the correct
 * behaviour for a destructive question.
 *
 * ## WHY THE RESTORE IS `AlertDialogClose` WITH AN ACTION
 *
 * Returning a Promise from the close part's `action` keeps the dialog open while
 * it runs: the part gets `data-pending`, `aria-busy` and `aria-disabled`, and
 * nothing but the controller can close it. That is the whole "don't let me
 * double-submit and don't let me dismiss a running write" requirement, without a
 * single piece of state here.
 *
 * ## THE THREE THINGS THAT CARRIED OVER UNCHANGED
 *
 *   1. Restore is write-gated server-side (`revisions.restore` carries
 *      `requireWriteAuthOrSession`), so `canEdit` is UX only and is not treated
 *      as the boundary.
 *   2. The restore is destructive and not undoable through this UI: it
 *      overwrites the live body and snapshots the overwritten state as a new
 *      revision.
 *   3. A restore rewrites the document, so every cached read of it is stale
 *      afterwards — the body, every list it appears in, and the history itself,
 *      which gains a row. All are invalidated below rather than only the one
 *      this component reads.
 */

import { useQueryClient } from "@tanstack/react-query"
import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog"
import { History, RotateCcw } from "lucide-react"
import { useState } from "react"
import { Eyebrow } from "#/components/ui"
import { qk, useRevisionsQuery } from "#/lib/queries"
import { RPC_BASE, rpcCall } from "#/lib/rpc"

export default function RevisionList({
	slug,
	canEdit,
}: {
	slug: string
	canEdit: boolean
}) {
	const { data: revisions, isPending, error } = useRevisionsQuery(slug)
	const queryClient = useQueryClient()
	const [failure, setFailure] = useState<string | null>(null)

	async function restore(id: string) {
		setFailure(null)
		try {
			await rpcCall(RPC_BASE, ["revisions", "restore"] as const, { id })
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: qk.document(slug) }),
				queryClient.invalidateQueries({ queryKey: qk.revisions(slug) }),
				// Every list that could contain this document: the section-scoped
				// one and the unfiltered one are separate cache entries.
				queryClient.invalidateQueries({ queryKey: ["documents", "list"] }),
			])
		} catch (err) {
			setFailure(err instanceof Error ? err.message : String(err))
			// Rethrown so the close part keeps the dialog open and shows its error
			// state, instead of closing as if the restore had worked.
			throw err
		}
	}

	// A document that has never been edited has no history. Rendering an empty
	// header for it would suggest the feature is broken rather than unused.
	if (isPending || error || !revisions || revisions.length === 0) return null

	return (
		<aside className="no-print mt-12 border-t border-[var(--border-color)] pt-8">
			<div className="mb-3 flex items-center justify-between">
				<Eyebrow icon={<History className="h-3 w-3" />}>
					Revision history · {revisions.length}
				</Eyebrow>
				{failure && (
					<p
						role="alert"
						className="font-mono text-[11px] text-[var(--danger)]"
					>
						Restore failed: {failure}
					</p>
				)}
			</div>

			<ul className="space-y-px">
				{revisions.map((rev) => (
					<li
						key={rev.id}
						className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] py-2 last:border-0"
					>
						<div className="flex min-w-0 items-center gap-2.5">
							<span className="shrink-0 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
								v{rev.revisionNo}
							</span>
							<span className="truncate text-xs text-[var(--text-secondary)]">
								{rev.reason || "Edited"}
							</span>
							<time className="hidden shrink-0 font-mono text-[11px] text-[var(--text-dim)] sm:inline">
								{new Date(rev.createdAt).toLocaleString()}
							</time>
						</div>

						{canEdit && (
							<AlertDialog>
								<AlertDialogTrigger className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-elevated)]">
									<RotateCcw className="h-3 w-3" />
									<span>Restore</span>
								</AlertDialogTrigger>

								<AlertDialogBackdrop className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px]" />
								<AlertDialogContent className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-pop)]">
									<AlertDialogTitle className="text-sm font-semibold text-[var(--text-primary)]">
										Restore revision v{rev.revisionNo}?
									</AlertDialogTitle>
									<AlertDialogDescription className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
										The current body of{" "}
										<code className="rounded bg-[var(--bg-elevated)] px-1 py-px font-mono text-[11px] text-[var(--text-primary)]">
											/{slug}
										</code>{" "}
										will be replaced. The version being replaced is saved as a
										new revision first, so it can be recovered from this list.
									</AlertDialogDescription>

									<div className="mt-5 flex justify-end gap-2">
										<AlertDialogClose
											value="cancel"
											className="cursor-pointer rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-1.5 font-mono text-[11px] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-elevated)]"
										>
											Cancel
										</AlertDialogClose>
										<AlertDialogClose
											value="confirm"
											action={() => restore(rev.id)}
											className="cursor-pointer rounded-[var(--radius)] border border-[color-mix(in_oklab,var(--danger)_40%,transparent)] bg-[var(--danger)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 data-[pending]:cursor-wait data-[pending]:opacity-60"
										>
											Restore
										</AlertDialogClose>
									</div>
								</AlertDialogContent>
							</AlertDialog>
						)}
					</li>
				))}
			</ul>
		</aside>
	)
}
