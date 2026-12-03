/**
 * Markdown rendering.
 *
 * ## THE CALLOUT PALETTE IS THE THEME'S, NOT TAILWIND'S
 *
 * This file used to map `[!NOTE]` to indigo, `[!TIP]` to emerald, `[!IMPORTANT]`
 * to violet, `[!WARNING]` to amber and `[!CAUTION]` to rose — five hues from
 * Tailwind's palette, none of which existed anywhere else in the app. A page
 * with one of each read as five unrelated colour families on a warm-paper
 * background. They now map onto the theme's own signal tokens (`--info`, `--ok`,
 * `--warn`, `--danger`, and `--text-muted` for a plain note), which are the same
 * five colours the queue badge, the error panel and the difficulty chips speak
 * in. Two of them are the same hue on purpose: `--info` is the accent's blue and
 * `--warn` the copper, so a page of callouts stays inside the palette.
 *
 * ## WHY THE TRAFFIC LIGHTS ARE GONE
 *
 * The code-block header had three coloured dots imitating a macOS window
 * chrome. They carried no information — no window can be closed — and they were
 * the only saturated colour on an otherwise monochrome page. The language label
 * and the copy button are what the header is for; they now sit on the left and
 * right of it with nothing between them.
 *
 * ## WHY `PreBlock` STILL OWNS THE COPY BUTTON
 *
 * The copy target is the `<pre>`'s text, which only exists as rendered children.
 * A button placed by a plugin would have to re-derive it from the source AST,
 * which is a second parser for a one-line feature. The `pre` component override
 * receives the highlighted children, so `extractText` is enough.
 */
import {
	AlertTriangle,
	Check,
	Copy,
	Flame,
	Info,
	Lightbulb,
	ShieldAlert,
} from "lucide-react"
import React, { useState } from "react"
import ReactMarkdown from "react-markdown"
import rehypeHighlight from "rehype-highlight"
import rehypeSlug from "rehype-slug"
import remarkGfm from "remark-gfm"

function extractText(node: React.ReactNode): string {
	if (node === null || node === undefined || typeof node === "boolean") {
		return ""
	}
	if (typeof node === "string" || typeof node === "number") {
		return String(node)
	}
	if (Array.isArray(node)) {
		return node.map(extractText).join("")
	}
	if (React.isValidElement(node)) {
		return extractText((node.props as { children?: React.ReactNode })?.children)
	}
	return ""
}

/**
 * Remove the `[!WARNING]`-style marker from the rendered blockquote body.
 *
 * Detecting the callout is a text match on the whole blockquote, but detection
 * alone leaves the marker sitting at the top of the body — so the reader saw
 * "Warning" as the callout's own heading AND a literal `[!WARNING]` as the
 * first line of prose. Markdown has no syntax for admonitions, so the marker is
 * text in the document, and text in the document is what gets rendered.
 *
 * The marker is at the start of the FIRST text node in document order, which is
 * why this walks depth-first and stops after the first replacement instead of
 * rewriting every string in the subtree.
 */
function stripCalloutMarker(
	node: React.ReactNode,
	done = { hit: false },
): React.ReactNode {
	if (
		done.hit ||
		node === null ||
		node === undefined ||
		typeof node === "boolean"
	) {
		return node
	}
	if (typeof node === "string") {
		if (!/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i.test(node)) {
			return node
		}
		done.hit = true
		// `\s*` on both sides: the marker is followed by a newline, and leaving
		// that newline behind renders as a leading blank line inside the callout.
		return node.replace(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*/i, "")
	}
	if (Array.isArray(node)) {
		return node.map((child) => stripCalloutMarker(child, done))
	}
	if (React.isValidElement(node)) {
		const props = node.props as { children?: React.ReactNode }
		if (props.children === undefined) return node
		return React.cloneElement(
			node as React.ReactElement<{ children?: React.ReactNode }>,
			{
				children: stripCalloutMarker(props.children, done),
			},
		)
	}
	return node
}

