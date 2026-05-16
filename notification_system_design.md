# Stage 1

## Core Actions

The platform supports these notification actions:

- Authenticate students and staff before notification APIs are called.
- List unread and recent notifications for a logged-in student.
- Mark one notification as read.
- Mark all notifications as read for a student.
- Create a notification for a target audience such as all students, a batch, a department, or one student.
- Send real-time updates when a new placement, result, or event notification is published.
- Track delivery status for in-app and email channels.

## REST API Contract

All protected endpoints use:

```http
Authorization: Bearer <access_token>
Content-Type: application/json
Accept: application/json
```

### List Notifications

```http
GET /api/v1/students/{studentId}/notifications?status=unread&type=Placement&limit=20&cursor=2026-04-22T17:51:30Z
```

Response:

```json
{
  "data": [
    {
      "id": "b283218f-ea5a-4b7c-93a9-1f2f240d64b0",
      "studentId": 1042,
      "type": "Placement",
      "title": "CSX Corporation hiring",
      "message": "CSX Corporation hiring",
      "isRead": false,
      "createdAt": "2026-04-22T17:51:18Z",
      "readAt": null,
      "delivery": {
        "inApp": "delivered",
        "email": "queued"
      }
    }
  ],
  "page": {
    "limit": 20,
    "nextCursor": "2026-04-22T17:49:18Z"
  }
}
```

### Create Notification

```http
POST /api/v1/notifications
```

Request:

```json
{
  "type": "Placement",
  "title": "Amazon hiring",
  "message": "Applications open until Friday",
  "audience": {
    "mode": "department",
    "department": "CSE"
  },
  "channels": ["in_app", "email"],
  "createdBy": "placement_office"
}
```

Response:

```json
{
  "id": "6d3f9ed3-7a57-4c11-80c2-0679dd234c7b",
  "status": "accepted",
  "queuedRecipients": 1240
}
```

### Mark One Notification Read

```http
PATCH /api/v1/students/{studentId}/notifications/{notificationId}/read
```

Request:

```json
{
  "isRead": true
}
```

Response:

```json
{
  "id": "b283218f-ea5a-4b7c-93a9-1f2f240d64b0",
  "studentId": 1042,
  "isRead": true,
  "readAt": "2026-04-22T18:00:00Z"
}
```

### Mark All Read

```http
PATCH /api/v1/students/{studentId}/notifications/read-all
```

Request:

```json
{
  "before": "2026-04-22T18:00:00Z"
}
```

Response:

```json
{
  "studentId": 1042,
  "updatedCount": 12
}
```

### Get Delivery Status

```http
GET /api/v1/notifications/{notificationId}/delivery
```

Response:

```json
{
  "notificationId": "6d3f9ed3-7a57-4c11-80c2-0679dd234c7b",
  "summary": {
    "queued": 300,
    "delivered": 49200,
    "failed": 500
  }
}
```

## Real-Time Mechanism

Use WebSocket connections for authenticated students:

```http
GET /ws/v1/notifications?studentId=1042
Authorization: Bearer <access_token>
```

Server event:

```json
{
  "event": "notification.created",
  "data": {
    "id": "9f24b7f3-6c2a-4a85-9dbf-2d8f1d3d52e1",
    "type": "Placement",
    "message": "Amazon hiring",
    "createdAt": "2026-04-22T17:49:54Z"
  }
}
```

WebSockets are a good fit because the app needs bidirectional authenticated sessions, presence tracking, and instant delivery. If a client is offline, unread state remains persisted and is fetched by REST on next login.

# Stage 2

## Storage Recommendation

Use PostgreSQL. The data is structured, query-heavy, and requires reliable joins between students, notifications, recipients, delivery attempts, and read status. PostgreSQL gives ACID transactions, strong indexing, partitioning, JSONB for optional metadata, and mature operational tooling.

## Schema

```sql
CREATE TYPE notification_type AS ENUM ('Event', 'Result', 'Placement');
CREATE TYPE delivery_channel AS ENUM ('in_app', 'email');
CREATE TYPE delivery_status AS ENUM ('queued', 'sent', 'delivered', 'failed');

CREATE TABLE students (
  id BIGSERIAL PRIMARY KEY,
  roll_no VARCHAR(40) UNIQUE NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  department VARCHAR(80) NOT NULL,
  batch_year INT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY,
  notification_type notification_type NOT NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  created_by VARCHAR(120) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE student_notifications (
  student_id BIGINT NOT NULL REFERENCES students(id),
  notification_id UUID NOT NULL REFERENCES notifications(id),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (student_id, notification_id)
);

CREATE TABLE notification_delivery_attempts (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES students(id),
  notification_id UUID NOT NULL REFERENCES notifications(id),
  channel delivery_channel NOT NULL,
  status delivery_status NOT NULL DEFAULT 'queued',
  provider_message_id VARCHAR(160),
  error_message TEXT,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

## Growth Problems And Solutions

As volume grows, unread queries can slow down due to large recipient tables, writes can contend during bulk sends, and old delivery attempts can make indexes large. Solve this with compound indexes, cursor pagination, table partitioning by month on `created_at`, asynchronous delivery workers, read replicas for read-heavy traffic, and archival of old delivery attempts.

## Queries

Unread notifications for a student:

```sql
SELECT n.id, n.notification_type, n.title, n.message, n.created_at
FROM student_notifications sn
JOIN notifications n ON n.id = sn.notification_id
WHERE sn.student_id = $1 AND sn.is_read = FALSE
ORDER BY n.created_at DESC
LIMIT $2;
```

Create notification and recipient rows:

```sql
INSERT INTO notifications (id, notification_type, title, message, created_by)
VALUES ($1, 'Placement', $2, $3, $4);

