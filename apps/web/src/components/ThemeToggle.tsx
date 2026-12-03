/**
 * Light/dark switch.
 *
 * ## WHY THE STATE IS READ IN AN EFFECT AND NOT AT RENDER
 *
 * The theme is decided by `index.html`'s inline bootstrap before first paint,
 * which is the only way to avoid a flash. That bootstrap runs against
 * `localStorage` and `prefers-color-scheme`, neither of which exists during the
 * module's first render in a test or in SSR — so the initial state is a
 * placeholder and the real value is adopted once mounted. Rendering the real
 * icon on the first pass would make the server and client markup disagree.
 *
 * ## WHY `Toggle` AND NOT A `<button>`
 *
 * This is a control with a persistent on/off state, which is exactly what
 * `aria-pressed` describes — and `Toggle` from @ui-sdk/react maintains it
 * (including `Enter`/`Space` activation) rather than leaving it to be
 * remembered here. The pressed state is `dark`.
 */
import { Toggle } from "@ui-sdk/react/toggle"
import { Moon, Sun } from "lucide-react"
import { useEffect, useState } from "react"
import { THEME_STORAGE_KEY } from "#/lib/site"

export default function ThemeToggle() {
	const [mounted, setMounted] = useState(false)
	const [isDark, setIsDark] = useState(false)

	useEffect(() => {
		setMounted(true)
		const stored = localStorage.getItem(THEME_STORAGE_KEY)
		const darkActive =
			stored === "dark" ||
			(stored === null &&
				window.matchMedia("(prefers-color-scheme: dark)").matches)
		setIsDark(darkActive)
		document.documentElement.classList.toggle("dark", darkActive)
	}, [])

	function apply(next: boolean) {
		setIsDark(next)
		localStorage.setItem(THEME_STORAGE_KEY, next ? "dark" : "light")
		document.documentElement.classList.toggle("dark", next)
	}

	// A fixed-size placeholder, so the header does not shift when the real
	// control mounts one frame later.
	if (!mounted) {
		return (
			<div className="h-8 w-8 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] opacity-40" />
		)
	}

	return (
		<Toggle
			pressed={isDark}
			onPressedChange={apply}
			aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
			title={isDark ? "Switch to light mode" : "Switch to dark mode"}
			className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[var(--radius)] border border-transparent text-[var(--text-muted)] transition-colors hover:border-[var(--border-color)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
		>
			{isDark ? (
				<Sun className="h-4 w-4 text-[var(--warn)]" />
			) : (
				<Moon className="h-4 w-4 text-[var(--info)]" />
			)}
		</Toggle>
	)
}
