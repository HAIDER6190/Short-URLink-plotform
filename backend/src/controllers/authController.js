const authService = require("../services/authService");

async function register(req, res, next) {
    try {
        const result = await authService.register(req.body || {});
        return res.status(201).json({
            success: true,
            message: "Account created successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

async function login(req, res, next) {
    try {
        const result = await authService.login(req.body || {});
        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

async function checkVerificationStatus(req, res, next) {
    try {
        const authHeader = req.get("authorization");
        const bearerToken =
            authHeader && authHeader.startsWith("Bearer ")
                ? authHeader.slice(7).trim()
                : null;
        const idToken = req.body?.idToken || bearerToken;

        const result = await authService.checkVerificationStatus({ idToken });
        return res.status(200).json({
            success: true,
            message: result.emailVerified
                ? "Email address is verified."
                : "Email address is not yet verified.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = { register, login, checkVerificationStatus };
