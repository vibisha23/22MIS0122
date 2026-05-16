import test from 'node:test'
import assert from 'node:assert/strict'
import { rankNotifications } from '../src/priority.js'

test('ranks by notification type weight before recency', () => {
  const ranked = rankNotifications([
    { ID: 'event-new', Type: 'Event', Message: 'latest event', Timestamp: '2026-04-22 18:00:00' },
    { ID: 'placement-old', Type: 'Placement', Message: 'older placement', Timestamp: '2026-04-22 17:00:00' },
    { ID: 'result-mid', Type: 'Result', Message: 'result', Timestamp: '2026-04-22 17:30:00' },
  ])

  assert.deepEqual(
    ranked.map((item) => item.ID),
    ['placement-old', 'result-mid', 'event-new'],
  )
})

test('uses newest timestamp within the same type and respects limit', () => {
  const ranked = rankNotifications(
    [
      { ID: 'a', Type: 'Placement', Message: 'first', Timestamp: '2026-04-22 17:00:00' },
      { ID: 'b', Type: 'Placement', Message: 'second', Timestamp: '2026-04-22 17:05:00' },
      { ID: 'c', Type: 'Placement', Message: 'third', Timestamp: '2026-04-22 17:02:00' },
    ],
    2,
  )

  assert.deepEqual(
    ranked.map((item) => item.ID),
    ['b', 'c'],
  )
})
