import { useEffect, useRef, useState } from 'react'

export function newThreadId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return `thread-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function pickBestVoice() {
  const voices = window.speechSynthesis.getVoices()
  if (!voices.length) return null
  return (
    voices.find((v) => /google/i.test(v.name) && /hi-IN/i.test(v.lang)) ||
    voices.find((v) => /hi-IN/i.test(v.lang)) ||
    voices.find((v) => /en-IN/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang)) ||
    voices[0]
  )
}

export function speakText(text) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text) return
  try {
    const synth = window.speechSynthesis
    if (synth.speaking || synth.pending) {
      synth.cancel()
    }
    if (synth.paused) {
      synth.resume()
    }
    const clean = String(text).replace(/\*\*/g, '').replace(/\*/g, '').trim()
    setTimeout(() => {
      const utter = new SpeechSynthesisUtterance(clean)
      const voice = pickBestVoice()
      if (voice) {
        utter.voice = voice
        utter.lang = voice.lang
      } else {
        utter.lang = 'hi-IN'
      }
      utter.rate = 1.0
      utter.volume = 1.0
      synth.speak(utter)
    }, 50)
  } catch {
    // Ignore browser TTS errors
  }
}

export function useHoldToTalk({ disabled = false, onInterim, onFinal, onError }) {
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef(null)
  const isHoldingRef = useRef(false)
  const transcriptRef = useRef('')
  const interimRef = useRef('')

  useEffect(() => {
    return () => {
      isHoldingRef.current = false
      try {
        recognitionRef.current?.stop()
      } catch {
        // Ignore cleanup errors
      }
    }
  }, [])

  const start = (e) => {
    if (disabled || isHoldingRef.current) return
    e?.preventDefault()

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SpeechRecognition) {
      onError?.('Voice input is not supported in this browser. Please use Chrome or Edge.')
      return
    }

    onError?.('')
    isHoldingRef.current = true
    transcriptRef.current = ''
    interimRef.current = ''

    const recognition = new SpeechRecognition()
    recognition.lang = 'hi-IN'
    recognition.interimResults = true
    recognition.continuous = true

    recognition.onstart = () => setListening(true)

    recognition.onresult = (event) => {
      let finalChunk = ''
      let interimChunk = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript
        if (event.results[i].isFinal) {
          finalChunk += `${piece} `
        } else {
          interimChunk += piece
        }
      }
      transcriptRef.current = finalChunk.trim()
      interimRef.current = interimChunk.trim()
      onInterim?.(`${transcriptRef.current} ${interimRef.current}`.trim())
    }

    recognition.onerror = (event) => {
      if (event.error === 'aborted' || event.error === 'no-speech') return
      isHoldingRef.current = false
      setListening(false)
      onError?.(`Voice error: ${event.error}`)
    }

    recognition.onend = () => {
      if (isHoldingRef.current) {
        try {
          recognition.start()
          return
        } catch {
          // Fall through if restart fails
        }
      }
      setListening(false)
      const spoken = `${transcriptRef.current} ${interimRef.current}`.trim()
      transcriptRef.current = ''
      interimRef.current = ''
      if (spoken) {
        onFinal?.(spoken)
      }
    }

    recognitionRef.current = recognition
    try {
      recognition.start()
    } catch {
      isHoldingRef.current = false
      setListening(false)
    }
  }

  const stop = () => {
    if (!isHoldingRef.current) return
    isHoldingRef.current = false
    try {
      recognitionRef.current?.stop()
    } catch {
      setListening(false)
    }
  }

  return {
    listening,
    bind: {
      onPointerDown: start,
      onPointerUp: stop,
      onPointerLeave: stop,
      onPointerCancel: stop,
    },
  }
}
