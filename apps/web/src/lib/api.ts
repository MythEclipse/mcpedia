/**
 * The SPA's typed view of the API: which procedures this app calls, and where.
 *
 * ## THE LAYERS, AND WHY THERE IS ONE FILE PER LAYER
 *
 *     rpc.ts      the wire protocol — POST, envelope, error envelopes
 *     api.ts      THIS FILE — one named function per procedure
 *     queries.ts  TanStack Query hooks over those functions
 *
 * The split is what keeps a route component from knowing a procedure path, and
 * what keeps the wire protocol from leaking into a hook. Each layer only imports
 * the one below it.
 *
 * This file used to be two: `api-client.ts` held the auth/section/folder calls
 * and `orpc.ts` held the document/queue/tag/export calls, with `fetchSections`
 * defined in BOTH — one `async` and one not, returning the same thing. Nothing
 * decided which a caller got except which import it happened to type. Both are
 * merged here, one definition each.
 *
 * ## THE CREDENTIAL THE BROWSER MUST NOT HAVE
 *
 * The write gate (apps/api/src/presentation/middleware.ts) accepts exactly one
 * credential today: the `x-webhook-secret` header. The SPA must not learn the
 * secret's VALUE — the browser bundle is public, so a secret shipped to it is
 * disclosed to every reader of the JavaScript. Inventing a client-side secret,
 * or relaxing the gate to accept "logged in and no secret", are both out.
 *
 * The mechanism that keeps the gate intact is a real session:
 *
 *   1. better-auth issues a session cookie (Set-Cookie, httpOnly). The SPA
 *      cannot read it and does not need to.
 *   2. The browser presents that cookie to the API. The API verifies it against
 *      the `session` table and, when the session's user carries the `admin`
 *      role, authorizes the write using the server-held secret.
 *
 * The session is the credential the browser HOLDS; the secret is the credential
 * the server KEEPS. Nothing in this file sends a secret, and nothing needs to:
 * the browser proves who it is with an httpOnly cookie it never reads.
 *
 * ## WHY THE WRITE CALLS SEND NO SECRET HEADER
 *
 * Because the browser is not supposed to have one. src/lib/writes.ts calls the
 * gated procedures with no secret and lets the API decide; a rejection comes
 * back as OrpcCallError UNAUTHORIZED, which is the authoritative answer. The gate
 * is enforced in the procedure, not in this client, and this client cannot
 * weaken it.
 */
import type {
	DocumentMeta,
	ExportData,
	ExportSortOption,
	SectionInfo,
} from "@mcpedia/types"
import type { ProcedureResult } from "./rpc"
import { RPC_BASE, rpcCall } from "./rpc"
import type { QueueCounts, TagCount } from "./shape"
import { aggregateTags, flattenQueueCounts } from "./shape"

/**
 * What documents.get resolves to: the full Document, or null when absent.
 *
 * Declared HERE rather than in queries.ts, where it started, because that made
 * the hook module the source of a type the procedure wrapper needs — a circular
 * import that only worked because the cycle happened to resolve. The type belongs
 * to the procedure, so it lives beside the function that calls it.
 */
export type DocumentResult = ProcedureResult<["documents", "get"]>

/** What revisions.list resolves to: the history rows, newest first. */
export type RevisionList = ProcedureResult<["revisions", "list"]>

/** What revisions.get resolves to: one revision including its body. */
export type Revision = ProcedureResult<["revisions", "get"]>

/** What revisions.restore resolves to. */
export type RestoreResult = ProcedureResult<["revisions", "restore"]>

/** What the three search procedures resolve to. */
export type SearchResult = ProcedureResult<["search", "hybrid"]>

/*
 * The mount point and the transport are re-exported so that a call site needing
 * one uncatalogued procedure does not have to import two modules to get it. The
 * documented path is still "add a function here"; this is the escape hatch for
 * the one-off in RevisionList.
 */
export { RPC_BASE, rpcCall } from "./rpc"

/**
 * Mirrors apps/api/src/presentation/context.ts `AppRole`.
 *
 * "user" is the value better-auth's bootstrap rule gives every account after the
 * first — see apps/api/src/auth.ts. The SPA only needs to tell admin from not, so
 * this is a union rather than a boolean: a signed-in non-admin is a real state
 * that renders read-only, and widening the type later is not a breaking change.
 */
