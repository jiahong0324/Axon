let datadogRumInstance = null
let initScheduled = false
const pendingActions = []

export function addDatadogAction(name, context = {}) {
  try {
    if (typeof datadogRumInstance?.addAction === 'function') {
      datadogRumInstance.addAction(name, context)
      return
    }
    if (pendingActions.length < 20) {
      pendingActions.push([name, context])
    }
  } catch {
    // Never let telemetry affect UI workflows.
  }
}

export function initDatadogDeferred() {
  if (initScheduled || typeof window === 'undefined') return
  initScheduled = true

  const isLocalHost = ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname)
  const explicitlyEnabled = import.meta.env.VITE_DATADOG_ENABLED === 'true'
  if ((!import.meta.env.PROD || isLocalHost) && !explicitlyEnabled) {
    return
  }

  const datadogAppId = (import.meta.env.VITE_DATADOG_APPLICATION_ID || '').trim()
  const datadogClientToken = (import.meta.env.VITE_DATADOG_CLIENT_TOKEN || '').trim()
  const datadogSite = (import.meta.env.VITE_DATADOG_SITE || 'us5.datadoghq.com').trim()
  if (!datadogAppId || !datadogClientToken) return

  const start = () => {
    import('@datadog/browser-rum')
      .then(({ datadogRum }) => {
        if (!datadogRum) return
        datadogRum.init({
          applicationId: datadogAppId,
          clientToken: datadogClientToken,
          site: datadogSite,
          service: 'axon-pwa',
          env: import.meta.env.MODE || 'production',
          version: '1.0.0',
          sessionSampleRate: 100,
          sessionReplaySampleRate: 20,
          trackUserInteractions: true,
          trackResources: true,
          trackLongTasks: true,
          defaultPrivacyLevel: 'mask',
        })
        datadogRum.startSessionReplayRecording()
        datadogRumInstance = datadogRum

        while (pendingActions.length > 0) {
          const [name, context] = pendingActions.shift()
          try {
            datadogRum.addAction(name, context)
          } catch {}
        }
      })
      .catch(() => {})
  }

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(start, { timeout: 2500 })
  } else {
    window.setTimeout(start, 1200)
  }
}
