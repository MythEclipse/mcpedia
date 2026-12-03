import { describe, expect, test } from "vitest"
import {
	errorMessage,
	isNotFound,
	isRetryable,
	isUnauthorized,
	OrpcCallError,
	OrpcTransportError,
} from "./errors"

/**
 * The retry policy in main.tsx branches on `isRetryable(error)`. If that stopped
 * holding, the app would either retry a 404 forever or never retry a dropped
 * connection — both of which look like "search feels broken" rather than as a
 * policy bug, so they are pinned here.
 *
 * These tests were rewritten when RPCError was removed. That class was never
 * constructed by anything — the transport throws OrpcCallError and
 * OrpcTransportError — so the old tests passed while the policy they described
 * could not fire. The cases below construct the types the app actually throws.
 */

const callError = (status: number) =>
	new OrpcCallError({
		defined: true,
		code: "TEST",
		status,
		message: `status ${status}`,
	})

describe("isRetryable", () => {
	test("4xx is not retryable — the server understood and declined", () => {
		for (const status of [400, 401, 403, 404, 409, 422]) {
			expect(isRetryable(callError(status)), `status ${status}`).toBe(false)
		}
	})

	test("5xx is retryable — the server failed, not the request", () => {
		for (const status of [500, 502, 503, 504]) {
			expect(isRetryable(callError(status)), `status ${status}`).toBe(true)
		}
	})

	test("a transport failure with no status is retryable", () => {
		// There is no HTTP response to consult when fetch itself fails.
		expect(isRetryable(new OrpcTransportError("Could not reach the API"))).toBe(
			true,
		)
	})

	test("a transport failure carrying a 5xx is retryable", () => {
		expect(isRetryable(new OrpcTransportError("gateway", 502))).toBe(true)
	})

	test("a transport failure carrying a 4xx is not", () => {
		// A proxy answering 404 for a path the SPA got wrong will not start
		// working on a second attempt.
		expect(isRetryable(new OrpcTransportError("not found", 404))).toBe(false)
	})

	test("an unclassifiable throw is retried once rather than swallowed", () => {
		expect(isRetryable(new Error("plain"))).toBe(true)
		expect(isRetryable("a string")).toBe(true)
	})
})

describe("isNotFound", () => {
	test("recognises only a 404 call error", () => {
		expect(isNotFound(callError(404))).toBe(true)
		expect(isNotFound(callError(500))).toBe(false)
		expect(isNotFound(new Error("plain"))).toBe(false)
		expect(isNotFound(undefined)).toBe(false)
		expect(isNotFound("not an error")).toBe(false)
	})

	test("a transport 404 is NOT a missing document", () => {
		// The distinction the two classes exist for: a proxy 404 means the route
		// is wrong, not that the document does not exist. Rendering "not found"
		// for it would hide a broken deploy.
		expect(isNotFound(new OrpcTransportError("gone", 404))).toBe(false)
	})
})

describe("isUnauthorized", () => {
	test("recognises a 401 call error", () => {
		expect(isUnauthorized(callError(401))).toBe(true)
		expect(isUnauthorized(callError(403))).toBe(false)
		expect(isUnauthorized(new OrpcTransportError("down"))).toBe(false)
	})
})

describe("errorMessage", () => {
	test("passes a rejected call's message through", () => {
		expect(errorMessage(callError(404))).toBe("status 404")
	})

	test("passes a transport failure's message through", () => {
		expect(
			errorMessage(new OrpcTransportError("Could not reach the API")),
		).toBe("Could not reach the API")
	})

	test("passes a plain Error's message through", () => {
		expect(errorMessage(new Error("boom"))).toBe("boom")
	})

	test("never returns undefined for a non-Error throw", () => {
		expect(typeof errorMessage("a string")).toBe("string")
		expect(errorMessage({ weird: true })).toBe("Something went wrong")
		expect(errorMessage(null)).toBe("Something went wrong")
	})
})