function PreBlock({
	children,
	...props
}: React.HTMLAttributes<HTMLPreElement>) {
	const [copied, setCopied] = useState(false)
	const textContent = extractText(children).replace(/\n$/, "")

	let language = "text"
	if (React.isValidElement(children)) {
		const className =
			(children.props as { className?: string })?.className || ""
		const match = /language-(\w+)/.exec(className)
		// The capture group is mandatory, so the `?? "text"` is unreachable
		// fallback for `noUncheckedIndexedAccess` — a `Pre` whose className
		// lacks the token keeps the default label, exactly as before.
		language = match?.[1] ?? "text"
	}

	/**
	 * Write to the clipboard, then report.
	 *
	 * Awaited rather than fire-and-forget: on an insecure origin `writeText`
	 * rejects, and a button that says "Copied" for a copy that never happened is
	 * worse than one that says nothing.
	 */
	async function handleCopy() {
		try {
			await navigator.clipboard.writeText(textContent)
			setCopied(true)
			setTimeout(() => setCopied(false), 2000)
		} catch {
			setCopied(false)
		}
	}

	return (
		<div className="code-block-wrapper group relative my-6 rounded-[var(--radius-lg)] border border-[var(--border-code)] bg-[var(--code-block-bg)] print:my-2 print:rounded print:border-slate-300 print:bg-slate-50">
			<div className="code-block-header flex select-none items-center justify-between border-b border-[var(--border-code)] bg-[var(--code-header-bg)] px-3 py-1.5 print:border-slate-300 print:bg-slate-100 print:px-2.5 print:py-0.5">
				<span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-primary)] print:text-[7pt] print:text-slate-700">
					{language}
				</span>

				<button
					onClick={() => void handleCopy()}
					type="button"
					aria-label="Copy code to clipboard"
					className="no-print flex cursor-pointer items-center gap-1 rounded-[var(--radius)] border border-transparent px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-dim)] transition-colors hover:border-[var(--border-code)] hover:bg-[var(--code-button-hover-bg)] hover:text-[var(--text-primary)]"
				>
					{copied ? (
						<>
							<Check className="h-3 w-3 text-[var(--ok)]" />
							<span className="text-[var(--ok)]">copied</span>
						</>
					) : (
						<>
							<Copy className="h-3 w-3" />
							<span>copy</span>
						</>
					)}
				</button>
			</div>

			<pre
				className="!m-0 overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-[var(--pre-text)] print:p-2 print:text-[7.5pt] print:leading-snug print:text-slate-900"
				{...props}
			>
				{children}
			</pre>
		</div>
	)
}

/**
 * The five callout kinds.
 *
 * The colour comes from the `callout-*` classes in theme.css, not from inline
 * styles, for two reasons: those rules already exist and are what the print
 * stylesheet hooks (`.callout { break-inside: avoid }`), and keeping the hues in
 * CSS is what lets the same five tokens be reused by the queue badge, the error
 * panel and the difficulty chips.
 *
 * `note` uses `--text-muted` rather than a signal colour: a note is the absence
 * of a signal, and giving it a hue would put it on the same footing as a warning.
 */
const CALLOUTS = {
	NOTE: { Icon: Info, title: "Note", tone: "callout-note" },
	TIP: { Icon: Lightbulb, title: "Tip", tone: "callout-tip" },
	IMPORTANT: { Icon: Flame, title: "Important", tone: "callout-important" },
	WARNING: { Icon: AlertTriangle, title: "Warning", tone: "callout-warning" },
	CAUTION: { Icon: ShieldAlert, title: "Caution", tone: "callout-caution" },
} as const

type CalloutKind = keyof typeof CALLOUTS

