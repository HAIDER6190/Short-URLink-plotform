const User = require("../models/user");

/**
 * Require the authenticated user to have the 'admin' role.
 *
 * MUST be placed after requireAuth (which sets req.user.id).
 */
async function requireAdmin(req, res, next) {
    try {
        const user = await User.findById(req.user.id);

        if (!user || user.role !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Admin access required",
            });
        }

        // Attach role for downstream use
        req.user.role = user.role;
        return next();
    } catch (error) {
        return next(error);
    }
}

module.exports = { requireAdmin };