export type AppRole = "admin" | "user"

/**
 * Mirrors the auth.me handler in apps/api/src/presentation/routers/auth.ts.
 *
 * `via` stays a plain `string`: it is diagnostic detail, and the server is free
 * to add another value without breaking every consumer's build. Only `role`
 * gates UI — nothing branches on how the caller proved who they are.
 */
export interface MeResponse {
	authenticated: boolean
	role: AppRole | null
	via: string | null
}

/**
 * Re-exported from the shared package rather than redeclared.
 *
 * A hand-written copy here is a second definition of a server type: it happened
 * to drift (the router resolves the REAL @mcpedia/types SectionInfo, and the
 * structurally identical local one still failed to unify because the two
 * declarations are nominally distinct in this position). Import it once.
 */
export type { SectionInfo } from "@mcpedia/types"

/** Mirrors the documents.folderInfo handler. */
export interface FolderInfoResponse {
	classification: string
	folders: string[]
	docCount: number
}

/* ------------------------------------------------------------------------- *
 * auth
 * ------------------------------------------------------------------------- */

/** auth.me — public and non-throwing; 200 with authenticated:false when out. */
export function fetchMe(signal?: AbortSignal): Promise<MeResponse> {
	return rpcCall(RPC_BASE, ["auth", "me"] as const, undefined, { signal })
}

/* ------------------------------------------------------------------------- *
 * documents
 * ------------------------------------------------------------------------- */

/**
 * documents.list — published documents with metadata (no bodies).
 *
 * `section` narrows the list server-side. Omitted, the API's ListDocumentsInput
 * is itself optional and the call lists everything; passing `{}` would also be
 * legal, so the undefined case is spelled out rather than relied on.
 */
export async function fetchDocuments(
	section?: string,
	signal?: AbortSignal,
): Promise<DocumentMeta[]> {
	const result = await rpcCall(
		RPC_BASE,
		["documents", "list"] as const,
		section ? { section } : undefined,
		{ signal },
	)
	return result ?? []
}

/** documents.sections — the section registry, with doc counts. */
export function fetchSections(signal?: AbortSignal): Promise<SectionInfo[]> {
	return rpcCall(RPC_BASE, ["documents", "sections"] as const, undefined, {
		signal,
	})
}

/**
 * documents.folderInfo — classification and the folder tree for one section.
 *
 * The section may not exist yet on a fresh install; the API answers with the
 * same shape regardless, which is why `folders` is a list and not a lookup.
 */
export function fetchFolderInfo(
	section: string,
	path: string,
	signal?: AbortSignal,
): Promise<FolderInfoResponse> {
	return rpcCall(
		RPC_BASE,
		["documents", "folderInfo"] as const,
		{ section, path },
		{ signal },
	)
}

/** documents.get — one document with its markdown body. Null when absent. */
export function fetchDocument(
	slug: string,
	signal?: AbortSignal,
): Promise<DocumentResult> {
	return rpcCall(RPC_BASE, ["documents", "get"] as const, { slug }, { signal })
}

/** documents.related — documents the API considers related to this slug. */
export function fetchRelated(
	slug: string,
	limit: number,
	signal?: AbortSignal,
): Promise<DocumentMeta[]> {
	return rpcCall(
		RPC_BASE,
		["documents", "related"] as const,
		{ slug, limit },
		{ signal },
	)
}

/**
 * documents.export — full bodies plus a summary, for the PDF export view.
 *
 * `slugs` is intentionally NOT threaded through: nothing in this app exports a
 * hand-picked subset, so the only selectors are `path`, `section` and the sort.
 */
export async function fetchExportData(
	input: {
		path?: string
		section?: string
		sortBy?: ExportSortOption
	},
	signal?: AbortSignal,
): Promise<ExportData> {
	// Only defined keys are sent: an explicit `undefined` is dropped by
	// JSON.stringify, but passing an object with absent keys through the oRPC
	// envelope would still validate against ExportInput differently.
	const payload: Record<string, unknown> = {}
	if (input.path !== undefined) payload.path = input.path
	if (input.section !== undefined) payload.section = input.section
	if (input.sortBy !== undefined) payload.sortBy = input.sortBy

	return await rpcCall(RPC_BASE, ["documents", "export"] as const, payload, {
		signal,
	})
}

