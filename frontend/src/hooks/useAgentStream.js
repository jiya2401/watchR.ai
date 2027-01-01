import { useState, useEffect, useCallback } from 'react'

const MAX_RETRIES = 3

/**
 * useAgentStream
 * Connects to WatchR WebSocket stream for a job.
 * Auto-reconnects on disconnect (max 3 attempts).
 *
 * Returns: { steps, status, reconnect }
 * status: 'connecting' | 'running' | 'done' | 'failed' | 'disconnected'
 */
export function useAgentStream(jobId) {
  const [steps, setSteps]     = useState([])
  const [status, setStatus]   = useState('connecting')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!jobId) return

    let ws
    let timer
    let retries  = 0
    let finished = false   // done, failed, or the page was left

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
      ws = new WebSocket(`${proto}//${window.location.host}/ws/agent/${jobId}`)

      ws.onopen = () => {
        setSteps([])       // the server resends every step on each connection
        setStatus('running')
      }

      ws.onmessage = ({ data }) => {
        if (finished) return
        let msg
        try { msg = JSON.parse(data) } catch { return }

        if (msg.type === 'step') {
          setSteps(prev => [...prev, {
            step:    msg.step,
            message: msg.message,
            preview: msg.preview || '',
            ts:      new Date().toISOString(),
          }])
        } else if (msg.type === 'done' || msg.type === 'failed') {
          finished = true
          setStatus(msg.type)
          ws.close()
        }
      }

      ws.onclose = () => {
        if (finished) return
        if (retries < MAX_RETRIES) {
          retries += 1
          timer = setTimeout(connect, 2000 * retries)
        } else {
          setStatus('disconnected')
        }
      }
    }

    connect()

    return () => {
      finished = true
      clearTimeout(timer)
      ws?.close()
    }
  }, [jobId, attempt])

  const reconnect = useCallback(() => {
    setStatus('connecting')
    setAttempt(n => n + 1)
  }, [])

  return { steps, status, reconnect }
} 