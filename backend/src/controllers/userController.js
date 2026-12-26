const userService = require("../services/userService");

async function getProfile(req, res, next) {
    try {
        const profile = await userService.getProfile(req.user.id);

        return res.status(200).json({
            success: true,
            data: profile,
        });
    } catch (error) {
        next(error);
    }
}

async function updateProfile(req, res, next) {
    try {
        const profile = await userService.updateProfile(
            req.user.id,
            req.body || {}
        );

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully",
            data: profile,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getProfile,
    updateProfile,
};