export default function Markdown({ source }: { source: string }) {
	return (
		<div
			className="prose max-w-none
      prose-headings:font-bold prose-headings:tracking-tight prose-headings:text-[var(--text-primary)]
      prose-h1:mb-6 prose-h1:mt-8 prose-h1:border-b prose-h1:border-[var(--border-color)] prose-h1:pb-3 prose-h1:text-2xl sm:prose-h1:text-3xl print:prose-h1:mb-1 print:prose-h1:mt-2 print:prose-h1:pb-0.5 print:prose-h1:text-[13pt]
      prose-h2:mb-4 prose-h2:mt-8 prose-h2:border-b prose-h2:border-[var(--border-subtle)] prose-h2:pb-2 prose-h2:text-xl sm:prose-h2:text-2xl print:prose-h2:mb-1 print:prose-h2:mt-2 print:prose-h2:pb-0.5 print:prose-h2:text-[10.5pt]
      prose-h3:mb-3 prose-h3:mt-6 prose-h3:text-lg print:prose-h3:mb-0.5 print:prose-h3:mt-1.5 print:prose-h3:text-[9.5pt]
      prose-p:mb-4 prose-p:leading-relaxed prose-p:text-[var(--text-secondary)] print:prose-p:mb-1.5 print:prose-p:leading-snug print:prose-p:text-[8.5pt]
      prose-a:font-medium prose-a:text-[var(--accent)] prose-a:no-underline hover:prose-a:text-[var(--accent-hover)] hover:prose-a:underline
      prose-ul:my-4 prose-ul:text-[var(--text-secondary)] prose-li:my-1.5 print:prose-li:my-0.5 print:prose-ul:my-1
      prose-ol:my-4 prose-ol:text-[var(--text-secondary)] print:prose-ol:my-1
      prose-strong:font-semibold prose-strong:text-[var(--text-primary)]
      prose-hr:my-8 prose-hr:border-[var(--border-color)] print:prose-hr:my-2"
		>
			<ReactMarkdown
				remarkPlugins={[remarkGfm]}
				rehypePlugins={[rehypeSlug, rehypeHighlight]}
				components={{
					pre: PreBlock,
					code: ({
						children,
						className,
						...props
					}: React.HTMLAttributes<HTMLElement>) => {
						if (
							className?.includes("hljs") ||
							className?.includes("language-")
						) {
							return (
								<code className={className} {...props}>
									{children}
								</code>
							)
						}
						return (
							<code
								className="rounded-[var(--radius)] border border-[var(--code-inline-border)] bg-[var(--code-inline-bg)] px-1 py-px font-mono text-[0.875em] font-medium text-[var(--code-inline-text)] print:rounded-none print:border-slate-200 print:bg-slate-100 print:text-[7.5pt] print:text-slate-900"
								{...props}
							>
								{children}
							</code>
						)
					},
					table: ({ node, ...props }) => (
						<div className="my-6 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border-color)] print:my-1.5 print:rounded-none print:border-slate-300">
							<table className="w-full border-collapse" {...props} />
						</div>
					),
					blockquote: ({ children }) => {
						const rawText = extractText(children).trim()
						const alertMatch = rawText.match(
							/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/i,
						)

						if (alertMatch) {
							// The group is mandatory in the alternation, so `?? "NOTE"`
							// is unreachable and only narrows away
							// `noUncheckedIndexedAccess`.
							const kind = (
								alertMatch[1] ?? "NOTE"
							).toUpperCase() as CalloutKind
							const { Icon, title, tone } = CALLOUTS[kind]

							return (
								<div
									className={`callout ${tone} my-5 rounded-r-[var(--radius-lg)] border border-[var(--border-color)] p-4 print:my-1.5 print:rounded print:p-2`}
								>
									<div className="mb-1.5 flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-primary)] print:mb-0.5 print:text-[7.5pt]">
										<Icon className="h-3.5 w-3.5 print:h-3 print:w-3" />
										<span>{title}</span>
									</div>
									<div className="text-xs leading-relaxed text-[var(--text-secondary)] [&>p]:mb-1 [&>p:last-child]:mb-0 sm:text-sm print:text-[8pt] print:text-slate-900 print:[&>p]:mb-0.5">
										{stripCalloutMarker(children)}
									</div>
								</div>
							)
						}

						return (
							<blockquote className="my-5 rounded-r-[var(--radius-lg)] border-l-[3px] border-[var(--brand)] bg-[var(--bg-elevated)] py-2.5 pl-4 text-[var(--text-secondary)] not-italic print:my-1.5 print:rounded-none print:border-slate-500 print:bg-slate-50 print:py-1 print:pl-2.5 print:text-[8pt] print:text-slate-900">
								{children}
							</blockquote>
						)
					},
				}}
			>
				{source}
			</ReactMarkdown>
		</div>
	)
}
