/**
 * Class-name joining.
 *
 * `clsx` would do this, but the whole job is "drop the falsy entries and join
 * with a space" — a dependency for that is not worth a lockfile entry, and this
 * tree already ships enough of them.
 *
 * Deliberately NOT a Tailwind-merge: nothing here passes conflicting utilities
 * from two sources, and a merge implementation that guesses wrong about which
 * class wins is worse than one that leaves both on the element.
 */
export type ClassValue =
	| string
	| number
	| null
	| undefined
	| false
	| ClassValue[]

export function cx(...values: ClassValue[]): string {
	const out: string[] = []
	for (const value of values) {
		if (!value) continue
		if (Array.isArray(value)) {
			const nested = cx(...value)
			if (nested) out.push(nested)
			continue
		}
		out.push(String(value))
	}
	return out.join(" ")
}
