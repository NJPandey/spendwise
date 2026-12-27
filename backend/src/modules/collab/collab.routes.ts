import { Router, type Request } from 'express';
import { z } from 'zod';
import { isValidDateKey } from '../../shared/date.js';
import { NotFoundError } from '../../shared/errors.js';
import { asyncHandler, sendOk, validate } from '../../shared/http.js';
import { GUEST_ACTOR, type ActorContext, type CollabService } from './collab.service.js';

const optionalEmailSchema = z
    .string()
    .trim()
    .max(120)
    .refine((val) => val === '' || z.string().email().safeParse(val).success, 'Invalid email address')
    .optional()
    .default('');

const createGroupSchema = z.object({
    name: z.string().trim().min(1).max(80),
    type: z.enum(['trip', 'room', 'event', 'family', 'office', 'other']).default('trip'),
    currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
    description: z.string().trim().max(300).optional().default(''),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#0D9488'),
    linkedEventId: z.string().nullable().optional(),
    members: z.array(
        z.object({
            name: z.string().trim().min(1).max(60),
            email: optionalEmailSchema,
            phone: z.string().trim().max(30).optional().default(''),
        }),
    ).default([]),
});

const addMemberSchema = z.object({
    name: z.string().trim().min(1).max(60),
    email: optionalEmailSchema,
    phone: z.string().trim().max(30).optional().default(''),
});

const addExpenseSchema = z.object({
    title: z.string().trim().min(1).max(120),
    amount: z.coerce.number().finite().positive().max(1_000_000_000),
    category: z.string().trim().optional().default('others'),
    paidByMemberId: z.string().trim().min(1),
    splitMethod: z.enum(['equal', 'exact', 'percent', 'shares']).default('equal'),
    date: z.string().refine(isValidDateKey, 'Invalid date'),
    notes: z.string().trim().max(500).optional().default(''),
    allocations: z.array(
        z.object({
            memberId: z.string().trim().min(1),
            value: z.coerce.number().finite().min(0).optional(),
        }),
    ).min(1),
});

const verifyShareSchema = z.object({
    status: z.enum(['verified', 'disputed']),
    note: z.string().trim().max(300).optional().default(''),
});

const settlementSchema = z.object({
    fromMemberId: z.string().trim().min(1),
    toMemberId: z.string().trim().min(1),
    amount: z.coerce.number().finite().positive(),
    date: z.string().refine(isValidDateKey, 'Invalid date').optional(),
    method: z.enum(['upi', 'card', 'netbanking', 'cash', 'wallet']).optional().default('upi'),
    notes: z.string().trim().max(300).optional().default(''),
});

const multiSettleSchema = z.object({
    groupIds: z.array(z.string().min(1)).default([]),
    expenseIds: z.array(z.string().min(1)).optional(),
});

const createEventSchema = z.object({
    title: z.string().trim().min(1).max(100),
    type: z.enum(['wedding', 'birthday', 'ceremonial', 'kitty_party', 'anniversary', 'housewarming', 'baby_shower', 'custom']).default('birthday'),
    eventDate: z.string().refine(isValidDateKey, 'Invalid event date'),
    location: z.string().trim().max(160).optional().default(''),
    guestTarget: z.coerce.number().int().min(1).max(10000).optional(),
    budgetTotal: z.coerce.number().finite().min(0).optional(),
    currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).optional().default('INR'),
    description: z.string().trim().max(400).optional().default(''),
    applyTemplate: z.boolean().optional().default(true),
    collaborators: z.array(
        z.object({
            name: z.string().trim().min(1).max(60),
            email: optionalEmailSchema,
        }),
    ).optional().default([]),
});

const lineItemSchema = z.object({
    id: z.string().optional(),
    name: z.string().trim().min(1).max(120),
    qty: z.coerce.number().finite().positive().max(100000).default(1),
    unitPrice: z.coerce.number().finite().min(0).max(1_000_000_000).default(0),
    notes: z.string().trim().max(200).optional().default(''),
});

