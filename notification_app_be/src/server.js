import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { URL } from 'node:url'
import { config } from './config.js'
import { sendJson, notFound, readJson } from './http.js'
import { fetchNotifications } from './notificationClient.js'
import { rankNotifications } from './priority.js'

const require = createRequire(import.meta.url)
const { Log } = require('../../logging_middleware/index.cjs')

async function safeLog(stack, level, sourcePackage, message) {
  try {
    await Log(stack, level, sourcePackage, message)
  } catch (error) {
    console.error('Log middleware failed:', error.message)
  }
}

async function handlePriority(req, res, url) {
  const requestedLimit = Number(url.searchParams.get('limit') || 10)
  const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? Math.min(requestedLimit, 50) : 10
  const notifications = await fetchNotifications()
  const priorityNotifications = rankNotifications(notifications, limit)
  await safeLog('backend', 'info', 'service', `Fetched ${priorityNotifications.length} priority notifications`)
  sendJson(res, 200, {
    count: priorityNotifications.length,
    priorityRule: 'Placement > Result > Event, then newest timestamp first',
    notifications: priorityNotifications,
  })
}

async function handleFrontendLog(req, res) {
  const body = await readJson(req)
  const level = ['debug', 'info', 'warn', 'error', 'fatal'].includes(body.level) ? body.level : 'info'
  const sourcePackage = ['api', 'component', 'hook', 'page', 'state', 'style'].includes(body.package)
    ? body.package
    : 'component'
  const message = typeof body.message === 'string' && body.message.trim() ? body.message.trim() : 'Frontend event'

  await safeLog('frontend', level, sourcePackage, message)
  sendJson(res, 202, { accepted: true })
}

const server = createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization')

  if (req.method === 'OPTIONS') {
    res.writeHead(204)
    res.end()
    return
  }

  try {
    const url = new URL(req.url || '/', `http://${req.headers.host}`)

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, { status: 'ok', service: 'notification_app_be' })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/notifications') {
      const notifications = await fetchNotifications()
      sendJson(res, 200, { count: notifications.length, notifications })
      return
    }

    if (req.method === 'GET' && url.pathname === '/api/priority-notifications') {
      await handlePriority(req, res, url)
      return
    }

    if (req.method === 'POST' && url.pathname === '/api/logs') {
      await handleFrontendLog(req, res)
      return
    }

    notFound(res)
  } catch (error) {
    await safeLog('backend', 'error', 'handler', error.message)
    sendJson(res, error.status || 500, {
      error: error.message || 'Internal server error',
      details: error.details,
    })
  }
})

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  server.listen(config.port, '127.0.0.1', () => {
    console.log(`notification_app_be listening on http://127.0.0.1:${config.port}`)
  })
}

export { server }
