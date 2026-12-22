import { Loader2, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { AppHeader } from '../components/layout/AppHeader'
import { SlingButton } from '../components/ui/SlingButton'
import { useToast } from '../components/ui/useToast'
import { useAuth } from '../context/useAuth'
import { ApiError } from '../lib/api'
import { DEMO_MATCH_ID } from '../lib/config'

const signupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name is too long'),
  email: z.string().trim().pipe(z.email('Enter a valid email address')),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

export function SignupPage() {
  const { signup } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const from =
    (location.state as { from?: string } | null)?.from ||
    `/matches/${DEMO_MATCH_ID}`

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const performSignup = async () => {
    setError(null)

    const parsed = signupSchema.safeParse({ name, email, password })
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid input')
      return
    }

    setSubmitting(true)
    try {
      const user = await signup(
        parsed.data.name,
        parsed.data.email,
        parsed.data.password,
      )
      showToast(`Welcome, ${user.name}! Ready to predict.`, 'success')
      void navigate(from, { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message)
      } else {
        setError('Could not create account. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    await performSignup()
  }

  return (
    <div className="min-h-dvh">
      <AppHeader />

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-12">
        <div className="rounded-2xl border border-[#24324d] bg-[#111a2e] p-6 shadow-2xl shadow-black/40 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-bold text-white">Create account</h1>
              <p className="text-xs text-slate-400">
                Predict overs, climb the leaderboard &amp; chat live
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div>
              <label
                htmlFor="signup-name"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Display name
              </label>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Rohit Fan"
                className="h-11 w-full rounded-xl border border-[#24324d] bg-[#0b1120] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
            </div>

            <div>
              <label
                htmlFor="signup-email"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Email
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="h-11 w-full rounded-xl border border-[#24324d] bg-[#0b1120] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
            </div>

            <div>
              <label
                htmlFor="signup-password"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Password
              </label>
              <input
                id="signup-password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="h-11 w-full rounded-xl border border-[#24324d] bg-[#0b1120] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25"
              />
            </div>

            {error ? (
              <div
                role="alert"
                className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200"
              >
                {error}
              </div>
            ) : null}

            <button type="submit" className="sr-only">
              Sign up
            </button>
            <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#24324d] bg-[#0b1120]/70 px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-white">
                  {submitting ? 'Creating account…' : 'Create your fan pass'}
                </p>
                <p className="text-[11px] text-slate-400">
                  Pull &amp; release or tap the sling button
                </p>
              </div>
              {submitting ? (
                <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
              ) : (
                <SlingButton
                  onSend={() => performSignup()}
                  disabled={submitting || !name.trim() || !email.trim() || !password}
                  padColor="#f5f5f5"
                  iconColor="#18181b"
                  accentColor="#34d399"
                  wellColor="#27272a"
                  bandColor="#52525b"
                  size={56}
                  strokeWidth={3}
                  armAt={48}
                  maxPull={160}
                  launchSpeed={2600}
                  recoil={0.2}
                  flight={120}
                  particles={14}
                  spread={60}
                  axis="any"
                  tapSends
                  ariaLabel="Sign up (tap or pull to launch)"
                />
              )}
            </div>
          </form>

          <p className="mt-6 text-center text-xs text-slate-400">
            Already have an account?{' '}
            <Link
              to="/login"
              state={{ from }}
              className="font-semibold text-emerald-400 hover:text-emerald-300"
            >
              Log in
            </Link>
          </p>
        </div>
      </main>
    </div>
  )
}
