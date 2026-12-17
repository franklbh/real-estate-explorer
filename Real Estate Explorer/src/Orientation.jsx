import React, { useEffect, useId, useRef, useState } from 'react'
import { ArrowLeftRight, Compass, ImagePlus, Minus, Plus, Undo2, X } from 'lucide-react'
import { dirs as labels } from './model.js'
import { measureDirection } from './orientation.js'
import { inspectPhoto, validatePhoto } from './planPhotos.js'
import './orientation.css'

const maxPhotos = 60
const percent = (value) => value * 100 + '%'
const clamp = (n) => Math.max(0, Math.min(1, n))

function PhotoTray({ tray, selected, onSelect }) {
  const { total, photos, failures } = tray
  const done = photos.length + failures.length
  const likely = photos.filter((p) => p.likelyPlan).length
  return (
    <div className="photo-tray">
      <div aria-live="polite">
        已检查 {done} / {total} 张 · 疑似图纸 {likely} 张 · 失败 {failures.length} 张
      </div>
      {failures.length > 0 && (
        <details>
          <summary>查看失败原因</summary>
          {failures.map((failure) => (
            <p key={failure}>{failure}</p>
          ))}
        </details>
      )}
      {done < total ? (
        <progress value={done} max={total} />
      ) : !photos.length ? (
        <p>没有可读取的图片，请重新选择。</p>
      ) : (
        <>
          <p>{likely ? '疑似图纸排在前面。' : '未发现明显图纸。'}点任意图片查看原图。</p>
          <div className="photo-choices">
            {photos.map((photo) => (
              <button
                type="button"
                key={photo.index}
                aria-label={'图片 ' + photo.index + (photo.likelyPlan ? ' · 疑似图纸' : '')}
                aria-pressed={selected === photo.index}
                onClick={() => selected !== photo.index && onSelect(photo)}
              >
                <img src={photo.thumbnail} alt="" />
                图片 {photo.index}
                {photo.likelyPlan && <small>疑似图纸</small>}
              </button>
            ))}
          </div>
          {selected && <p>正在查看图片 {selected}。换图会清除当前标记。</p>}
        </>
      )}
    </div>
  )
}

function Arrow({ start, end, color, id }) {
  if (!start) return null
  const x = percent(start.x),
    y = percent(start.y)
  return (
    <g stroke={color} strokeWidth="3">
      <defs>
        <marker id={id} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto">
          <path d="M0 0 L5 2.5 L0 5 Z" fill={color} stroke="none" />
        </marker>
      </defs>
      {end && (
        <line x1={x} y1={y} x2={percent(end.x)} y2={percent(end.y)} markerEnd={'url(#' + id + ')'} />
      )}
      <circle cx={x} cy={y} r="3" fill="white" />
    </g>
  )
}

