import { config } from './config.js'

function bearer(token) {
  return token.startsWith('Bearer ') ? token : `Bearer ${token}`
}

export async function fetchNotifications() {
  if (!config.accessToken) {
    const error = new Error('Missing EVALUATION_ACCESS_TOKEN for protected notification API')
    error.status = 503
    throw error
  }

  const response = await fetch(config.notificationApiUrl, {
    headers: {
      Authorization: bearer(config.accessToken),
      Accept: 'application/json',
    },
  })

  const text = await response.text()
  let body
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    const error = new Error('Notification API returned invalid JSON')
    error.status = 502
    error.details = text
    throw error
  }

  if (!response.ok) {
    const error = new Error(`Notification API failed with status ${response.status}`)
    error.status = response.status
    error.details = body
    throw error
  }

  if (!Array.isArray(body.notifications)) {
    const error = new Error('Notification API response is missing notifications array')
    error.status = 502
    error.details = body
    throw error
  }

  return body.notifications
}
