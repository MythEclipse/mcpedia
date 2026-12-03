/**
 * The error taxonomy for the SPA's API layer.
 *
 * Two failures can reach the UI, and they mean different things:
 *
 *   - `OrpcCallError`      the API answered and REFUSED. Carries the
 *                          procedure's own code and HTTP status.
 *   - `OrpcTransportError` the API was not reachable, or answered with
 *                          something that is not the RPC protocol at all.
 *
 * Collapsing them would show an auth problem as an outage, so they stay apart
 * and the predicates below are the only questions the UI asks about them.
 *
 * ## WHY THE CLASSES LIVE HERE AND NOT IN rpc.ts
 *
 * `rpc.ts` throws these, so putting them there would be the obvious home — and
 * it would make every consumer of a predicate import the transport. The retry
 * policy in main.tsx only wants to know "is this worth repeating"; it should not
 * have to pull in the wire protocol to find out. This module imports nothing, so
 * it is safe to depend on from anywhere, and `rpc.ts` depends on it rather than
 * the other way round.
 *
 * ## THERE IS NO `RPCError`
 *
 * There used to be a third class here, `RPCError`, with a `retryable` getter.
 * Nothing ever threw it: the transport throws the two classes above. The retry
 * policy in main.tsx nevertheless tested `error instanceof RPCError`, so the
 * branch could not fire, and every failure — including a 404 for a document
 * that does not exist — was retried once. A class that is never constructed is
 * worse than no class: it makes the check that reads it look correct. The
 * predicates below test the types that are actually thrown.
 */

/** Shape of the ORPCError body the API returns for a rejected call. */
export interface OrpcErrorJson {
	defined: boolean
	code: string
	status: number
	message: string
	data?: unknown
}

/** A call the API rejected. Carries the API's own code and status. */
export class OrpcCallError extends Error {
	readonly code: string
	readonly status: number

	constructor(body: OrpcErrorJson) {
		super(body.message)
		this.name = "OrpcCallError"
		this.code = body.code
		this.status = body.status
	}
}

/**
 * The API could not be reached, or answered with something that is not the RPC
 * protocol at all (a proxy error page, a wrong port, a hung connection).
 *
 * Deliberately a DIFFERENT type from OrpcCallError. The gate in the create page
 * distinguishes "your session is not an admin, log in again" (an OrpcCallError
 * with UNAUTHORIZED) from "the API is down" (this) — collapsing them would send
 * an operator to the login page when the real problem is a dead backend.
 */
export class OrpcTransportError extends Error {
	readonly status?: number

	constructor(message: string, status?: number) {
		super(message)
		this.name = "OrpcTransportError"
		this.status = status
	}
}

/**
 * Whether repeating the request could plausibly succeed.
 *
 * A rejected call is retryable only on 5xx: a 4xx means the server understood
 * and declined — a missing document, a bad slug, a rejected write — and
 * repeating it gets the same answer. A transport failure carries no status when
 * the fetch itself threw, which is the most retryable case of all.
 */
export function isRetryable(error: unknown): boolean {
	if (error instanceof OrpcTransportError) {
		return error.status === undefined || error.status >= 500
	}
	if (error instanceof OrpcCallError) return error.status >= 500
	// Anything unrecognized is treated as retryable: one extra attempt is
	// cheaper than swallowing a transient failure we could not classify.
	return true
}

/**
 * True when an error means "no such document", not "the request broke".
 *
 * Matched on the status rather than the code because the API maps a missing
 * document to NOT_FOUND with a 404, and the status is the part every procedure
 * agrees on.
 */
export function isNotFound(error: unknown): boolean {
	return error instanceof OrpcCallError && error.status === 404
}

/**
 * True when the API refused the call for lack of credentials.
 *
 * The write paths branch on this to offer a sign-in rather than an error: a
 * rejected write is the one failure a reader can actually do something about.
 */
export function isUnauthorized(error: unknown): boolean {
	return error instanceof OrpcCallError && error.status === 401
}

/**
 * The message to show a user.
 *
 * oRPC's own message for an unexpected failure is the literal string
 * "Something went wrong", which tells a reader nothing — but the transport
 * replaces that with what actually failed, so anything carrying a message is
 * passed through and only a non-Error falls back.
 */
export function errorMessage(error: unknown): string {
	if (error instanceof Error) return error.message
	return "Something went wrong"
}
