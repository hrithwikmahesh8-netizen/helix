// Notifications + announcements (all authenticated roles)
import { Router } from "express";
import { z, validate, idParam } from "../middleware/validate.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { query, one } from "../db/pool.js";
import { asyncH, ok, HttpError, pageParams } from "../utils/helpers.js";
import { audit } from "../services/audit.js";
import { notify } from "../services/notify.js";

const router = Router();

router.get(
  "/notifications",
  authenticate,
  asyncH(async (req, res) => {
    const { page, limit, offset } = pageParams(req.query, 30);
    const rows = await query(
      "SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
      [req.user.id, limit, offset],
    );
    const unread = await one(
      "SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0",
      [req.user.id],
    );
    ok(res, {
      unread: unread.n,
      page,
      notifications: rows.map((n) => ({
        id: n.id,
        title: n.title,
        message: n.message,
        type: n.type,
        link: n.link,
        read: !!n.is_read,
        createdAt: n.created_at,
      })),
    });
  }),
);
router.post(
  "/notifications/read-all",
  authenticate,
  asyncH(async (req, res) => {
    await query("UPDATE notifications SET is_read = 1 WHERE user_id = ?", [req.user.id]);
    ok(res, { message: "All marked as read" });
  }),
);
router.patch(
  "/notifications/:id/read",
  authenticate,
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?", [
      req.params.id,
      req.user.id,
    ]);
    if (!r.affectedRows) throw new HttpError(404, "Notification not found");
    ok(res, { message: "Marked as read" });
  }),
);

router.get(
  "/announcements",
  authenticate,
  asyncH(async (req, res) => {
    const role = req.user.role;
    const rows = await query(
      `SELECT a.*, u.name AS author FROM announcements a JOIN users u ON u.id = a.created_by
     WHERE ${role === "student" ? "a.audience IN ('all','student')" : role === "hr" ? "a.audience IN ('all','hr')" : "1=1"} ORDER BY a.created_at DESC, a.id DESC LIMIT 100`,
    );
    ok(res, {
      announcements: rows.map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        audience: a.audience,
        author: a.author,
        createdAt: a.created_at,
      })),
    });
  }),
);
router.post(
  "/announcements",
  authenticate,
  requireRole("placement", "admin"),
  validate(
    z.object({
      title: z.string().trim().min(3).max(200),
      body: z.string().trim().min(3).max(4000),
      audience: z.enum(["all", "student", "hr"]).default("all"),
    }),
  ),
  asyncH(async (req, res) => {
    const b = req.body;
    const r = await query(
      "INSERT INTO announcements (title, body, audience, created_by) VALUES (?,?,?,?)",
      [b.title, b.body, b.audience, req.user.id],
    );
    const targets = await query(
      `SELECT id FROM users WHERE status='active' AND role IN (${b.audience === "all" ? "'student','hr'" : b.audience === "student" ? "'student'" : "'hr'"})`,
    );
    for (const t of targets)
      await notify(
        t.id,
        `Announcement: ${b.title}`.slice(0, 160),
        b.body.slice(0, 300),
        "announcement",
        "/announcements",
      );
    await audit(req, "announcement.create", "announcement", r.insertId, b.title);
    ok(res, { id: r.insertId }, 201);
  }),
);
router.delete(
  "/announcements/:id",
  authenticate,
  requireRole("placement", "admin"),
  idParam(),
  asyncH(async (req, res) => {
    const r = await query("DELETE FROM announcements WHERE id = ?", [req.params.id]);
    if (!r.affectedRows) throw new HttpError(404, "Announcement not found");
    await audit(req, "announcement.delete", "announcement", req.params.id);
    ok(res, { message: "Announcement deleted" });
  }),
);

export default router;
