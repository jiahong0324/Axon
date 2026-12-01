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

  const datadogAppId = import.meta.env.VITE_DATADOG_APPLICATION_ID || '32016b10-deaf-4537-9a77-6ac3375262dd'
  const datadogClientToken = import.meta.env.VITE_DATADOG_CLIENT_TOKEN || 'pub450d21a0888e8b8ffa1c9a7f95103ef0'
  const datadogSite = import.meta.env.VITE_DATADOG_SITE || 'us5.datadoghq.com'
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
          sessionReplaySampleRate: 100,
          trackUserInteractions: true,
          trackResources: true,
          trackLongTasks: true,
          defaultPrivacyLevel: 'mask-user-input',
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
