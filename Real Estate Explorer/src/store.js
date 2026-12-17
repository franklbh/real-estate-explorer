import { get, update as persist } from 'idb-keyval'
import { useState, useRef, useEffect, useCallback } from 'react'
import { initial } from './model.js'
const channel = 'real-estate-explorer-v1'
const conflict = new Error('另一窗口已更新数据。这次修改未保存，已重新读取，请核对后重试。')

// A tab and the side panel may share IndexedDB. Reject a stale edit inside
// the transaction so an old tab can never restore a replaced batch.
export function useWorkspace() {
  const [state, render] = useState(null),
    [error, setError] = useState('')
  const snapshot = useRef(),
    bus = useRef()
  const read = useCallback(async () => {
    const before = snapshot.current
    try {
      const saved = await get(channel)
      if (snapshot.current !== before || (before && saved?.revision === before.revision)) return
      snapshot.current = saved || initial()
      render(snapshot.current)
    } catch {
      if (!snapshot.current) {
        snapshot.current = initial()
        render(snapshot.current)
      }
      setError('本地存储不可用，本次修改只保留到关闭页面。')
    }
  }, [])
  useEffect(() => {
    if ('BroadcastChannel' in window) {
      bus.current = new BroadcastChannel(channel)
      bus.current.onmessage = read
    }
    read()
    return () => bus.current?.close()
  }, [read])
  const update = useCallback(
    (patch) => {
      const prev = snapshot.current
      const next = {
        ...prev,
        ...(typeof patch === 'function' ? patch(prev) : patch),
        revision: crypto.randomUUID(),
      }
      if (next.batch !== prev.batch) next.batchRevision = next.revision
      snapshot.current = next
      render(next)
      persist(channel, (saved) => {
        if (saved?.revision !== prev.revision) throw conflict
        return next
      })
        .then(() => {
          setError('')
          bus.current?.postMessage('refresh')
        })
        .catch((err) => {
          if (err === conflict) {
            setError(err.message)
            read()
          } else {
            if (snapshot.current === next) snapshot.current = { ...next, revision: prev.revision }
            setError('无法保存本次修改，请检查浏览器的本地存储空间。')
          }
        })
    },
    [read],
  )
  return [state, update, error]
}
