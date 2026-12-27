export const OPENAPI_SPEC = {
    openapi: '3.1.0',
    info: {
        title: 'SpendWise API',
        version: '2.1.0',
        description:
            'Enterprise REST API for SpendWise — multi-user isolated personal finance, budgets, forecasts, Excel import/export, Splitwise group sync, Event Planner with vendor/token/item breakdowns, broadcast notifications, and shareable read-only reports.',
        license: { name: 'MIT' },
    },
    servers: [
        { url: '/', description: 'Current server (local / Docker / production)' },
        { url: 'http://localhost:4000', description: 'Local NestJS backend' },
    ],
    tags: [
        { name: 'Meta & Health', description: 'Service status & NestJS runtime metadata' },
        { name: 'Auth', description: 'Signup, signin, sessions, profile & account deletion' },
        { name: 'Categories', description: 'System & custom expense categories' },
        { name: 'Expenses', description: 'CRUD, filtering, pagination, CSV export & bulk Excel import' },
        { name: 'Plans', description: 'Monthly 50/30/20 budgets & planned bills' },
        { name: 'Forecasts', description: 'Day / Week / Month / Year upcoming spend roadmap (/future & /forecasts)' },
        { name: 'Recurring', description: 'Monthly recurring bill templates' },
        { name: 'Insights', description: 'Health score, cashflow report, wallets & budget alerts' },
        { name: 'Settings', description: 'User currency, theme & workspace preferences' },
        { name: 'Backup', description: 'Full JSON v2 export, restore, reset & demo seeding' },
        { name: 'Splitwise', description: 'Shared groups, multi-method splits, verification & multi-event settlement' },
        { name: 'Events', description: 'Event templates, vendors, token advances, itemized breakdowns, guests & tasks' },
        { name: 'Notifications', description: 'Cross-user broadcast notifications' },
        { name: 'Shared Reports', description: 'Read-only public snapshot links with expiry & revoke' },
    ],
    components: {
        securitySchemes: {
            cookieAuth: { type: 'apiKey', in: 'cookie', name: 'sw_session' },
            bearerAuth: { type: 'http', scheme: 'bearer' },
        },
        schemas: {
            OkEnvelope: {
                type: 'object',
                properties: { data: { description: 'Response payload' } },
            },
            ErrorEnvelope: {
                type: 'object',
                properties: {
                    error: {
                        type: 'object',
                        properties: {
                            code: { type: 'string' },
                            message: { type: 'string' },
                        },
                    },
                },
            },
        },
    },
    paths: {
        '/api/v1/health': {
            get: { tags: ['Meta & Health'], summary: 'Health check with active workspace stats', responses: { '200': { description: 'Healthy' } } },
        },
        '/api/v1/meta': {
            get: { tags: ['Meta & Health'], summary: 'NestJS runtime metadata', responses: { '200': { description: 'Service metadata' } } },
        },
        '/api/openapi.json': {
            get: { tags: ['Meta & Health'], summary: 'Machine-readable OpenAPI 3.1 spec', responses: { '200': { description: 'OpenAPI JSON' } } },
        },

        // Auth
        '/api/v1/auth/me': { get: { tags: ['Auth'], summary: 'Get current session user', responses: { '200': { description: 'Session status' } } } },
        '/api/v1/auth/signup': { post: { tags: ['Auth'], summary: 'Create user account with isolated SQLite DB', responses: { '201': { description: 'Created' } } } },
        '/api/v1/auth/signin': { post: { tags: ['Auth'], summary: 'Sign in & create HttpOnly session cookie', responses: { '200': { description: 'Signed in' } } } },
        '/api/v1/auth/signout': { post: { tags: ['Auth'], summary: 'Sign out current session', responses: { '200': { description: 'Signed out' } } } },
        '/api/v1/auth/profile': { patch: { tags: ['Auth'], summary: 'Update user name/profile', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Updated' } } } },
        '/api/v1/auth/change-password': { post: { tags: ['Auth'], summary: 'Change password & revoke other sessions', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Password updated' } } } },
        '/api/v1/auth/sessions': { get: { tags: ['Auth'], summary: 'List active sessions', security: [{ cookieAuth: [] }], responses: { '200': { description: 'Session list' } } } },
        '/api/v1/auth/sessions/{id}': { delete: { tags: ['Auth'], summary: 'Revoke a specific session', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Revoked' } } } },
        '/api/v1/auth/signout-others': { post: { tags: ['Auth'], summary: 'Revoke all other active sessions', responses: { '200': { description: 'Revoked' } } } },
        '/api/v1/auth/account': { delete: { tags: ['Auth'], summary: 'Delete account and isolated DB', responses: { '200': { description: 'Deleted' } } } },

        // Categories
        '/api/v1/categories': {
            get: { tags: ['Categories'], summary: 'List all grouped categories', responses: { '200': { description: 'Categories list' } } },
            post: { tags: ['Categories'], summary: 'Create custom category', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/categories/{id}': {
            get: { tags: ['Categories'], summary: 'Get category by ID', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Category' } } },
            patch: { tags: ['Categories'], summary: 'Update custom category', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Categories'], summary: 'Delete custom category (with optional reassignment)', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },

        // Expenses
        '/api/v1/expenses': {
            get: {
                tags: ['Expenses'],
                summary: 'List expenses with filtering, search, sorting & pagination',
                parameters: [
                    { name: 'month', in: 'query', schema: { type: 'string' } },
                    { name: 'from', in: 'query', schema: { type: 'string' } },
                    { name: 'to', in: 'query', schema: { type: 'string' } },
                    { name: 'category', in: 'query', schema: { type: 'string' } },
                    { name: 'paymentMode', in: 'query', schema: { type: 'string' } },
                    { name: 'search', in: 'query', schema: { type: 'string' } },
                    { name: 'page', in: 'query', schema: { type: 'integer' } },
                    { name: 'limit', in: 'query', schema: { type: 'integer' } },
                ],
                responses: { '200': { description: 'Paginated expenses + totalAmount' } },
            },
            post: { tags: ['Expenses'], summary: 'Create expense', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/expenses/export/csv': { get: { tags: ['Expenses'], summary: 'Export filtered expenses as CSV', responses: { '200': { description: 'CSV file' } } } },
        '/api/v1/expenses/import/bulk': { post: { tags: ['Expenses'], summary: 'Atomically bulk-import Excel/CSV expenses with duplicate detection', responses: { '201': { description: 'Import summary' } } } },
        '/api/v1/expenses/{id}': {
            get: { tags: ['Expenses'], summary: 'Get expense by ID', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Expense' } } },
            patch: { tags: ['Expenses'], summary: 'Update expense', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Expenses'], summary: 'Delete expense', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },

        // Plans
        '/api/v1/plans/{monthKey}': {
            get: { tags: ['Plans'], summary: 'Get monthly plan & actual spend vs budget', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Plan' } } },
            put: { tags: ['Plans'], summary: 'Save monthly income, savings target & category budgets', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Saved' } } },
        },
        '/api/v1/plans/{monthKey}/auto-plan': { post: { tags: ['Plans'], summary: 'Generate 50/30/20 auto-plan', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Generated plan' } } } },
        '/api/v1/plans/{monthKey}/copy-previous': { post: { tags: ['Plans'], summary: 'Copy previous month budget', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Copied' } } } },
        '/api/v1/plans/{monthKey}/apply-recurring': { post: { tags: ['Plans'], summary: 'Apply recurring templates idempotently', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Applied' } } } },
        '/api/v1/plans/{monthKey}/items': { post: { tags: ['Plans'], summary: 'Add planned bill item', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Created' } } } },
        '/api/v1/plans/{monthKey}/items/{itemId}': {
            patch: { tags: ['Plans'], summary: 'Update planned bill item', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }, { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Plans'], summary: 'Delete planned bill item', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }, { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/plans/{monthKey}/items/{itemId}/mark-paid': { post: { tags: ['Plans'], summary: 'Atomically mark planned item paid & link expense', parameters: [{ name: 'monthKey', in: 'path', required: true, schema: { type: 'string' } }, { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Paid & linked' } } } },

        // Forecasts (alias: /api/v1/future)
        '/api/v1/forecasts/forecast': { get: { tags: ['Forecasts'], summary: 'Cashflow forecast across Day / Week / Month / Year (alias: /future/forecast)', responses: { '200': { description: 'Forecast data' } } } },
        '/api/v1/forecasts': {
            get: { tags: ['Forecasts'], summary: 'List scheduled forecast items (alias: /future)', responses: { '200': { description: 'Items list' } } },
            post: { tags: ['Forecasts'], summary: 'Create forecast item', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/forecasts/copy-to-budget': { post: { tags: ['Forecasts'], summary: 'Copy month forecast items into Budgets', responses: { '200': { description: 'Copied' } } } },
        '/api/v1/forecasts/{id}': {
            get: { tags: ['Forecasts'], summary: 'Get forecast item', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Item' } } },
            patch: { tags: ['Forecasts'], summary: 'Update forecast item', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Forecasts'], summary: 'Delete forecast item', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/forecasts/{id}/convert': { post: { tags: ['Forecasts'], summary: 'Convert forecast item into logged expense', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Converted' } } } },

        // Recurring
        '/api/v1/recurring': {
            get: { tags: ['Recurring'], summary: 'List recurring templates', responses: { '200': { description: 'List' } } },
            post: { tags: ['Recurring'], summary: 'Create recurring template', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/recurring/{id}': {
            patch: { tags: ['Recurring'], summary: 'Update recurring template', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Recurring'], summary: 'Delete recurring template', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },

        // Insights
        '/api/v1/insights/dashboard': { get: { tags: ['Insights'], summary: 'Overview dashboard KPIs & charts', parameters: [{ name: 'month', in: 'query', schema: { type: 'string' } }], responses: { '200': { description: 'Dashboard data' } } } },
        '/api/v1/insights': { get: { tags: ['Insights'], summary: 'Monthly insights report & health score', parameters: [{ name: 'month', in: 'query', schema: { type: 'string' } }], responses: { '200': { description: 'Insights report' } } } },
        '/api/v1/insights/wallets': { get: { tags: ['Insights'], summary: 'Spend grouped by payment mode/wallet', responses: { '200': { description: 'Wallets summary' } } } },
        '/api/v1/insights/notifications': { get: { tags: ['Insights'], summary: 'Budget pace & upcoming bill alerts', responses: { '200': { description: 'Alerts' } } } },

        // Settings & Backup
        '/api/v1/settings': {
            get: { tags: ['Settings'], summary: 'Get workspace settings', responses: { '200': { description: 'Settings' } } },
            put: { tags: ['Settings'], summary: 'Update workspace settings', responses: { '200': { description: 'Updated' } } },
        },
        '/api/v1/backup/stats': { get: { tags: ['Backup'], summary: 'Database record counts', responses: { '200': { description: 'Stats' } } } },
        '/api/v1/backup/export': { get: { tags: ['Backup'], summary: 'Export full v2 JSON backup', responses: { '200': { description: 'Backup payload' } } } },
        '/api/v1/backup/import': { post: { tags: ['Backup'], summary: 'Restore v2/v1 JSON backup', responses: { '200': { description: 'Imported' } } } },
        '/api/v1/backup/reset': { post: { tags: ['Backup'], summary: 'Reset current workspace data', responses: { '200': { description: 'Reset' } } } },
        '/api/v1/backup/seed-demo': { post: { tags: ['Backup'], summary: 'Seed sample demo data', responses: { '200': { description: 'Seeded' } } } },

        // Splitwise
        '/api/v1/splits/groups': {
            get: { tags: ['Splitwise'], summary: 'List split groups', responses: { '200': { description: 'Groups' } } },
            post: { tags: ['Splitwise'], summary: 'Create split group & notify invited members', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/splits/groups/{id}': {
            get: { tags: ['Splitwise'], summary: 'Get split group details & balances', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Group' } } },
            delete: { tags: ['Splitwise'], summary: 'Delete split group', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/splits/groups/{id}/members': { post: { tags: ['Splitwise'], summary: 'Add member to group', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Member added' } } } },
        '/api/v1/splits/groups/{id}/expenses': { post: { tags: ['Splitwise'], summary: 'Add shared expense (equal/exact/percent/shares)', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Created' } } } },
        '/api/v1/splits/groups/{id}/expenses/{expId}': { delete: { tags: ['Splitwise'], summary: 'Delete shared expense', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'expId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } } },
        '/api/v1/splits/expenses/{expId}/shares/{shareId}/verify': { post: { tags: ['Splitwise'], summary: 'Verify or dispute a share & broadcast notification', parameters: [{ name: 'expId', in: 'path', required: true, schema: { type: 'string' } }, { name: 'shareId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } } },
        '/api/v1/splits/groups/{id}/settlements': { post: { tags: ['Splitwise'], summary: 'Record settlement payment', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Recorded' } } } },
        '/api/v1/splits/settle-preview': { post: { tags: ['Splitwise'], summary: 'Multi-event minimum-cash-flow settlement preview', responses: { '200': { description: 'Simplified transfers' } } } },

        // Events
        '/api/v1/events/templates': { get: { tags: ['Events'], summary: 'List event occasion templates', responses: { '200': { description: 'Templates' } } } },
        '/api/v1/events': {
            get: { tags: ['Events'], summary: 'List events', responses: { '200': { description: 'Events' } } },
            post: { tags: ['Events'], summary: 'Create event from template', responses: { '201': { description: 'Created' } } },
        },
        '/api/v1/events/{id}': {
            get: { tags: ['Events'], summary: 'Get event details', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Event' } } },
            patch: { tags: ['Events'], summary: 'Update event title, date, location, budget, status', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Events'], summary: 'Delete event', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/events/{id}/budget': { post: { tags: ['Events'], summary: 'Add spending item with vendor, token advance & itemized breakdown', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Created' } } } },
        '/api/v1/events/{id}/budget/{itemId}': {
            patch: { tags: ['Events'], summary: 'Update spending item, vendor contact, token advance & lineItems', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Events'], summary: 'Delete spending item', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'itemId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/events/{id}/guests': { post: { tags: ['Events'], summary: 'Add guest to RSVP list', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Created' } } } },
        '/api/v1/events/{id}/guests/{guestId}': {
            patch: { tags: ['Events'], summary: 'Update guest RSVP status', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'guestId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Events'], summary: 'Remove guest', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'guestId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/events/{id}/tasks': { post: { tags: ['Events'], summary: 'Add checklist task', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Created' } } } },
        '/api/v1/events/{id}/tasks/{taskId}': {
            patch: { tags: ['Events'], summary: 'Toggle task completion', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Updated' } } },
            delete: { tags: ['Events'], summary: 'Delete task', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }, { name: 'taskId', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
        },
        '/api/v1/events/{id}/sync-splitwise': { post: { tags: ['Events'], summary: 'Link event & push paid items to Splitwise', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '201': { description: 'Synced' } } } },

        // Notifications & Shared Reports
        '/api/v1/notifications/collab': { get: { tags: ['Notifications'], summary: 'List broadcast Splitwise/Event notifications', responses: { '200': { description: 'Notifications' } } } },
        '/api/v1/notifications/collab/read-all': { post: { tags: ['Notifications'], summary: 'Mark all collab notifications read', responses: { '200': { description: 'Marked read' } } } },
        '/api/v1/notifications/collab/{id}/read': { post: { tags: ['Notifications'], summary: 'Mark one notification read', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Marked read' } } } },
        '/api/v1/reports/shared': { get: { tags: ['Shared Reports'], summary: 'List my shareable report links', responses: { '200': { description: 'Links list' } } } },
        '/api/v1/reports/share': { post: { tags: ['Shared Reports'], summary: 'Create read-only snapshot share link', responses: { '201': { description: 'Share token created' } } } },
        '/api/v1/reports/shared/{token}': { delete: { tags: ['Shared Reports'], summary: 'Revoke shared report link', parameters: [{ name: 'token', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Revoked' } } } },
        '/api/v1/reports/public/{token}': { get: { tags: ['Shared Reports'], summary: 'Public read-only snapshot view (no auth required)', parameters: [{ name: 'token', in: 'path', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Report snapshot' }, '404': { description: 'Invalid, expired, or revoked' } } } },
    },
} as const;

export function renderSwaggerUiHtml(specUrl = '/api/openapi.json'): string {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SpendWise API Dashboard — Swagger UI</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5.20.1/swagger-ui.css" crossorigin="anonymous" />
  <style>
    body { margin: 0; background: #090e1a; }
    .topbar { background: #0f172a !important; }
    .swagger-ui .topbar .download-url-wrapper .select-label select { border-color: #14b8a6; }
  </style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5.20.1/swagger-ui-bundle.js" crossorigin="anonymous"></script>
  <script>
    window.ui = SwaggerUIBundle({
      url: ${JSON.stringify(specUrl)},
      dom_id: '#swagger-ui',
      deepLinking: true,
      presets: [SwaggerUIBundle.presets.apis],
      layout: 'BaseLayout',
      tryItOutEnabled: true,
    });
  </script>
</body>
</html>`;
}
