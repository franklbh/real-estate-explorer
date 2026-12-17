import React, { useRef } from 'react'
import { FileSpreadsheet } from 'lucide-react'

// Both import paths discard stale previews before reading another file. A later
// selection or a paste wins even if the previous file finishes reading last.
export default function TableInput({ title, hint, label, placeholder, value, onChange, children }) {
  const file = useRef()
  const version = useRef(0)
  async function load(selected) {
    if (!selected) return
    const request = ++version.current
    onChange('')
    if (selected.size > 15_000_000) return onChange('', '', '请选择 15 MB 以内的文件。')
    try {
      const text = await selected.text()
      if (request !== version.current) return
      if (!text.trim()) onChange('', '', '表格为空，请核对文件。')
      else onChange(text, selected.name)
    } catch {
      if (request === version.current) onChange('', '', '无法读取文件，请改用粘贴。')
    }
  }
  return (
    <>
      <button
        type="button"
        className="drop"
        onClick={() => file.current.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          load(e.dataTransfer.files[0])
        }}
      >
        <FileSpreadsheet />
        <b>{title}</b>
        <small>{hint}</small>
      </button>
      <input
        hidden
        type="file"
        accept=".csv,.tsv,.txt"
        ref={file}
        onChange={(e) => {
          load(e.target.files[0])
          e.target.value = ''
        }}
      />
      {children}
      <label className="field paste">
        {label}
        <textarea
          rows={4}
          value={value}
          placeholder={placeholder}
          onChange={(e) => {
            version.current++
            onChange(e.target.value)
          }}
        />
      </label>
    </>
  )
}
