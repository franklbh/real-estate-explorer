import React, { useEffect, useId, useRef, useState } from 'react'
import { Compass, ImagePlus, Minus, Plus, Undo2, X } from 'lucide-react'
import { measureDirection } from './orientation.js'
import './orientation.css'

const labels = { N: '北', NE: '东北', E: '东', SE: '东南', S: '南', SW: '西南', W: '西', NW: '西北' }
const percent = (value) => value * 100 + '%'
const clamp = (n) => Math.max(0, Math.min(1, n))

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
  const [url, setUrl] = useState('')
  const [size, setSize] = useState(null)
  const [points, setPoints] = useState([])
  const [error, setError] = useState('')
  const [zoom, setZoom] = useState(1)
  const [cursor, setCursor] = useState(null)
  const target = yard ? '后院' : '客厅'
  const steps = [
    '点指北针的尾部',
    '点指向北方的箭头尖端',
    yard ? '点住宅中心' : '点客厅主窗内侧',
    yard ? '点后院中心' : '垂直于窗，向外点远一点',
  ]
  const result = size && measureDirection(points, size.width, size.height)

  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )

  function reset(next = '') {
    setUrl(next)
    setSize(null)
    setPoints([])
    setCursor(null)
    setZoom(1)
    setError('')
  }
  function choose(event) {
    const file = event.target.files?.[0]
    if (!file) return
    event.target.value = ''
    if (!/^image\/(?:png|jpeg|webp)$/.test(file.type)) {
      setError('请选择 PNG、JPG 或 WebP 图片。PDF 可先截取图纸。')
      return
    }
    reset(URL.createObjectURL(file))
  }
  function mark(event) {
    if (!size || result) return
    const box = event.currentTarget.getBoundingClientRect()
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
      Math.hypot((point.x - last.x) * box.width, (point.y - last.y) * box.height) < 10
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
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
        />
        <button type="button" onClick={() => picker.current.click()}>
          <ImagePlus size={14} />
          {url ? '换图' : '选择本机图片'}
        </button>
        {url && (
          <button type="button" aria-label="取消测向" title="取消测向" onClick={() => reset()}>
            <X size={15} />
          </button>
        )}
      </div>
      <p>
        请核对同一{yard ? '地块' : ' Unit'} 的{yard ? '地块图' : '户型图'}
        。缺少北向时请保留待核实。图片仅在本机打开，不上传。
      </p>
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
            <button
              type="button"
              disabled={!points.length}
              onClick={() => {
                setError('')
                setPoints(points.slice(0, -1))
              }}
            >
              <Undo2 size={14} />
              撤销
            </button>
          </div>
          <div aria-live="polite" className="orientation-instruction">
            {result
              ? target +
                '朝' +
                labels[result.direction] +
                ' · ' +
                result.direction +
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
                src={url}
                alt={yard ? '本机地块图' : '本机户型图'}
                draggable="false"
                onLoad={(event) =>
                  setSize({
                    width: event.currentTarget.naturalWidth,
                    height: event.currentTarget.naturalHeight,
                  })
                }
                onError={() => {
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
          {result && (
            <>
              <p>
                {result.nearBoundary
                  ? '接近两个方向的分界，请放大复核。'
                  : '结果由两条箭头估算，请核对方向和位置。'}
              </p>
              <button
                type="button"
                className="orientation-apply"
                onClick={() => {
                  onApply(result.direction)
                  reset()
                }}
              >
                采用{target}朝{labels[result.direction]} · {result.direction}
              </button>
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