const budgetItemSchema = z.object({
    category: z.string().trim().min(1).max(40),
    title: z.string().trim().min(1).max(120),
    plannedAmount: z.coerce.number().finite().min(0),
    actualAmount: z.coerce.number().finite().min(0).optional().default(0),
    advanceAmount: z.coerce.number().finite().min(0).optional().default(0),
    advancePaidDate: z.string().nullable().optional(),
    advanceMode: z.enum(['upi', 'card', 'netbanking', 'cash', 'wallet', 'cheque']).optional().default('upi'),
    dueDate: z.string().nullable().optional(),
    vendorName: z.string().trim().max(80).optional().default(''),
    vendorPhone: z.string().trim().max(30).optional().default(''),
    vendorEmail: optionalEmailSchema,
    vendorAddress: z.string().trim().max(200).optional().default(''),
    lineItems: z.array(lineItemSchema).optional().default([]),
    status: z.enum(['planned', 'booked', 'deposit_paid', 'paid']).optional().default('planned'),
    assignedTo: z.string().trim().max(60).optional().default(''),
    notes: z.string().trim().max(500).optional().default(''),
});

const guestSchema = z.object({
    name: z.string().trim().min(1).max(60),
    email: optionalEmailSchema,
    phone: z.string().trim().max(30).optional().default(''),
    groupTag: z.string().trim().max(40).optional().default('Family'),
    plusOnes: z.coerce.number().int().min(0).max(20).optional().default(0),
    rsvpStatus: z.enum(['invited', 'confirmed', 'maybe', 'declined']).optional().default('invited'),
    notes: z.string().trim().max(200).optional().default(''),
});

const taskSchema = z.object({
    title: z.string().trim().min(1).max(160),
    dueDate: z.string().nullable().optional(),
    assignedTo: z.string().trim().max(60).optional().default(''),
    priority: z.enum(['high', 'normal', 'low']).optional().default('normal'),
});

const eventPatchSchema = z.object({
    title: z.string().trim().min(1).max(100).optional(),
    type: z.enum(['wedding', 'birthday', 'ceremonial', 'kitty_party', 'anniversary', 'housewarming', 'baby_shower', 'custom']).optional(),
    eventDate: z.string().refine(isValidDateKey, 'Invalid event date').optional(),
    location: z.string().trim().max(160).optional(),
    guestTarget: z.coerce.number().int().min(1).max(10000).optional(),
    budgetTotal: z.coerce.number().finite().min(0).optional(),
    description: z.string().trim().max(400).optional(),
    status: z.enum(['planning', 'active', 'completed', 'cancelled']).optional(),
});

const budgetItemPatchSchema = budgetItemSchema.partial();

const guestPatchSchema = z.object({
    rsvpStatus: z.enum(['invited', 'confirmed', 'maybe', 'declined']),
});

const taskPatchSchema = z.object({
    completed: z.boolean(),
});

const shareReportSchema = z.object({
    reportType: z.enum(['monthly_expense', 'event_plan', 'split_settlement']),
    title: z.string().trim().min(1).max(140),
    subtitle: z.string().trim().max(200).optional().default(''),
    expiresInDays: z.coerce.number().int().min(1).max(365).nullable().optional(),
    payload: z.unknown(),
});

