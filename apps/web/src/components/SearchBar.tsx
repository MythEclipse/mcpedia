/**
 * The search field, in two sizes.
 *
 * ## WHY THE CLEAR BUTTON IS HAND-ROLLED
 *
 * `InputClear` from @ui-sdk/react/input clears the DOM field, which is correct
 * for an uncontrolled input and wrong here: both call sites are CONTROLLED
 * (`value` + `onChange`), so a native clear would empty the box while React
 * state still held the old string, and the next keystroke would restore it.
 * A button that calls `onChange("")` keeps the two in step.
 *
 * ## WHY THE ICONS ARE ABSOLUTELY POSITIONED
 *
 * `InputGroup` positions its own adornments, but it also owns padding and
 * `data-filled` bookkeeping this file does not need for a plain search box with
 * one leading glyph. Two absolutely positioned elements over a padded input is
 * less machinery than teaching a group to host them.
 */
import { Input } from "@ui-sdk/react/input"
import { Search, X } from "lucide-react"
import { useEffect, useRef } from "react"
import { cx } from "#/lib/cx"

interface SearchBarProps {
	value: string
	onChange: (v: string) => void
	placeholder?: string
	autoFocus?: boolean
	onClear?: () => void
	/**
	 * The input's `name`, for the one call site that wraps this in a real
	 * <form method="get"> (the home page). Without a name a GET form submits
	 * nothing, so the no-scripting path would land on /search with an empty
	 * query. Omitted everywhere else, where no form is involved.
	 */
	name?: string
}

export default function SearchBar({
	value,
	onChange,
	placeholder,
	autoFocus,
	onClear,
	name,
}: SearchBarProps) {
	const inputRef = useRef<HTMLInputElement>(null)

	// Focused imperatively rather than with React's `autoFocus` attribute:
	// `autoFocus` is applied by React at mount and, on a client-side route
	// change, the input is already mounted so the attribute never fires — the
	// effect re-focuses on every mount, which is what the search console wants.
	useEffect(() => {
		if (autoFocus) inputRef.current?.focus()
	}, [autoFocus])

	return (
		<div className="relative">
			<Input
				ref={inputRef}
				type="search"
				{...(name ? { name } : {})}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder ?? "Search the wiki..."}
				className={cx(
					"w-full rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-elevated)]",
					"py-2.5 pl-9 pr-9 text-sm text-[var(--text-primary)]",
					"placeholder:text-[var(--text-dim)]",
					"transition-colors hover:border-[var(--border-strong)]",
					"focus:border-[var(--accent)] focus:outline-none",
				)}
			/>
			<Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[var(--text-muted)]" />
			{value && (
				<button
					onClick={() => {
						onChange("")
						onClear?.()
					}}
					className="absolute right-2.5 top-2.5 rounded-[var(--radius)] p-0.5 text-[var(--text-dim)] transition-colors hover:text-[var(--text-primary)]"
					aria-label="Clear query"
					type="button"
				>
					<X className="h-4 w-4" />
				</button>
			)}
		</div>
	)
}

/**
 * The compact variant, for filtering a list that is already on screen.
 *
 * Deliberately NOT the same component with a `size` prop: this one does no
 * request, owns no form, and its placeholder is "Filter pages" rather than
 * "Search the wiki". Sharing a size prop would invite one call site to reach
 * for the other's behaviour.
 */
export function InlineSearchBar({
	value,
	onChange,
	placeholder,
}: {
	value: string
	onChange: (v: string) => void
	placeholder?: string
}) {
	return (
		<div className="relative">
			<Input
				type="text"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={placeholder ?? "Filter pages..."}
				className={cx(
					"w-full rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)]",
					"py-1.5 pl-7 pr-7 text-xs text-[var(--text-primary)]",
					"placeholder:text-[var(--text-dim)]",
					"transition-colors hover:border-[var(--border-strong)]",
					"focus:border-[var(--accent)] focus:outline-none",
				)}
			/>
			<Search className="pointer-events-none absolute left-2 top-2 h-3.5 w-3.5 text-[var(--text-dim)]" />
			{value && (
				<button
					onClick={() => onChange("")}
					className="absolute right-1.5 top-1.5 rounded-[var(--radius)] p-0.5 text-[var(--text-dim)] transition-colors hover:text-[var(--text-primary)]"
					aria-label="Clear filter"
					type="button"
				>
					<X className="h-3.5 w-3.5" />
				</button>
			)}
		</div>
	)
}
