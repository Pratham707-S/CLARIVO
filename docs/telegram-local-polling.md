# Local Telegram polling

Polling is intended for local development only. It uses the existing Telegram
handler, interview service, Gemini provider, source-message persistence, and
EGRR workflow. Polling and webhook modes are mutually exclusive.

Ensure the root `.env` contains a valid `TELEGRAM_BOT_TOKEN`, an empty
`TELEGRAM_WEBHOOK_URL`, and the local database settings. Do not commit `.env`.

Start the API and polling worker from the repository root:

```bash
TELEGRAM_MODE=polling pnpm dev
```

The worker uses Telegram long polling, advances its offset once per update,
retries transport and processing failures within bounded limits, and relies on
the database `TelegramUpdate.updateId` uniqueness check to prevent duplicate AI
processing. The webhook endpoint rejects requests while polling is active.

Stop with `Ctrl-C`, or send a termination signal:

```bash
kill -TERM <api-process-id>
```

The process aborts the active long-poll request, stops accepting new polling
work, closes the HTTP server, and disconnects Prisma. No Telegram webhook is
created or deleted by local polling.