/* ------------------------------------------------------------------------- *
 * search
 * ------------------------------------------------------------------------- */

/**
 * search.{keyword,semantic,hybrid} — one procedure per mode.
 *
 * Three procedures still exist and are still called separately, but they no
 * longer return three shapes: the API maps every mode onto document hits via
 * hindsight, so one normalizer serves all of them. Which procedure is called is
 * kept rather than collapsed into one, because the mode is part of the query key
 * and of the MCP tool surface — collapsing it would change which procedure a
 * caller reaches for, which is a product decision rather than a cleanup.
 */
export function fetchSearch(
	mode: "keyword" | "semantic" | "hybrid",
	q: string,
	limit: number,
	signal?: AbortSignal,
): Promise<SearchResult> {
	return rpcCall(RPC_BASE, ["search", mode] as const, { q, limit }, { signal })
}

/* ------------------------------------------------------------------------- *
 * revisions
 * ------------------------------------------------------------------------- */

/** revisions.list — a document's revision history, newest first. Public. */
export function fetchRevisions(
	slug: string,
	limit: number,
	signal?: AbortSignal,
): Promise<RevisionList> {
	return rpcCall(
		RPC_BASE,
		["revisions", "list"] as const,
		{ slug, limit },
		{ signal },
	)
}

/** revisions.get — one revision's full body. Public. */
export function fetchRevision(
	id: string,
	signal?: AbortSignal,
): Promise<Revision> {
	return rpcCall(RPC_BASE, ["revisions", "get"] as const, { id }, { signal })
}

/**
 * revisions.restore — revert a document to one of its revisions. GATED.
 *
 * Lives here rather than inline in RevisionList so that every gated procedure is
 * visible in one place: this and the create/update calls in writes.ts are the
 * only mutations in the app, and both rely on the session cookie rather than a
 * secret. See the note at the top of this file.
 */
export function restoreRevision(id: string): Promise<RestoreResult> {
	return rpcCall(RPC_BASE, ["revisions", "restore"] as const, { id })
}

/* ------------------------------------------------------------------------- *
 * queue and tags
 * ------------------------------------------------------------------------- */

/** queue.status — flattened counters, zeroed when Redis is unreachable. */
export async function fetchQueueStatus(
	signal?: AbortSignal,
): Promise<QueueCounts> {
	const raw = await rpcCall(RPC_BASE, ["queue", "status"] as const, undefined, {
		signal,
	})
	return flattenQueueCounts(raw)
}

/**
 * The tag cloud, derived client-side.
 *
 * There is no oRPC tags procedure to call; this aggregates documents.list, the
 * same query the Next /api/tags route ran.
 */
export async function fetchTags(
	limit = 30,
	signal?: AbortSignal,
): Promise<TagCount[]> {
	return aggregateTags(await fetchDocuments(undefined, signal), limit)
}

/* ------------------------------------------------------------------------- *
 * fixed vocabularies
 * ------------------------------------------------------------------------- */

/**
 * The default document-type list DocForm offers.
 *
 * Section ids do NOT have a counterpart here. They used to — a
 * DEFAULT_SECTION_LIST mirroring the nine seeded ids — and the create form
 * merged it into the datalist because an install with no documents had no
 * sections to offer. Section ids now come from documents.sections alone, which
 * lists every REGISTERED section including ones holding no documents yet, so the
 * merged list was a second copy of the same nine names waiting to drift.
 *
 * Document TYPES are a different thing: they are a fixed vocabulary this app
 * defines (documentation/writeup/research/note), not content an operator edits,
 * so they stay.
 */
export const DEFAULT_TYPE_LIST = [
	"documentation",
	"writeup",
	"research",
	"note",
	"guide",
	"tutorial",
	"spec",
]

/** Preset custom metadata fields offered as one-click chips in DocForm. */
export const PRESET_FIELDS = [
	{ key: "difficulty", value: "medium" },
	{ key: "points", value: "100" },
	{ key: "category", value: "pwn" },
	{ key: "event", value: "DEF CON Quals 2024" },
	{ key: "solved", value: "true" },
]
