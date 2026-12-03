import GithubSlugger from "github-slugger"
/**
 * The on-this-page outline, with scroll spy.
 *
 * ## WHY THE HEADINGS ARE PARSED FROM THE SOURCE AND NOT QUERIED FROM THE DOM
 *
 * The rendered markdown gets its ids from `rehype-slug` + `github-slugger` (see
 * components/Markdown.tsx). Parsing the source with the SAME slugger is what
 * makes the anchor ids match — reading `h2, h3` out of the DOM afterwards would
 * work too, but it would have to run after the body's render commits, so the
 * outline would appear one frame late and then re-order itself.
 *
 * ## WHY THE SCROLL IS DONE BY HAND
 *
 * The sticky header is 56px tall, so `scrollIntoView` puts the heading UNDER the
 * header. The manual offset is the whole reason this handler exists rather than
 * a plain `href="#id"` — and `history.pushState` keeps the URL shareable
 * without triggering the router's own scroll restoration.
 */
import { AlignLeft, ArrowUp } from "lucide-react"
import { useEffect, useState } from "react"
import { Eyebrow } from "#/components/ui"

interface TOCEntry {
	id: string
	text: string
	level: number
}

/** How much of the viewport the sticky header occupies. */
const HEADER_OFFSET = 80

export default function TOC({ source }: { source: string }) {
	const [toc, setToc] = useState<TOCEntry[]>([])
	const [activeId, setActiveId] = useState<string>("")

	useEffect(() => {
		const slugger = new GithubSlugger()
		const entries: TOCEntry[] = []
		for (const line of source.split("\n")) {
			const m = line.match(/^(#{2,3})\s+(.+?)\s*#*\s*$/)
			if (!m) continue
			// Both capture groups are mandatory in the pattern, so neither default
			// is reachable — they exist only to satisfy `noUncheckedIndexedAccess`,
			// which types every group as `string | undefined` no matter what the
			// regex guarantees.
			const [, hashes = "", raw = ""] = m
			const text = raw.trim()
			entries.push({ id: slugger.slug(text), text, level: hashes.length })
		}
		setToc(entries)
	}, [source])

	// Scroll spy. IntersectionObserver rather than a scroll listener: the browser
	// does the work off the main thread, and there is no rAF loop to leak.
	useEffect(() => {
		if (toc.length === 0) return

		const headingElements = toc
			.map((entry) => document.getElementById(entry.id))
			.filter((el): el is HTMLElement => el !== null)

		const observer = new IntersectionObserver(
			(entries) => {
				for (const entry of entries) {
					if (entry.isIntersecting) {
						setActiveId(entry.target.id)
						break
					}
				}
			},
			{ rootMargin: "-80px 0% -60% 0%", threshold: 0.1 },
		)

		headingElements.forEach((el) => {
			observer.observe(el)
		})
		return () => observer.disconnect()
	}, [toc])

	if (toc.length === 0) return null

	function jumpTo(id: string) {
		const target = document.getElementById(id)
		if (!target) return
		const top =
			target.getBoundingClientRect().top + window.scrollY - HEADER_OFFSET
		window.scrollTo({ top, behavior: "smooth" })
		setActiveId(id)
		history.pushState(null, "", `#${id}`)
	}

	return (
		<nav aria-label="On this page" className="space-y-3">
			<div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
				<Eyebrow icon={<AlignLeft className="h-3 w-3" />}>On this page</Eyebrow>
				<button
					onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
					type="button"
					className="flex cursor-pointer items-center gap-0.5 font-mono text-[10px] text-[var(--text-dim)] transition-colors hover:text-[var(--text-primary)]"
					title="Scroll to top"
				>
					<ArrowUp className="h-3 w-3" />
					<span>Top</span>
				</button>
			</div>

			{/*
			 * A hairline spine with the active item marked by a copper tick on the
			 * left edge. The marker is drawn with a border rather than a background
			 * so the row does not shift when it becomes active.
			 */}
			<ul className="space-y-px border-l border-[var(--border-color)]">
				{toc.map((entry) => {
					const isActive = activeId === entry.id
					return (
						<li key={entry.id}>
							<a
								href={`#${entry.id}`}
								onClick={(e) => {
									e.preventDefault()
									jumpTo(entry.id)
								}}
								className={[
									"-ml-px block truncate border-l py-1 pl-3 text-[11px] leading-snug transition-colors",
									entry.level === 3 ? "pl-6" : "",
									isActive
										? "border-[var(--accent)] font-semibold text-[var(--text-primary)]"
										: "border-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
								].join(" ")}
								title={entry.text}
							>
								{entry.text}
							</a>
						</li>
					)
				})}
			</ul>
		</nav>
	)
}
