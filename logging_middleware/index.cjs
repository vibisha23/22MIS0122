const DEFAULT_LOG_URL = 'http://4.224.186.213/evaluation-service/logs'

const allowed = {
  stack: new Set(['backend', 'frontend']),
  level: new Set(['debug', 'info', 'warn', 'error', 'fatal']),
  backendPackage: new Set([
    'cache',
    'controller',
    'cron_job',
    'db',
    'domain',
    'handler',
    'repository',
    'route',
    'service',
  ]),
  frontendPackage: new Set(['api', 'component', 'hook', 'page', 'state', 'style']),
  commonPackage: new Set(['auth', 'config', 'middleware', 'utils']),
}

function readEnv(name) {
  return typeof process !== 'undefined' && process.env ? process.env[name] : undefined
}

function isAllowedPackage(stack, sourcePackage) {
  return (
    allowed.commonPackage.has(sourcePackage) ||
    (stack === 'backend' && allowed.backendPackage.has(sourcePackage)) ||
    (stack === 'frontend' && allowed.frontendPackage.has(sourcePackage))
  )
}

function normalizeToken(token) {
  if (!token) return ''
  return token.startsWith('Bearer ') ? token : `Bearer ${token}`
}

async function Log(stack, level, sourcePackage, message, options = {}) {
  const payload = {
    stack,
    level,
    package: sourcePackage,
    message,
  }

  if (!allowed.stack.has(stack)) throw new Error(`Invalid log stack: ${stack}`)
  if (!allowed.level.has(level)) throw new Error(`Invalid log level: ${level}`)
  if (!isAllowedPackage(stack, sourcePackage)) {
    throw new Error(`Invalid log package for ${stack}: ${sourcePackage}`)
  }
  if (!message || typeof message !== 'string') throw new Error('Log message must be a non-empty string')

  const token = options.token || readEnv('EVALUATION_ACCESS_TOKEN') || readEnv('LOG_ACCESS_TOKEN')
  const url = options.url || readEnv('LOG_API_URL') || DEFAULT_LOG_URL

  if (!token) {
    return { skipped: true, reason: 'missing_token', payload }
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: normalizeToken(token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })

  const text = await response.text()
  let body = {}
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { raw: text }
  }

  if (!response.ok) {
    const error = new Error(`Log API failed with status ${response.status}`)
    error.status = response.status
    error.body = body
    throw error
  }

  return body
}

function createLogger(stack, sourcePackage, options = {}) {
  return {
    debug: (message) => Log(stack, 'debug', sourcePackage, message, options),
    info: (message) => Log(stack, 'info', sourcePackage, message, options),
    warn: (message) => Log(stack, 'warn', sourcePackage, message, options),
    error: (message) => Log(stack, 'error', sourcePackage, message, options),
    fatal: (message) => Log(stack, 'fatal', sourcePackage, message, options),
  }
}

module.exports = { Log, createLogger }