export function createCollabRouter(
    getActor: (req: Request) => { service: CollabService; actor: ActorContext },
    getPublicServices?: () => CollabService[],
): Router {
    const router = Router();

    // ---- Splitwise ----
    router.get('/splits/groups', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.listGroups(actor));
    }));

    router.get('/splits/groups/:id', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.getGroup(actor, String(req.params.id)));
    }));

    router.post('/splits/groups', validate(createGroupSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.createGroup(actor, req.body), 201);
    }));

    router.delete('/splits/groups/:id', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteGroup(actor, String(req.params.id)));
    }));

    router.post('/splits/groups/:id/members', validate(addMemberSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.addMember(actor, String(req.params.id), req.body), 201);
    }));

    router.post('/splits/groups/:id/expenses', validate(addExpenseSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.addExpense(actor, String(req.params.id), req.body), 201);
    }));

    router.delete('/splits/groups/:id/expenses/:expId', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteExpense(actor, String(req.params.id), String(req.params.expId)));
    }));

    router.post('/splits/expenses/:expId/shares/:shareId/verify', validate(verifyShareSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.verifyShare(actor, String(req.params.expId), String(req.params.shareId), req.body));
    }));

    router.post('/splits/groups/:id/settlements', validate(settlementSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.recordSettlement(actor, String(req.params.id), req.body), 201);
    }));

    router.post('/splits/settle-preview', validate(multiSettleSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.computeBalancesForGroups(actor, req.body.groupIds, req.body.expenseIds));
    }));

    // ---- Events ----
    router.get('/events/templates', asyncHandler(async (req, res) => {
        const { service } = getActor(req);
        sendOk(res, service.getEventTemplates());
    }));

    router.get('/events', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.listEvents(actor));
    }));

    router.get('/events/:id', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.getEvent(actor, String(req.params.id)));
    }));

    router.post('/events', validate(createEventSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.createEvent(actor, req.body), 201);
    }));

    router.patch('/events/:id', validate(eventPatchSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.updateEvent(actor, String(req.params.id), req.body));
    }));

    router.delete('/events/:id', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteEvent(actor, String(req.params.id)));
    }));

    router.post('/events/:id/budget', validate(budgetItemSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.addBudgetItem(actor, String(req.params.id), req.body), 201);
    }));

    router.patch('/events/:id/budget/:itemId', validate(budgetItemPatchSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.updateBudgetItem(actor, String(req.params.id), String(req.params.itemId), req.body));
    }));

    router.delete('/events/:id/budget/:itemId', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteBudgetItem(actor, String(req.params.id), String(req.params.itemId)));
    }));

    router.post('/events/:id/guests', validate(guestSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.addGuest(actor, String(req.params.id), req.body), 201);
    }));

    router.patch('/events/:id/guests/:guestId', validate(guestPatchSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.updateGuestRsvp(actor, String(req.params.id), String(req.params.guestId), req.body.rsvpStatus));
    }));

    router.delete('/events/:id/guests/:guestId', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteGuest(actor, String(req.params.id), String(req.params.guestId)));
    }));

    router.post('/events/:id/tasks', validate(taskSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.addTask(actor, String(req.params.id), req.body), 201);
    }));

    router.patch('/events/:id/tasks/:taskId', validate(taskPatchSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.toggleTask(actor, String(req.params.id), String(req.params.taskId), req.body.completed));
    }));

    router.delete('/events/:id/tasks/:taskId', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.deleteTask(actor, String(req.params.id), String(req.params.taskId)));
    }));

    router.post('/events/:id/sync-splitwise', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.syncEventToSplitwise(actor, String(req.params.id)), 201);
    }));

    // ---- Broadcast Notifications ----
    router.get('/notifications/collab', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.listNotifications(actor.email));
    }));

    router.post('/notifications/collab/read-all', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.markAllNotificationsRead(actor.email));
    }));

    router.post('/notifications/collab/:id/read', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.markNotificationRead(actor.email, String(req.params.id)));
    }));

    // ---- Shareable Reports ----
    router.get('/reports/shared', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.listMySharedReports(actor));
    }));

    router.post('/reports/share', validate(shareReportSchema, 'body'), asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.createSharedReport(actor, req.body), 201);
    }));

    router.delete('/reports/shared/:token', asyncHandler(async (req, res) => {
        const { service, actor } = getActor(req);
        sendOk(res, service.revokeSharedReport(actor, String(req.params.token)));
    }));

    router.get('/reports/public/:token', asyncHandler(async (req, res) => {
        const token = String(req.params.token);
        const candidates = getPublicServices ? getPublicServices() : [getActor(req).service];
        if (candidates.length === 0) {
            throw new NotFoundError('This shared report link is invalid or has been revoked.');
        }
        let lastErr: unknown;
        for (const svc of candidates) {
            try {
                sendOk(res, svc.getSharedReport(token));
                return;
            } catch (err) {
                lastErr = err;
            }
        }
        throw lastErr ?? new NotFoundError('This shared report link is invalid or has been revoked.');
    }));

    return router;
}

export { GUEST_ACTOR };
