import { query } from '../config/db.js';

export async function recordAuditLog(
  dbClient,
  { actorUser = null, action, resourceType, resourceId = null, summary, metadata = {} }
) {
  const exec = dbClient && typeof dbClient.query === 'function' ? dbClient.query.bind(dbClient) : query;
  const res = await exec(
    `INSERT INTO audit_logs (
       actor_user_id, actor_email, actor_role, action, resource_type, resource_id, summary, metadata
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
     RETURNING id, created_at`,
    [
      actorUser?.id || null,
      actorUser?.email || null,
      actorUser?.role || null,
      action,
      resourceType,
      resourceId ? Number(resourceId) : null,
      summary,
      JSON.stringify(metadata || {}),
    ]
  );
  return res.rows[0];
}

export async function fetchAuditLogsModel({
  resourceType = '',
  action = '',
  search = '',
  page = 1,
  limit = 20,
} = {}) {
  const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
  const safePage = Math.max(Number(page) || 1, 1);
  const offset = (safePage - 1) * safeLimit;

  const conditions = [];
  const params = [];

  if (resourceType) {
    params.push(resourceType.trim());
    conditions.push(`al.resource_type = $${params.length}`);
  }
  if (action) {
    params.push(`%${action.trim()}%`);
    conditions.push(`al.action ILIKE $${params.length}`);
  }
  if (search && search.trim()) {
    params.push(`%${search.trim()}%`);
    conditions.push(
      `(al.summary ILIKE $${params.length} OR al.actor_email ILIKE $${params.length} OR al.action ILIKE $${params.length})`
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await query(
    `SELECT COUNT(*)::int AS total FROM audit_logs al ${whereClause}`,
    params
  );
  const total = countRes.rows[0]?.total || 0;

  params.push(safeLimit, offset);
  const rowsRes = await query(
    `SELECT al.*, u.full_name AS actor_name
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.actor_user_id
     ${whereClause}
     ORDER BY al.created_at DESC, al.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return {
    logs: rowsRes.rows.map((r) => ({
      id: r.id,
      actorUserId: r.actor_user_id || null,
      actorName: r.actor_name || null,
      actorEmail: r.actor_email || null,
      actorRole: r.actor_role || null,
      action: r.action,
      resourceType: r.resource_type,
      resourceId: r.resource_id || null,
      summary: r.summary,
      metadata: r.metadata || {},
      createdAt: r.created_at,
    })),
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(Math.ceil(total / safeLimit), 1),
    },
  };
}
