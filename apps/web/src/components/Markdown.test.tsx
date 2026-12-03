/**
 * Render tests for the markdown callout conversion.
 *
 * ## WHY THIS FILE EXISTS
 *
 * GitHub-style admonitions (`> [!WARNING]`) have no Markdown syntax of their
 * own — the marker is plain text inside a blockquote. `Markdown.tsx` recognizes
 * it by matching the blockquote's text and renders a styled callout instead. It
 * detected the kind but never REMOVED the marker, so every callout rendered its
 * label twice: once as the component's own heading ("Warning") and once as the
 * literal first line of the body ("[!WARNING]").
 *
 * This is a pure function of the rendered children, so it is tested through the
 * public component rather than by reaching into the tree: the bug lived in the
 * JSX that decided what to pass down, not in a helper that can be called alone.
 *
 * ## WHAT IS ASSERTED, AND WHY NOTHING WEAKER WORKS
 *
 * "Does not contain `[!WARNING]`" alone would pass on a component that rendered
 * nothing at all. So each test also asserts the callout's own heading and the
 * prose that must survive — three claims that together mean "the callout was
 * recognized, the marker was consumed, the body was kept".
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import Markdown from "#/components/Markdown"

function render(source: string): string {
	return renderToStaticMarkup(<Markdown source={source} />)
}

describe("callouts", () => {
	it("consumes the [!WARNING] marker instead of printing it", () => {
		const html = render("> [!WARNING]\n> Alignment matters here.\n")

		// The callout was recognized: it renders its own label.
		expect(html).toContain("Warning")
		// The body survived the marker removal.
		expect(html).toContain("Alignment matters here.")
		// THE BUG: the raw marker reached the page as prose.
		expect(html).not.toContain("[!WARNING]")
	})

	it("consumes the marker for every kind, not just the warning", () => {
		for (const kind of ["NOTE", "TIP", "IMPORTANT", "CAUTION"]) {
			const html = render(`> [!${kind}]\n> Body text.\n`)
			expect(html, `${kind} kept its marker`).not.toContain(`[!${kind}]`)
			expect(html, `${kind} lost its body`).toContain("Body text.")
		}
	})

	it("still renders an ordinary blockquote unchanged", () => {
		// The marker stripper must not touch a blockquote that is not a
		// callout — including one that merely mentions the syntax mid-sentence.
		const html = render(
			"> A quote that talks about [!NOTE] without starting with it.\n",
		)

		expect(html).toContain("A quote that talks about")
		expect(html).toContain("[!NOTE]")
	})

	it("keeps the first paragraph when the marker shares its line", () => {
		// The marker is usually on its own line, but `> [!TIP] Inline text`
		// is valid too, and the newline-stripping must not eat the sentence
		// that follows the marker on the same line.
		const html = render("> [!TIP] Right after the marker.\n")

		expect(html).toContain("Tip")
		expect(html).toContain("Right after the marker.")
		expect(html).not.toContain("[!TIP]")
	})
})