export default function Orientation({ yard = false, onApply }) {
  const id = useId()
  const picker = useRef(null)
  const image = useRef(null)
  const scan = useRef(0)
  const [tray, setTray] = useState(null)
  const [selected, setSelected] = useState(null)
  const url = selected?.url
  const [size, setSize] = useState(null)
  const [points, setPoints] = useState([])
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(1)
  const [cursor, setCursor] = useState(null)
  const target = yard ? '后院' : '客厅'
  const subject = yard ? '地块' : '单元'
  const steps = [
    '点指北针的尾部',
    '点指向北方的箭头尖端',
    yard ? '点住宅中心' : '点客厅主窗内侧',
    yard ? '点后院中心' : '垂直于窗，向外点远一点',
  ]
  const result = size && measureDirection(points, size.width, size.height)

  useEffect(
    () => () => {
      scan.current++
    },
    [],
  )
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  function reset(photo) {
    setSelected(photo ? { url: URL.createObjectURL(photo.file), index: photo.index } : null)
    setSize(null)
    redraw([])
    setZoom(1)
  }
  function cancel() {
    scan.current++
    setTray(null)
    reset()
  }
  function redraw(next) {
    setPoints(next)
    setCursor(null)
    setError('')
  }
  function flip(offset) {
    const next = [...points]
    next.splice(offset, 2, points[offset + 1], points[offset])
    redraw(next)
  }
  async function choose(event) {
    const files = Array.from(event.target.files)
    const total = files.length
    if (!total) return
    event.target.value = ''
    cancel()
    if (total > maxPhotos) return setError('一次最多选择 ' + maxPhotos + ' 张图片，请分批选择。')
    const current = scan.current
    const photos = [],
      failures = []
    const update = () => setTray({ total, photos: [...photos], failures: [...failures] })
    if (total > 1) update()
    // Decode one original at a time. Stop if closed or another selection replaced this one.
    for (const [i, file] of files.entries()) {
      try {
        if (total === 1) {
          validatePhoto(file)
          return reset({ file })
        }
        const preview = await inspectPhoto(file)
        if (current !== scan.current) return
        photos.push({ ...preview, index: i + 1, file })
      } catch (err) {
        if (current !== scan.current) return
        if (total === 1) return setError(err.message)
        failures.push('图片 ' + (i + 1) + ' · ' + err.message)
      }
      if (i === total - 1) photos.sort((a, b) => b.likelyPlan - a.likelyPlan)
      update()
    }
  }
  function mark(event) {
    if (!size || result || event.detail > 1) return
    const box = image.current.getBoundingClientRect()
    if (!box.width || !box.height) return
    const point =
      event.detail === 0
        ? cursor || { x: 0.5, y: 0.5 }
        : {
            x: clamp((event.clientX - box.left) / box.width),
            y: clamp((event.clientY - box.top) / box.height),
          }
    const last = points.at(-1)
    if (
      points.length % 2 &&
      Math.hypot((point.x - last.x) * box.width, (point.y - last.y) * box.height) < 20
    ) {
      setError('两点太近。请将图片放大或沿同一方向点远一点。')
      return
    }
    setError('')
    setPoints([...points, point])
    if (event.detail) setCursor(null)
  }
  function move(event) {
    const delta = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[
      event.key
    ]
    if (!delta || result) return
    event.preventDefault()
    const step = event.shiftKey ? 0.05 : 0.01
    setCursor({
      x: clamp((cursor?.x ?? 0.5) + step * delta[0]),
      y: clamp((cursor?.y ?? 0.5) + step * delta[1]),
    })
  }
  return (
    <section className="orientation-tool" aria-label="图纸测向">
      <div className="orientation-head">
        <strong>
          <Compass size={16} />
          图纸测向
        </strong>
        <input
          ref={picker}
          hidden
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
        />
        <button type="button" onClick={() => picker.current.click()}>
          <ImagePlus size={14} />
          {url || tray ? '换图' : '选择本机图片'}
        </button>
        {(url || tray) && (
          <button type="button" aria-label="取消测向" title="取消测向" onClick={cancel}>
            <X size={15} />
          </button>
        )}
      </div>
      <p>
        请确认图片都属于同一{yard ? '地块' : ' Unit'}。仅选已获授权的图片，最多 {maxPhotos} 张，每张 15
        MB 以内。图片仅在本机查看。设备和景观照片只能提供线索，不能确认户内制冷或海景。
      </p>
      {tray && <PhotoTray tray={tray} selected={selected?.index} onSelect={reset} />}
      {url && (
        <>
          <div className="orientation-bar">
            <span className="orientation-north">北向</span>
            <span className="orientation-out">{target}朝向</span>
            <button
              type="button"
              disabled={zoom === 1}
              aria-label="缩小图纸"
              onClick={() => setZoom(zoom - 1)}
            >
              <Minus size={14} />
            </button>
            <button
              type="button"
              disabled={zoom === 4}
              aria-label="放大图纸"
              onClick={() => setZoom(zoom + 1)}
            >
              <Plus size={14} />
            </button>
            <button type="button" disabled={!points.length} onClick={() => redraw(points.slice(0, -1))}>
              <Undo2 size={14} />
              撤销
            </button>
            <button type="button" disabled={!points.length} onClick={() => redraw([])}>
              重标
            </button>
          </div>
          <div aria-live="polite" className="orientation-instruction">
            {result
              ? (result.nearBoundary
                  ? result.between.map((d) => labels[d]).join(' / ') + ' 分界附近'
                  : target + '朝' + labels[result.direction] + ' · ' + result.direction) +
                ' · 约 ' +
                (Math.round(result.degrees) % 360) +
                '°'
              : points.length + 1 + ' / 4　' + steps[points.length]}
          </div>
          <div className="orientation-scroll" key={url}>
            <button
              className="orientation-image"
              style={{ width: zoom * 100 + '%' }}
              type="button"
              aria-label={(steps[points.length] || '已标记') + '。方向键移动，回车落点。'}
              onClick={mark}
              onKeyDown={move}
            >
              <img
                ref={image}
                src={url}
                alt={yard ? '本机地块图' : '本机户型图'}
                draggable="false"
                onLoad={(event) => {
                  if (image.current !== event.currentTarget) return
                  setSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  })
                }}
                onError={(event) => {
                  if (image.current !== event.currentTarget) return
                  reset()
                  setError('无法读取图片，请重新选择。')
                }}
              />
              <svg aria-hidden="true">
                <Arrow id={id + 'north'} start={points[0]} end={points[1]} color="#087d73" />
                <Arrow id={id + 'out'} start={points[2]} end={points[3]} color="#6153dc" />
                {cursor && !result && (
                  <circle
                    cx={percent(cursor.x)}
                    cy={percent(cursor.y)}
                    r="6"
                    fill="none"
                    stroke="#202432"
                    strokeWidth="2"
                  />
                )}
              </svg>
            </button>
          </div>
          {result ? (
            <>
              <div className="orientation-bar">
                <button type="button" onClick={() => flip(0)}>
                  <ArrowLeftRight size={14} />
                  反转北向
                </button>
                <button type="button" onClick={() => flip(2)}>
                  <ArrowLeftRight size={14} />
                  反转{target}朝向
                </button>
              </div>
              {result.nearBoundary ? (
                <p role="status">距方向分界不超过 3°，暂不采用。请放大后重标，或另行核实。</p>
              ) : (
                <button
                  type="button"
                  className="orientation-apply"
                  onClick={() => {
                    onApply(result.direction, selected.index)
                    cancel()
                  }}
                >
                  确认同一{subject}与北向，采用{target}朝{labels[result.direction]} · {result.direction}
                </button>
              )}
            </>
          ) : (
            <p>图上没有北向时，请取消测向。不能默认上方是北。</p>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
