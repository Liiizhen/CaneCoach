// Live session page (Fig 6: webcam capture + framing + audio cue + large-visual).
// CC-6 (Baole): WebRTC stream to backend. Sprint 2: real-time CV cues over WS.
import { useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'

export default function LiveSession() {
  const { id } = useParams()
  const videoRef = useRef(null)

  useEffect(() => {
    let stream
    navigator.mediaDevices
      .getUserMedia({ video: true })
      .then((s) => {
        stream = s
        if (videoRef.current) videoRef.current.srcObject = s
      })
      .catch(() => {
        /* TODO (Baole): camera-permission + framing guidance (CC-8, spoken). */
      })
    return () => stream?.getTracks().forEach((t) => t.stop())
  }, [])

  return (
    <main className="page">
      <h1>Live session #{id}</h1>
      <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', maxWidth: 480 }} />

      {/* TODO (Baole, CC-6): stream frames to backend over WebRTC. */}
      {/* TODO (Sprint 2): subscribe to feedback WS; speak cues (<1s) + large-visual mode. */}
      <p aria-live="polite">{/* spoken cue text lands here */}</p>
    </main>
  )
}
