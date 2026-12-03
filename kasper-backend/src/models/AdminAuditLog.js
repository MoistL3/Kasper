const mongoose = require('mongoose');

const adminAuditLogSchema = new mongoose.Schema(
    {
        admin: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        adminEmail: { type: String, required: true },
        action: { type: String, required: true, maxlength: 50 },
        targetUser: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    },
    { timestamps: { createdAt: true, updatedAt: false } }
);

adminAuditLogSchema.index({ createdAt: -1 });
adminAuditLogSchema.index({ targetUser: 1, createdAt: -1 });

const AdminAuditLog = mongoose.model('AdminAuditLog', adminAuditLogSchema);
module.exports = { AdminAuditLog };