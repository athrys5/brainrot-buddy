import { useEffect, useState } from 'react'
import { settingsApi, type AppSettings } from '../lib/api'

type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'saved' }
  | { kind: 'error'; message: string }

type WipeStatus =
  | { kind: 'idle' }
  | { kind: 'confirming' }
  | { kind: 'wiping' }
  | { kind: 'done'; deleted: number }
  | { kind: 'error'; message: string }

export function SettingsPage() {
  const [initial, setInitial] = useState<AppSettings | null>(null)
  const [seconds, setSeconds] = useState<string>('')
  const [timezone, setTimezone] = useState<string>('')
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: 'idle' })
  const [wipeStatus, setWipeStatus] = useState<WipeStatus>({ kind: 'idle' })
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    settingsApi
      .get()
      .then((s) => {
        setInitial(s)
        setSeconds(String(s.secondsPerReel))
        setTimezone(s.timezone)
      })
      .catch((e) => setLoadError(e instanceof Error ? e.message : String(e)))
  }, [])

  const dirty =
    initial !== null &&
    (Number(seconds) !== initial.secondsPerReel || timezone !== initial.timezone)

  async function handleSave() {
    const parsed = Number(seconds)
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setSaveStatus({ kind: 'error', message: 'Seconds per reel must be a positive number' })
      return
    }
    setSaveStatus({ kind: 'saving' })
    try {
      const updated = await settingsApi.update({
        secondsPerReel: parsed,
        timezone: timezone.trim(),
      })
      setInitial(updated)
      setSeconds(String(updated.secondsPerReel))
      setTimezone(updated.timezone)
      setSaveStatus({ kind: 'saved' })
    } catch (e) {
      setSaveStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  async function handleWipe() {
    setWipeStatus({ kind: 'wiping' })
    try {
      const result = await settingsApi.wipe()
      setWipeStatus({ kind: 'done', deleted: result.deleted })
    } catch (e) {
      setWipeStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  if (loadError) {
    return (
      <div className="rounded-md bg-red-950 border border-red-800 p-4 text-sm text-red-300">
        {loadError}
      </div>
    )
  }

  if (!initial) {
    return <div className="text-gray-500">Loading…</div>
  }

  return (
    <div className="space-y-8 max-w-xl">
      <h1 className="text-3xl font-semibold text-white">Settings</h1>

      <section className="space-y-4">
        <h2 className="text-sm font-medium text-gray-400">Preferences</h2>

        <label className="block">
          <span className="text-sm text-gray-300">Seconds per reel</span>
          <input
            type="number"
            min={1}
            value={seconds}
            onChange={(e) => {
              setSeconds(e.target.value)
              setSaveStatus({ kind: 'idle' })
            }}
            className="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white"
          />
          <span className="text-xs text-gray-500">
            Used to estimate how much time you spent watching.
          </span>
        </label>

        <label className="block">
          <span className="text-sm text-gray-300">Timezone</span>
          <input
            type="text"
            value={timezone}
            onChange={(e) => {
              setTimezone(e.target.value)
              setSaveStatus({ kind: 'idle' })
            }}
            className="mt-1 w-full bg-gray-900 border border-gray-700 rounded px-3 py-2 text-white font-mono text-sm"
          />
          <span className="text-xs text-gray-500">
            Windows ID (e.g. "W. Europe Standard Time") or IANA ID (e.g. "Europe/Rome").
          </span>
        </label>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSave}
            disabled={!dirty || saveStatus.kind === 'saving'}
            className="px-4 py-2 rounded-md bg-purple-600 text-white text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-purple-500 transition"
          >
            {saveStatus.kind === 'saving' ? 'Saving…' : 'Save'}
          </button>
          {saveStatus.kind === 'saved' && (
            <span className="text-green-400 text-sm">Saved.</span>
          )}
          {saveStatus.kind === 'error' && (
            <span className="text-red-400 text-sm">{saveStatus.message}</span>
          )}
        </div>
      </section>

      <section className="space-y-4 pt-6 border-t border-gray-800">
        <h2 className="text-sm font-medium text-red-400">Danger zone</h2>
        <p className="text-sm text-gray-400">
          Delete every imported reel view and import batch from the local database. Your
          Instagram export ZIPs on disk are untouched — you can re-import any time.
        </p>

        {wipeStatus.kind === 'idle' && (
          <button
            onClick={() => setWipeStatus({ kind: 'confirming' })}
            className="px-4 py-2 rounded-md border border-red-800 text-red-300 text-sm hover:bg-red-950 transition"
          >
            Wipe all data
          </button>
        )}

        {wipeStatus.kind === 'confirming' && (
          <div className="rounded-md bg-red-950/50 border border-red-800 p-4 space-y-3">
            <p className="text-sm text-red-200">
              This cannot be undone. Delete everything?
            </p>
            <div className="flex gap-2">
              <button
                onClick={handleWipe}
                className="px-4 py-2 rounded-md bg-red-600 text-white text-sm font-medium hover:bg-red-500 transition"
              >
                Yes, wipe it
              </button>
              <button
                onClick={() => setWipeStatus({ kind: 'idle' })}
                className="px-4 py-2 rounded-md text-gray-300 text-sm hover:bg-gray-800 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {wipeStatus.kind === 'wiping' && (
          <div className="text-sm text-gray-400">Wiping…</div>
        )}

        {wipeStatus.kind === 'done' && (
          <div className="rounded-md bg-gray-900 p-4 text-sm text-gray-300">
            Deleted <span className="text-white font-medium">{wipeStatus.deleted}</span>{' '}
            reel views.{' '}
            <button
              onClick={() => setWipeStatus({ kind: 'idle' })}
              className="text-purple-400 hover:underline ml-2"
            >
              dismiss
            </button>
          </div>
        )}

        {wipeStatus.kind === 'error' && (
          <div className="rounded-md bg-red-950 border border-red-800 p-4 text-sm text-red-300">
            {wipeStatus.message}
          </div>
        )}
      </section>
    </div>
  )
}
