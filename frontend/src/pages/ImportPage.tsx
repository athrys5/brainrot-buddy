import { useRef, useState, type DragEvent } from 'react'
import { apiUpload, type ImportResult } from '../lib/api'

type Status =
  | { kind: 'idle' }
  | { kind: 'uploading'; fileName: string }
  | { kind: 'done'; fileName: string; result: ImportResult }
  | { kind: 'error'; message: string }

export function ImportPage() {
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File) {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setStatus({ kind: 'error', message: `Expected a .zip file, got "${file.name}"` })
      return
    }
    setStatus({ kind: 'uploading', fileName: file.name })
    try {
      const result = await apiUpload<ImportResult>('/import', file)
      setStatus({ kind: 'done', fileName: file.name, result })
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) })
    }
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file) handleFile(file)
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault()
    setDragging(true)
  }

  function onDragLeave() {
    setDragging(false)
  }

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-semibold text-white">Import</h1>
      <p className="text-gray-400">
        Upload your Instagram data export ZIP. Nothing leaves your machine.
      </p>

      <div
        onDrop={onDrop}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onClick={() => inputRef.current?.click()}
        className={`rounded-lg border-2 border-dashed p-12 text-center cursor-pointer transition ${
          dragging ? 'border-purple-500 bg-purple-500/10' : 'border-gray-700 hover:border-gray-500'
        }`}
      >
        <p className="text-gray-300">
          Drop a <code className="text-purple-400">.zip</code> here, or click to pick one
        </p>
        <p className="text-xs text-gray-500 mt-2">
          From Instagram → Settings → Accounts Center → Download your information (JSON format)
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) handleFile(f)
            e.target.value = ''
          }}
        />
      </div>

      <StatusPanel status={status} />
    </div>
  )
}

function StatusPanel({ status }: { status: Status }) {
  if (status.kind === 'idle') return null

  if (status.kind === 'uploading') {
    return (
      <div className="rounded-md bg-gray-900 p-4 text-sm text-gray-300">
        Uploading <code>{status.fileName}</code>…
      </div>
    )
  }

  if (status.kind === 'error') {
    return (
      <div className="rounded-md bg-red-950 border border-red-800 p-4 text-sm text-red-300">
        {status.message}
      </div>
    )
  }

  const { result, fileName } = status
  return (
    <div className="rounded-md bg-gray-900 p-4 text-sm space-y-2">
      <div className="text-green-400 font-medium">Imported {fileName}</div>
      <div className="grid grid-cols-2 gap-2 text-gray-300">
        <div>New entries: <span className="text-white">{result.imported}</span></div>
        <div>Skipped (dupes): <span className="text-white">{result.skipped}</span></div>
        {result.dateRange && (
          <>
            <div>From: <span className="text-white">{new Date(result.dateRange.from).toLocaleDateString()}</span></div>
            <div>To: <span className="text-white">{new Date(result.dateRange.to).toLocaleDateString()}</span></div>
          </>
        )}
      </div>
    </div>
  )
}
