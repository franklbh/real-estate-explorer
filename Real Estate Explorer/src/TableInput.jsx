import React, { useRef } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import { readTableFile } from './tableFile.js'

// Both import paths discard stale previews before reading another file. A later
// selection or a paste wins even if the previous file finishes reading last.
export default function TableInput({
  title,
  hint,
  label,
  placeholder,
  value,
  onChange,
  multiple = false,
  children,
}) {
  const file = useRef()
  const version = useRef(0)
  async function load(files) {
    if (!files.length) return
    const request = ++version.current
    onChange('')
    try {
      if (files.length > (multiple ? 2 : 1))
        return onChange(
          '',
          '',
          multiple ? '请选择一份表格，或同一批次的两份 Paragon 文件。' : '请一次选择一份表格。',
        )
      const selected = Array.from(files)
      const [text, companion] = await Promise.all(selected.map(readTableFile))
      if (request !== version.current) return
      if (!text.trim() || companion?.trim() === '') onChange('', '', '表格为空，请核对文件。')
      else onChange(text, selected.map((f) => f.name).join(' + '), '', companion)
    } catch (error) {
      if (request === version.current) onChange('', '', error.message)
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
          load(e.dataTransfer.files)
        }}
      >
        <FileSpreadsheet />
        <b>{title}</b>
        <small>{hint}</small>
      </button>
      <input
        hidden
        type="file"
        multiple={multiple}
        accept=".csv,.tsv,.txt,.zip"
        ref={file}
        onChange={(e) => {
          load(e.target.files)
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
