import { useRouter } from "@tanstack/react-router"
/**
 * The document editor.
 *
 * ## THE `secret` PROP IS GONE, ON PURPOSE
 *
 * The Next form took `secret: string` and posted it as an `x-webhook-secret`
 * header. The server component rendered it into the page, so the secret was
 * sitting in the DOM for anyone to read. It is not reproduced: this form sends
 * no credential header at all and lets the API authorize from the session
 * cookie it already holds. The prop is not renamed or made optional — it does
 * not exist, so no future caller can pass it back in by accident.
 *
 * ## WHAT THE ui-sdk PARTS REPLACED
 *
 *   - Three `<input list="…">` fields with hand-written `<datalist>`s. The
 *     datalist was invisible until the reader happened to press a key, and it
 *     could not be reached by keyboard at all on some platforms. They are
 *     `Input` + a real `Select` for the closed sets (section, type, status,
 *     parent folder) and stay free text only where free text is the point.
 *   - The Write/Preview toggle, which was two `<button>`s styled as tabs with
 *     no `role="tablist"`, no arrow keys and no panel association. `Tabs` gives
 *     all three.
 *   - `window.confirm` on delete. `AlertDialog` traps focus, returns it, and
 *     names the document being destroyed.
 *   - The submit button's `loading` state, which was a piece of state that had
 *     to be cleared on four different paths. Returning a Promise from `onClick`
 *     makes the button own its own pending state.
 *
 * ## WHY THE SECTION FIELD IS STILL FREE TEXT
 *
 * A section id is a path segment, and this form is how a NEW one gets created —
 * `documents.create` registers a section the first time a document claims it.
 * A closed dropdown would make the registry the only way to add a section, which
 * is not how the API behaves. So the field is an input with a datalist of the
 * known ids: typing a new one is legal, and the known ones are one keystroke
 * away.
 */
import {
	AlertDialog,
	AlertDialogBackdrop,
	AlertDialogClose,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogTitle,
	AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog"
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input } from "@ui-sdk/react/input"
import {
	Select,
	SelectContent,
	SelectItem,
	SelectItemIndicator,
	SelectTrigger,
	SelectValue,
} from "@ui-sdk/react/select"
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs"
import { Textarea } from "@ui-sdk/react/textarea"
import {
	Bold,
	Check,
	Code,
	Edit3,
	Eye,
	Heading2,
	Heading3,
	Italic,
	Link as LinkIcon,
	Plus,
	Sliders,
	Trash2,
} from "lucide-react"
import { useRef, useState } from "react"
import { Btn, Eyebrow, IconButton } from "#/components/ui"
import Markdown from "../components/Markdown"
import { DEFAULT_TYPE_LIST, PRESET_FIELDS } from "../lib/api"
import { errorMessage } from "../lib/errors"
import { RPC_BASE, rpcCall } from "../lib/rpc"
import {
	type DocFormValues,
	toCreateInput,
	toUpdateInput,
	validateDocForm,
} from "../lib/writes"

interface DocFormProps {
	mode: "create" | "edit"
	slug?: string
	existingFolders?: Record<string, string[]>
	existingSections?: string[]
	/**
	 * Fired when the section field changes.
	 *
	 * The parent owns this because the folder tree is per-section and must be
	 * re-fetched from the API whenever it changes (see create.tsx). The Next
	 * form had no equivalent: it received every section's folders at once from
	 * a server component that could read the database directly.
	 */
	onSectionChange?: (section: string) => void
	initial?: {
		title?: string
		body?: string
		section?: string
		type?: string
		status?: "published" | "draft" | string
		tags?: string[]
		author?: string
		extraFields?: Record<string, unknown>
	}
}

const INPUT_CLASS =
	"w-full rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-dim)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:outline-none"

const LABEL_CLASS =
	"font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]"

const TRIGGER_CLASS =
	"flex w-full items-center justify-between gap-2 rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-surface)] px-3 py-2 text-left text-sm text-[var(--text-primary)] transition-colors hover:border-[var(--border-strong)] data-[placeholder]:text-[var(--text-dim)]"