INSERT INTO student_notifications (student_id, notification_id)
SELECT id, $1
FROM students
WHERE department = $5 AND is_active = TRUE;
```

Mark one as read:

```sql
UPDATE student_notifications
SET is_read = TRUE, read_at = NOW()
WHERE student_id = $1 AND notification_id = $2;
```

# Stage 3

The original query is not fully accurate because the shown SQL is missing spaces:

```sql
SELECT *
FROM notifications
WHERE studentID = 1042 AND isRead = false
ORDER BY createdAt DESC;
```

It is also likely modeled incorrectly if `notifications` stores global notification content. Read state is student-specific, so it should live in a recipient mapping table such as `student_notifications`.

The query is slow because it scans many rows, returns every column through `SELECT *`, and sorts a large unread result set. With 5,000,000 notifications, a missing compound index will force the database to filter and sort too much data.

Recommended index:

```sql
CREATE INDEX idx_student_unread_created
ON student_notifications (student_id, is_read, created_at DESC);
```

If ordering depends on the notification creation time in the joined table, denormalize `created_at` into `student_notifications` at fan-out time or use an index that supports the join path. The impact is much faster unread fetches and lower database CPU, with the cost of extra index storage and slower writes.

Adding indexes on every column is poor advice. Indexes speed selected read patterns, but they consume storage, slow inserts and updates, increase vacuum/maintenance work, and may still not match multi-column filter/order queries.

Students who got a placement notification in the last 7 days:

```sql
SELECT DISTINCT s.id, s.roll_no, s.email
FROM students s
JOIN student_notifications sn ON sn.student_id = s.id
JOIN notifications n ON n.id = sn.notification_id
WHERE n.notification_type = 'Placement'
  AND n.created_at >= NOW() - INTERVAL '7 days';
```

# Stage 4

Fetching notifications from the database on every page load should be replaced with layered reads:

- Cache unread counts and recent notification lists in Redis with short TTLs.
- Use WebSocket push for newly created notifications.
- Use cursor pagination instead of loading all unread records.
- Add client-side stale-while-revalidate behavior so cached data appears instantly while the app refreshes in the background.
- Split read and write workloads with read replicas when traffic grows.

Tradeoffs:

- Redis reduces database load, but introduces cache invalidation and another service to operate.
- WebSockets improve user experience, but require connection management and fallback behavior.
- Pagination reduces query cost, but the frontend must handle cursors.
- Read replicas scale reads, but data may lag slightly behind the primary.

# Stage 5

The pseudocode is slow and fragile because it processes 50,000 students sequentially, mixes email sending with database writes, has no retry policy, has no idempotency key, and can leave inconsistent state when the email API fails midway.

If `send_email` failed for 200 students, record those attempts as failed, retry them with exponential backoff, and expose the failure count to operations. Do not rerun the whole batch blindly, because that can duplicate messages for students who already received email.

Saving to the database and sending email should not happen in the same synchronous loop. First persist the notification campaign and recipient intent transactionally. Then workers send email and push messages asynchronously. This gives durable state, retries, and faster API response time.

Revised pseudocode:

```text
function notify_all(student_ids, message):
    campaign_id = create_campaign(message, channels=["email", "in_app"])

    begin_transaction()
    for chunk in chunks(student_ids, 1000):
        bulk_insert_student_notifications(campaign_id, chunk, status="queued")
        bulk_insert_delivery_jobs(campaign_id, chunk, channel="email", status="queued")
        bulk_insert_delivery_jobs(campaign_id, chunk, channel="in_app", status="queued")
    commit_transaction()

    enqueue_campaign(campaign_id)
    return { campaign_id, status: "accepted" }

worker process_delivery_job(job):
    if job.idempotency_key already completed:
        acknowledge(job)
        return

    try:
        if job.channel == "email":
            provider_id = send_email(job.student_id, job.message)
        if job.channel == "in_app":
            push_to_app(job.student_id, job.message)

        mark_job_sent(job.id, provider_id)
    catch transient_error:
        retry_with_backoff(job)
    catch permanent_error:
        mark_job_failed(job.id, permanent_error.message)
```

# Stage 6

The implementation is included in:

- `notification_app_be/src/priority.js`
- `notification_app_be/src/notificationClient.js`
- `notification_app_be/src/server.js`
- `notification_app_fe/src/App.tsx`

The backend fetches the protected notification API at request time, does not store notifications, and does not manually create notification records. It ranks notifications by:

1. Type weight: `Placement = 3`, `Result = 2`, `Event = 1`
2. Timestamp descending for recency
3. ID as a deterministic tie-breaker

Run:

```bash
set EVALUATION_ACCESS_TOKEN=<token>
npm run dev:backend
npm run dev
```

Then open the frontend and capture the desktop and mobile output screenshots. The backend output can also be verified with:

```bash
curl "http://127.0.0.1:3001/api/priority-notifications?limit=10"
```
