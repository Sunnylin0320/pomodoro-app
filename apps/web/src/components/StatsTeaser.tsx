type StatsTeaserProps = {
  onLogIn: () => void
}

// Shown in place of the stats when nobody is logged in, so visitors know what an account adds.
export function StatsTeaser({ onLogIn }: StatsTeaserProps) {
  return (
    <section aria-labelledby="teaser-heading" className="w-full max-w-sm rounded-2xl bg-white/60 px-5 py-4">
      <h2 id="teaser-heading" className="font-semibold text-slate-800">
        <span aria-hidden="true">📊 </span>Your stats
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Log in to see your focus time for the last 7 or 30 days, and get a weekly review written by AI.
      </p>
      <button
        type="button"
        onClick={onLogIn}
        className="mt-3 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        Log in
      </button>
    </section>
  )
}
