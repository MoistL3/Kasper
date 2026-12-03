const admin_service = require('../services/admin-service.js');

const send = (res, data) => res.status(200).json({ status: 'success', data });

const get_stats = async (req, res) => send(res, { stats: await admin_service.get_stats() });

const list_users = async (req, res) => send(res, await admin_service.list_users(req.query));

const get_user = async (req, res) => send(res, await admin_service.get_user_detail(req.params.id));

const set_user_status = async (req, res) =>
    send(res, {
        user: await admin_service.set_user_active(req.user, req.params.id, req.body?.isActive),
    });

const list_user_folders = async (req, res) =>
    send(res, { folders: await admin_service.list_user_folders(req.params.id) });

const list_user_files = async (req, res) =>
    send(res, await admin_service.list_user_files(req.params.id, req.params.folderId));

const list_user_tasks = async (req, res) =>
    send(res, { tasks: await admin_service.list_user_tasks(req.params.id) });

const get_user_schedule = async (req, res) =>
    send(res, { schedule: await admin_service.get_user_schedule(req.params.id) });

const list_user_reviews = async (req, res) =>
    send(res, { reviews: await admin_service.list_user_reviews(req.params.id) });

const get_audit_log = async (req, res) =>
    send(res, { entries: await admin_service.list_audit_log() });

module.exports = {
    get_stats,
    list_users,
    get_user,
    set_user_status,
    list_user_folders,
    list_user_files,
    list_user_tasks,
    get_user_schedule,
    list_user_reviews,
    get_audit_log,
};