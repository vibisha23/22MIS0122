export const config = {
  port: Number(process.env.PORT || 3001),
  notificationApiUrl:
    process.env.NOTIFICATION_API_URL ||
    'http://4.224.186.213/evaluation-service/notifications',
  accessToken: process.env.EVALUATION_ACCESS_TOKEN || '',
}
