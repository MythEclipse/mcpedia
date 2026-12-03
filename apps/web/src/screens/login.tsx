import { useNavigate } from "@tanstack/react-router"
/**
 * Sign in / sign up.
 *
 * ## WHAT CHANGED FROM THE HAND-ROLLED FORM
 *
 * The markup was three `<input>`s each wrapped in its own `<label htmlFor>` with
 * a lucide icon absolutely positioned over the field. That worked, but the
 * label/description/error association was maintained by hand at every field, and
 * the icon sat on top of the input's text with no padding reserved for it.
 * `Field` + `InputGroup` from @ui-sdk wire `id`, `for` and `aria-describedby`
 * themselves and put the adornment in the flow, so the text starts after the
 * glyph instead of under it.
 *
 * ## WHY THE SUBMIT IS A `Button` WITH A PENDING PROMISE
 *
 * `onClick` returning a Promise puts the button into its own pending state —
 * `data-pending`, `aria-busy`, `aria-disabled`, and a second press is ignored.
 * The `loading` state this file used to keep was re-implementing exactly that,
 * with the extra risk of forgetting to clear it on one of the error paths.
 *
 * ## WHY THE NAVIGATION AFTER SUCCESS IS A FULL LOAD
 *
 * `/create`'s `beforeLoad` asks `auth.me`, and a client-side transition would
 * run it against a client cache that has not yet learned about the session —
 * bouncing straight back to /login. Reloading makes the server the first to see
 * the new cookie. That is why `window.location.assign` stays.
 */
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field"
import { Input, InputGroup } from "@ui-sdk/react/input"
import { ArrowLeft, Eye, EyeOff, Key, Lock, Mail, User } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { Btn } from "#/components/ui"
import { signIn, signUp } from "../lib/auth-client"

const FIELD_CLASS =
	"w-full rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] py-2.5 pl-9 pr-3 font-mono text-sm text-[var(--text-primary)] placeholder:text-[var(--text-dim)] transition-colors hover:border-[var(--border-strong)] focus:border-[var(--accent)] focus:outline-none"

const LABEL_CLASS =
	"font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]"

const ADORNMENT_CLASS =
	"pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-dim)]"

