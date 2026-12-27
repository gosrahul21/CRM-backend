import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth'
import { useAuth } from '../../app/AuthContext'
import { apiFetch } from '../../lib/api'
import { firebaseAuth, isFirebaseConfigured } from '../../lib/firebase'
import { Alert } from '../../components/Alert'
import { IconStore } from '../../components/Icons'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const recaptchaRef = useRef(null)
  const confirmationRef = useRef(null)

  const [phone, setPhone] = useState('+919876543210')
  const [otp, setOtp] = useState(isFirebaseConfigured ? '' : '123456')
  const [otpSent, setOtpSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear()
        recaptchaRef.current = null
      }
    }
  }, [])

  const getRecaptchaVerifier = () => {
    if (!recaptchaRef.current) {
      recaptchaRef.current = new RecaptchaVerifier(firebaseAuth, 'recaptcha-container', {
        size: 'invisible',
      })
    }
    return recaptchaRef.current
  }

  const handleSendOtp = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    const normalizedPhone = phone.trim()
    try {
      if (isFirebaseConfigured) {
        const verifier = getRecaptchaVerifier()
        confirmationRef.current = await signInWithPhoneNumber(firebaseAuth, normalizedPhone, verifier)
        setOtpSent(true)
        setNotice(`OTP sent to ${normalizedPhone} via Firebase.`)
      } else {
        await apiFetch('/api/auth/otp/send', {
          method: 'POST',
          body: JSON.stringify({ phone: normalizedPhone }),
        })
        setOtpSent(true)
        setNotice('OTP sent. Use 123456 in dev mode.')
      }
    } catch (err) {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear()
        recaptchaRef.current = null
      }
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      let data
      if (isFirebaseConfigured) {
        if (!confirmationRef.current) {
          throw new Error('Please request a new OTP first.')
        }
        const credential = await confirmationRef.current.confirm(otp.trim())
        const idToken = await credential.user.getIdToken()
        data = await apiFetch('/api/auth/firebase/phone', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        })
      } else {
        data = await apiFetch('/api/auth/otp/verify', {
          method: 'POST',
          body: JSON.stringify({ phone: phone.trim(), otp: otp.trim() }),
        })
      }
      login(data)
      navigate('/shops', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="standalone-page">
      <div className="panel auth-panel">
        <div className="brand-badge">
          <IconStore size={22} />
        </div>
        <h1>Jharkhand Fertilizers CRM</h1>
        <p className="page-subtitle" style={{ marginBottom: 18 }}>
          {isFirebaseConfigured ? (
            'Sign in with your phone number'
          ) : (
            <>Sign in with your phone number (Dev OTP: <code>123456</code>)</>
          )}
        </p>

        <Alert type="error" onDismiss={() => setError('')}>{error}</Alert>
        <Alert type="success" onDismiss={() => setNotice('')}>{notice}</Alert>

        <form className="form-stack" onSubmit={otpSent ? handleVerifyOtp : handleSendOtp}>
          <div className="field">
            <label htmlFor="login-phone">Phone number<span className="req">*</span></label>
            <input
              id="login-phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              disabled={busy}
              required
            />
          </div>

          {otpSent && (
            <div className="field">
              <label htmlFor="login-otp">OTP<span className="req">*</span></label>
              <input
                id="login-otp"
                name="otp"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Enter 6-digit OTP"
                disabled={busy}
                required
              />
            </div>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Please wait...' : otpSent ? 'Verify & Log in' : 'Send OTP'}
          </button>

          {otpSent && (
            <button
              type="button"
              className="btn btn-ghost btn-block"
              disabled={busy}
              onClick={() => {
                confirmationRef.current = null
                setOtpSent(false)
                setNotice('')
                setError('')
              }}
            >
              Change phone number
            </button>
          )}
        </form>
        <div id="recaptcha-container" />
      </div>
    </div>
  )
}