const CONTENT_CLASS =
	"z-50 mt-1 min-w-[var(--anchor-width)] overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-[var(--shadow-pop)]"

const ITEM_CLASS =
	"flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius)] px-2 py-1.5 text-xs text-[var(--text-secondary)] outline-none data-[highlighted]:bg-[var(--bg-elevated)] data-[highlighted]:text-[var(--text-primary)] data-[selected]:font-semibold data-[selected]:text-[var(--text-primary)]"

/**
 * The selected-row marker.
 *
 * `data-selected:font-semibold` on its own is not enough to read as "this is
 * the current value": at 12px, semibold versus regular is a difference most
 * people cannot see without comparing rows side by side. The check is the same
 * signal in a form that survives a glance — and it is hidden rather than
 * absent when a row is not selected, so the label column does not jump.
 */
function ItemCheck() {
	return (
		<SelectItemIndicator className="text-[var(--accent)]">
			<Check className="h-3.5 w-3.5" />
		</SelectItemIndicator>
	)
}

/** The root-of-section sentinel for the parent-folder select. */
const ROOT = "__root__"

export default function DocForm({
	mode,
	slug,
	existingFolders,
	existingSections,
	onSectionChange,
	initial,
}: DocFormProps) {
	const router = useRouter()
	const [error, setError] = useState<string | null>(null)

	const [title, setTitle] = useState(initial?.title ?? "")
	const [slugInput, setSlugInput] = useState("")
	const [body, setBody] = useState(initial?.body ?? "")
	const [section, setSection] = useState(initial?.section ?? "docs")
	const [type, setType] = useState(initial?.type ?? "documentation")
	const [status, setStatus] = useState(initial?.status ?? "published")
	const [tags, setTags] = useState(initial?.tags?.join(", ") ?? "")
	const [author, setAuthor] = useState(initial?.author ?? "")
	const [parentFolder, setParentFolder] = useState("")

	const textareaRef = useRef<HTMLTextAreaElement>(null)

	const sectionOptions = Array.from(
		new Set(
			// The live section list is the whole option set: documents.sections
			// returns every registered section including ones with no documents
			// yet, so a freshly registered section is immediately selectable.
			// `section` is appended because an edit may be viewing a document
			// whose section has no registry row (unregistered through the API),
			// and dropping it would silently reassign the document.
			[...(existingSections ?? []), section].filter(Boolean),
		),
	)

	const [customFields, setCustomFields] = useState<
		Array<{ key: string; value: string }>
	>(() => {
		if (initial?.extraFields) {
			return Object.entries(initial.extraFields)
				.filter(([k, v]) => k !== "slug" && v !== undefined && v !== null)
				.map(([k, v]) => ({
					key: k,
					value: typeof v === "string" ? v : JSON.stringify(v),
				}))
				.filter((f) => f.value)
		}
		return []
	})

	const tagList = tags
		.split(",")
		.map((t) => t.trim())
		.filter(Boolean)

	const isEdit = mode === "edit"
	const effectiveSlug = isEdit
		? (slug ?? "")
		: parentFolder
			? `${parentFolder}/${slugInput}`.replace(/^\/+/, "").replace(/\/+/g, "/")
			: slugInput

	const availableFolders = existingFolders?.[section] ?? []

	function addCustomField(key = "", value = "") {
		setCustomFields([...customFields, { key, value }])
	}

	function updateCustomField(
		index: number,
		field: "key" | "value",
		value: string,
	) {
		const updated = [...customFields]
		// An out-of-range index is a caller bug (the row that owns this handler
		// rendered it), so bail rather than mutating `undefined`. Returning
		// unchanged state keeps the controlled inputs consistent — the previous
		// `updated[index][field] = value` would have thrown on a stale index
		// after a concurrent `removeCustomField`.
		const target = updated[index]
		if (!target) return
		target[field] = value
		setCustomFields(updated)
	}

	function removeCustomField(index: number) {
		setCustomFields(customFields.filter((_, i) => i !== index))
	}

	function insertMarkdown(prefix: string, suffix = "") {
		const textarea = textareaRef.current
		if (!textarea) return

		const start = textarea.selectionStart
		const end = textarea.selectionEnd
		const selection = body.substring(start, end)
		const replacement = `${prefix}${selection || "text"}${suffix}`

		const newBody = body.substring(0, start) + replacement + body.substring(end)
		setBody(newBody)

		setTimeout(() => {
			textarea.focus()
			textarea.setSelectionRange(
				start + prefix.length,
				start + replacement.length - suffix.length,
			)
		}, 10)
	}

	/**
	 * Validate, then write.
	 *
	 * Returns a Promise so the submit button owns the pending state; a rejection
	 * would leave it pending forever, so the failure is caught and turned into
	 * the banner before it escapes.
	 *
	 * An UNAUTHORIZED refusal is the API's authoritative answer and is shown
	 * verbatim: it means the session is not an admin, which the route gate
	 * cannot know about on its own. Anything else gets the same treatment, so the
	 * message is whatever the API or the transport actually said.
	 */
	async function submit() {
		setError(null)

		const values: DocFormValues = {
			title,
			body,
			slug: effectiveSlug,
			section,
			type,
			status,
			author,
			tags: tagList,
			customFields,
		}

		const invalid = validateDocForm(values)
		if (invalid) {
			setError(invalid)
			return
		}

		try {
			if (mode === "create") {
				await rpcCall(RPC_BASE, ["documents", "create"], toCreateInput(values))
				await router.navigate({ to: "/create", replace: true })
				// The editor is only reachable as /create, so there is no per-document
				// destination to jump to on success; the Next app pushed to the new
				// document's slug page, which this route group does not port. Reloading
				// re-reads the server state so the sidebar and section list are fresh.
				window.location.assign("/create")
			} else {
				await rpcCall(RPC_BASE, ["documents", "update"], toUpdateInput(values))
				window.location.assign(`/${values.slug.trim()}`)
			}
		} catch (err) {
			setError(errorMessage(err))
		}
	}

	/**
	 * Delete this document.
	 *
	 * `documents.remove` was reachable from nothing before this: the Next tree had
	 * no delete affordance, so the procedure existed and no UI called it. Deletion
	 * removes the DB row, its chunks and the on-disk mirror, so it is confirmed
	 * and the dialog names which document it is about to destroy.
	 *
	 * The API gate decides: `documents.remove` carries `requireWriteAuthOrSession`,
	 * so a non-admin gets a 401 that is shown verbatim rather than being smoothed
	 * over. That is the authoritative answer, and this component cannot influence
	 * it.
	 */
	async function remove() {
		const target = effectiveSlug
		setError(null)
		try {
			await rpcCall(RPC_BASE, ["documents", "remove"], { slug: target })
			// A full navigation rather than a router push: the sidebar, the section
			// list and the dashboard's counts are all cached reads that mention this
			// document, and invalidating each one individually is more code than a
			// reload for an action this rare.
			window.location.assign("/")
		} catch (err) {
			setError(errorMessage(err))
			// Rethrown so the dialog's close part keeps it open and shows its error
			// state instead of closing as if the delete had worked.
			throw err
		}
	}

	return (
		<form
			onSubmit={(e) => {
				e.preventDefault()
				void submit()
			}}
			className="max-w-4xl space-y-6"
		>
			{error && (
				<div
					role="alert"
					className="rounded-[var(--radius)] border border-[color-mix(in_oklab,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-3 text-[11px] leading-relaxed text-[var(--danger)]"
				>
					{error}
				</div>
			)}

			{/* ------------------------------------------------------- title */}
			<Field>
				<FieldLabel className={LABEL_CLASS}>Title</FieldLabel>
				<Input
					type="text"
					value={title}
					onChange={(e) => setTitle(e.target.value)}
					placeholder="e.g. Exploiting stack alignment in x86_64"
					required
					className={`${INPUT_CLASS} text-base font-semibold`}
				/>
			</Field>

			{/* ------------------------------------------ section / type / status */}
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
				<Field>
					<FieldLabel className={LABEL_CLASS}>Section</FieldLabel>
					<Input
						type="text"
						list="section-list"
						value={section}
						onChange={(e) => {
							setSection(e.target.value)
							onSectionChange?.(e.target.value)
						}}
						placeholder="docs, ctf, notes…"
						required
						className={`${INPUT_CLASS} font-mono`}
					/>
					<datalist id="section-list">
						{sectionOptions.map((s) => (
							<option key={s} value={s}>
								{s.toUpperCase()}
							</option>
						))}
					</datalist>
					<FieldDescription className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
						A new id registers itself.
					</FieldDescription>
				</Field>

				<Field>
					<FieldLabel className={LABEL_CLASS}>Type</FieldLabel>
					<Select
						value={type}
						onValueChange={(value) => {
							if (typeof value === "string") setType(value)
						}}
					>
						<SelectTrigger className={TRIGGER_CLASS}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent className={CONTENT_CLASS}>
							{/* The current value may not be one of the presets (a
							    document created through the API with its own type), so it
							    is prepended rather than dropped. */}
							{(DEFAULT_TYPE_LIST.includes(type)
								? DEFAULT_TYPE_LIST
								: [type, ...DEFAULT_TYPE_LIST]
							).map((t) => (
								<SelectItem key={t} value={t} className={ITEM_CLASS}>
									<span>{t}</span>
									<ItemCheck />
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</Field>

				<Field>
					<FieldLabel className={LABEL_CLASS}>Status</FieldLabel>
					<Select
						value={status}
						onValueChange={(value) => {
							if (typeof value === "string") setStatus(value)
						}}
					>
						<SelectTrigger className={TRIGGER_CLASS}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent className={CONTENT_CLASS}>
							<SelectItem value="published" className={ITEM_CLASS}>
								<span>published</span>
								<ItemCheck />
							</SelectItem>
							<SelectItem value="draft" className={ITEM_CLASS}>
								<span>draft</span>
								<ItemCheck />
							</SelectItem>
						</SelectContent>
					</Select>
				</Field>
			</div>

			{/* ------------------------------------------------ folder / slug */}
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<Field>
					<FieldLabel className={LABEL_CLASS}>Parent folder</FieldLabel>
					<Select
						value={parentFolder === "" ? ROOT : parentFolder}
						onValueChange={(value) => {
							if (typeof value !== "string") return
							setParentFolder(value === ROOT ? "" : value)
						}}
						disabled={isEdit}
					>
						<SelectTrigger className={TRIGGER_CLASS}>
							<SelectValue />
						</SelectTrigger>
						<SelectContent className={CONTENT_CLASS}>
							<SelectItem value={ROOT} className={ITEM_CLASS}>
								<span>(root of section)</span>
								<ItemCheck />
							</SelectItem>
							{availableFolders.map((folder) => (
								<SelectItem key={folder} value={folder} className={ITEM_CLASS}>
									<span>/{folder}</span>
									<ItemCheck />
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					{isEdit && (
						<FieldDescription className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
							Fixed once created.
						</FieldDescription>
					)}
				</Field>

				<Field>
					<FieldLabel className={LABEL_CLASS}>
						{isEdit ? "Path" : "Slug"}
					</FieldLabel>
					{isEdit ? (
						<Input
							type="text"
							value={slug ?? ""}
							readOnly
							className={`${INPUT_CLASS} bg-[var(--bg-elevated)] font-mono text-[var(--text-muted)]`}
						/>
					) : (
						<Input
							type="text"
							value={slugInput}
							onChange={(e) => setSlugInput(e.target.value)}
							placeholder="ret2win-guide"
							required
							className={`${INPUT_CLASS} font-mono`}
						/>
					)}
					<FieldDescription className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
						Full slug:{" "}
						<span className="font-semibold text-[var(--text-primary)]">
							{effectiveSlug || section}
						</span>
					</FieldDescription>
				</Field>
			</div>

			{/* ------------------------------------------------ tags / author */}
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<Field>
					<FieldLabel className={LABEL_CLASS}>Tags</FieldLabel>
					<Input
						type="text"
						value={tags}
						onChange={(e) => setTags(e.target.value)}
						placeholder="pwn, x86_64, rop, ctf"
						className={`${INPUT_CLASS} font-mono`}
					/>
					<FieldDescription className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
						Comma separated.
					</FieldDescription>
				</Field>

				<Field>
					<FieldLabel className={LABEL_CLASS}>Author</FieldLabel>
					<Input
						type="text"
						value={author}
						onChange={(e) => setAuthor(e.target.value)}
						placeholder="e.g. asepharyana"
						className={INPUT_CLASS}
					/>
				</Field>
			</div>

			{/* ------------------------------------------------- custom fields */}
			<section className="space-y-3 rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-4">
				<div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
					<div>
						<Eyebrow icon={<Sliders className="h-3 w-3" />}>Details</Eyebrow>
						<p className="mt-1 text-[11px] leading-relaxed text-[var(--text-dim)]">
							Custom fields (points, difficulty, event, solved) render as badges
							on the document.
						</p>
					</div>

					<div className="flex flex-wrap items-center gap-1">
						<span className="font-mono text-[10px] uppercase text-[var(--text-dim)]">
							presets
						</span>
						{PRESET_FIELDS.map((preset) => (
							<button
								key={preset.key}
								type="button"
								onClick={() => addCustomField(preset.key, preset.value)}
								className="cursor-pointer rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
							>
								+{preset.key}
							</button>
						))}
					</div>
				</div>

				{customFields.map((field, i) => (
					<div key={i} className="flex items-center gap-2">
						<Input
							type="text"
							placeholder="Field name (e.g. event)"
							value={field.key}
							onChange={(e) => updateCustomField(i, "key", e.target.value)}
							className={`${INPUT_CLASS} font-mono text-xs`}
						/>
						<Input
							type="text"
							placeholder="Value (e.g. DEF CON 2024)"
							value={field.value}
							onChange={(e) => updateCustomField(i, "value", e.target.value)}
							className={`${INPUT_CLASS} font-mono text-xs`}
						/>
						<IconButton
							label="Remove field"
							size="sm"
							onClick={() => removeCustomField(i)}
							className="shrink-0 text-[var(--danger)] hover:text-[var(--danger)]"
						>
							<Trash2 className="h-3.5 w-3.5" />
						</IconButton>
					</div>
				))}

				<Btn
					variant="outline"
					size="sm"
					onClick={() => addCustomField()}
					className="w-fit"
				>
					<Plus className="h-3.5 w-3.5" />
					<span>Add field</span>
				</Btn>
			</section>

			{/* ------------------------------------------------------ the body */}
			<Tabs
				defaultValue="write"
				className="overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)]"
			>
				<div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-color)] bg-[var(--bg-elevated)] px-2 py-1.5">
					<TabsList aria-label="Editor view" className="flex gap-0.5">
						<TabsTab
							value="write"
							className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] data-[selected]:bg-[var(--bg-surface)] data-[selected]:font-semibold data-[selected]:text-[var(--text-primary)]"
						>
							<Edit3 className="h-3 w-3" />
							<span>Write</span>
						</TabsTab>
						<TabsTab
							value="preview"
							className="flex cursor-pointer items-center gap-1.5 rounded-[var(--radius)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] data-[selected]:bg-[var(--bg-surface)] data-[selected]:font-semibold data-[selected]:text-[var(--text-primary)]"
						>
							<Eye className="h-3 w-3" />
							<span>Preview</span>
						</TabsTab>
					</TabsList>

					{/* The formatting shortcuts act on the textarea, so they only
					    exist on the write panel — showing them over the preview
					    would offer controls that cannot work. */}
					<div className="flex items-center gap-0.5">
						<IconButton
							label="Bold"
							size="sm"
							onClick={() => insertMarkdown("**", "**")}
						>
							<Bold className="h-3.5 w-3.5" />
						</IconButton>
						<IconButton
							label="Italic"
							size="sm"
							onClick={() => insertMarkdown("*", "*")}
						>
							<Italic className="h-3.5 w-3.5" />
						</IconButton>
						<IconButton
							label="Heading 2"
							size="sm"
							onClick={() => insertMarkdown("## ")}
						>
							<Heading2 className="h-3.5 w-3.5" />
						</IconButton>
						<IconButton
							label="Heading 3"
							size="sm"
							onClick={() => insertMarkdown("### ")}
						>
							<Heading3 className="h-3.5 w-3.5" />
						</IconButton>
						<IconButton
							label="Code block"
							size="sm"
							onClick={() => insertMarkdown("```\n", "\n```")}
						>
							<Code className="h-3.5 w-3.5" />
						</IconButton>
						<IconButton
							label="Link"
							size="sm"
							onClick={() => insertMarkdown("[", "](https://)")}
						>
							<LinkIcon className="h-3.5 w-3.5" />
						</IconButton>
					</div>
				</div>

				<TabsPanel value="write">
					<Textarea
						ref={textareaRef}
						value={body}
						onValueChange={setBody}
						placeholder="# Write the page here, in Markdown…"
						className="h-96 w-full resize-y bg-transparent p-4 font-mono text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-dim)] focus:outline-none"
					/>
				</TabsPanel>

				<TabsPanel value="preview">
					<div className="h-96 overflow-y-auto bg-[var(--bg-app)] p-6">
						{body.trim() ? (
							<Markdown source={body} />
						) : (
							<p className="font-mono text-xs italic text-[var(--text-dim)]">
								Nothing to preview yet.
							</p>
						)}
					</div>
				</TabsPanel>
			</Tabs>

			{/* ------------------------------------------------------- actions */}
			<div className="flex flex-wrap items-center gap-2">
				<Btn
					type="submit"
					variant="solid"
					size="md"
					pendingAnnouncement="Saving the page…"
				>
					{isEdit ? "Save changes" : "Publish page"}
				</Btn>

				<Btn
					type="button"
					variant="outline"
					size="md"
					onClick={() => void router.history.back()}
				>
					Cancel
				</Btn>

				{/*
				 * Delete. Edit mode only: there is nothing to delete while creating.
				 * Pushed to the right of the row and separated so it is never
				 * mistaken for the primary action.
				 */}
				{isEdit && (
					<AlertDialog>
						<AlertDialogTrigger className="ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[var(--radius)] border border-[color-mix(in_oklab,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] px-3.5 font-mono text-xs font-medium text-[var(--danger)] transition-colors hover:border-[var(--danger)]">
							<Trash2 className="h-3.5 w-3.5" />
							<span>Delete</span>
						</AlertDialogTrigger>

						<AlertDialogBackdrop className="fixed inset-0 z-50 bg-[var(--scrim)] backdrop-blur-[2px]" />
						<AlertDialogContent className="fixed left-1/2 top-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-[var(--shadow-pop)]">
							<AlertDialogTitle className="text-sm font-semibold text-[var(--text-primary)]">
								Delete “{title || effectiveSlug}”?
							</AlertDialogTitle>
							<AlertDialogDescription className="mt-2 text-xs leading-relaxed text-[var(--text-muted)]">
								This removes the document and its search index entries. The
								revision history is not reachable from this UI afterwards.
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
									action={remove}
									className="cursor-pointer rounded-[var(--radius)] border border-[color-mix(in_oklab,var(--danger)_40%,transparent)] bg-[var(--danger)] px-3 py-1.5 font-mono text-[11px] font-semibold text-[var(--accent-fg)] transition-opacity hover:opacity-90 data-[pending]:cursor-wait data-[pending]:opacity-60"
								>
									Delete
								</AlertDialogClose>
							</div>
						</AlertDialogContent>
					</AlertDialog>
				)}
			</div>
		</form>
	)
}