export default function LoginPage() {
	const navigate = useNavigate()
	const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in")
	const [email, setEmail] = useState("")
	const [password, setPassword] = useState("")
	const [name, setName] = useState("")
	const [showPassword, setShowPassword] = useState(false)
	const [error, setError] = useState<string | null>(null)
	const emailRef = useRef<HTMLInputElement>(null)

	// The email field is the one that matters on sign-in, so it takes focus.
	// Done in an effect rather than with React's `autoFocus` attribute: the
	// attribute only applies at mount, and the sign-up/sign-in toggle keeps
	// this component mounted, so it would never re-apply after a mode switch.
	useEffect(() => {
		if (mode === "sign-in") emailRef.current?.focus()
	}, [mode])

	/**
	 * Runs the credential exchange.
	 *
	 * Returns a Promise rather than setting a flag, so the button's own pending
	 * state is the only loading state in this component. A rejection here would
	 * leave the button pending forever, so the failure is caught and converted
	 * into the error banner before it can escape.
	 */
	async function submit() {
		setError(null)
		const result =
			mode === "sign-in"
				? await signIn(email, password)
				: await signUp(email, password, name)

		if (!result.ok) {
			setError(result.error)
			return
		}

		window.location.assign("/create")
	}

	return (
		<div className="flex min-h-[70vh] items-center justify-center">
			<div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-color)] bg-[var(--bg-surface)] p-6 sm:p-7">
				<div className="mb-6">
					<span className="mb-3 flex h-9 w-9 items-center justify-center rounded-[var(--radius)] border border-[var(--border-color)] bg-[var(--bg-elevated)] text-[var(--text-primary)]">
						<Lock className="h-4 w-4" />
					</span>
					<h1 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
						{mode === "sign-in" ? "Sign in" : "Create account"}
					</h1>
					<p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
						{mode === "sign-in"
							? "Authorize document changes on this wiki."
							: "The first account created becomes the administrator."}
					</p>
				</div>

				{error && (
					<div
						role="alert"
						className="mb-5 rounded-[var(--radius)] border border-[color-mix(in_oklab,var(--danger)_35%,transparent)] bg-[var(--danger-soft)] p-2.5 text-[11px] leading-relaxed text-[var(--danger)]"
					>
						{error}
					</div>
				)}

				<form
					onSubmit={(e) => {
						e.preventDefault()
						void submit()
					}}
					className="space-y-4"
				>
					{mode === "sign-up" && (
						<Field>
							<FieldLabel className={LABEL_CLASS}>Name</FieldLabel>
							<div className="relative">
								<InputGroup>
									<Input
										type="text"
										value={name}
										onChange={(e) => setName(e.target.value)}
										placeholder="Ada Lovelace"
										autoComplete="name"
										className={FIELD_CLASS}
									/>
								</InputGroup>
								<User className={ADORNMENT_CLASS} />
							</div>
						</Field>
					)}

					<Field>
						<FieldLabel className={LABEL_CLASS}>Email</FieldLabel>
						<div className="relative">
							<InputGroup>
								<Input
									ref={emailRef}
									type="email"
									value={email}
									onChange={(e) => setEmail(e.target.value)}
									placeholder="admin@example.com"
									autoComplete="email"
									required
									className={FIELD_CLASS}
								/>
							</InputGroup>
							<Mail className={ADORNMENT_CLASS} />
						</div>
					</Field>

					<Field>
						<FieldLabel className={LABEL_CLASS}>Password</FieldLabel>
						<div className="relative">
							<InputGroup>
								<Input
									type={showPassword ? "text" : "password"}
									value={password}
									onChange={(e) => setPassword(e.target.value)}
									placeholder={
										mode === "sign-up"
											? "At least 12 characters"
											: "••••••••••••"
									}
									autoComplete={
										mode === "sign-in" ? "current-password" : "new-password"
									}
									required
									// Matches better-auth's emailAndPassword.minPasswordLength
									// in app/lib/auth-server.ts, so a too-short password is
									// caught before it is sent.
									minLength={mode === "sign-up" ? 12 : undefined}
									className={`${FIELD_CLASS} pr-10`}
								/>
							</InputGroup>
							<Key className={ADORNMENT_CLASS} />
							<button
								type="button"
								onClick={() => setShowPassword(!showPassword)}
								className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-[var(--radius)] p-1 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
								aria-label={showPassword ? "Hide password" : "Show password"}
							>
								{showPassword ? (
									<EyeOff className="h-3.5 w-3.5" />
								) : (
									<Eye className="h-3.5 w-3.5" />
								)}
							</button>
						</div>
						{mode === "sign-up" && (
							<FieldDescription className="mt-1 font-mono text-[10px] text-[var(--text-dim)]">
								Twelve characters minimum.
							</FieldDescription>
						)}
					</Field>

					<Btn
						type="submit"
						variant="solid"
						size="md"
						className="w-full"
						pendingAnnouncement="Signing in…"
					>
						{mode === "sign-in" ? "Sign in" : "Create account"}
					</Btn>
				</form>

				<button
					type="button"
					onClick={() => {
						setMode(mode === "sign-in" ? "sign-up" : "sign-in")
						setError(null)
					}}
					className="mt-4 w-full cursor-pointer font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
				>
					{mode === "sign-in"
						? "No account yet? Create one"
						: "Already have an account? Sign in"}
				</button>

				<div className="mt-6 flex items-center justify-between border-t border-[var(--border-color)] pt-4">
					<button
						type="button"
						onClick={() => void navigate({ to: "/" })}
						className="flex cursor-pointer items-center gap-1 font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
					>
						<ArrowLeft className="h-3 w-3" />
						<span>Back</span>
					</button>
					<span className="font-mono text-[10px] text-[var(--text-dim)]">
						session cookie
					</span>
				</div>
			</div>
		</div>
	)
}
