export const notificationWeight = {
  Placement: 3,
  Result: 2,
  Event: 1,
}

export function parseNotificationTime(value) {
  if (!value || typeof value !== 'string') return 0
  return new Date(value.replace(' ', 'T')).getTime()
}

export function rankNotifications(notifications, limit = 10) {
  if (!Array.isArray(notifications)) {
    throw new TypeError('notifications must be an array')
  }

  return [...notifications]
    .filter((item) => item && notificationWeight[item.Type])
    .sort((left, right) => {
      const weightDiff = notificationWeight[right.Type] - notificationWeight[left.Type]
      if (weightDiff !== 0) return weightDiff

      const timeDiff = parseNotificationTime(right.Timestamp) - parseNotificationTime(left.Timestamp)
      if (timeDiff !== 0) return timeDiff

      return String(left.ID).localeCompare(String(right.ID))
    })
    .slice(0, limit)
}
