import { get, set } from 'idb-keyval'
import { useState, useRef, useEffect, useCallback } from 'react'
import { initial } from './model.js'
const channel = 'real-estate-explorer-v1'
// Keep a batch on this machine. A side panel and a tab can share the same origin.
export function useWorkspace() {
  const [state, render] = useState(null),
    [error, setError] = useState('')
  const snapshot = useRef(),
    bus = useRef()
  useEffect(() => {
    let mounted = true
    const open = (s) => {
      if (mounted) {
        snapshot.current = s
        render(s)
      }
    }
    const read = () =>
      get(channel)
        .then((s) => open(s || initial()))
        .catch(() => {
          if (!snapshot.current) open(initial())
          setError('本地存储不可用，本次修改只保留到关闭页面。')
        })
    if ('BroadcastChannel' in window) {
      bus.current = new BroadcastChannel(channel)
      bus.current.onmessage = read
    }
    read()
    return () => {
      mounted = false
      bus.current?.close()
    }
  }, [])
  const update = useCallback((patch) => {
    const prev = snapshot.current
    const next = { ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }
    snapshot.current = next
    render(next)
    set(channel, next)
      .then(() => bus.current?.postMessage('refresh'))
      .catch(() => setError('无法保存本次修改，请检查浏览器的本地存储空间。'))
  }, [])
  return [state, update, error]
}
