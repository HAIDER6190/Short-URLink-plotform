const User = require("../models/user.js");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

async function getProfile(userId) {
    const user = await User.findById(userId);

    if (!user) {
        throw createError("User not found", 404);
    }

    if (!user.is_active) {
        throw createError("This account is inactive", 403);
    }

    return {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        isActive: user.is_active,
        role: user.role,
        emailVerified: Boolean(user.email_verified),
        emailVerifiedAt: user.email_verified_at || null,
        createdAt: user.created_at,
    };
}

async function updateProfile(userId, { fullName, email }) {
    if (fullName !== undefined) {
        if (typeof fullName !== "string" || !fullName.trim()) {
            throw createError("Full name cannot be empty", 400);
        }

        fullName = fullName.trim();

        if (fullName.length > 100) {
            throw createError(
                "Full name must be between 1 and 100 characters",
                400
            );
        }
    }

    if (email !== undefined) {
        if (typeof email !== "string" || !email.trim()) {
            throw createError("Email cannot be empty", 400);
        }

        email = email.trim().toLowerCase();

        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            throw createError("Enter a valid email address", 400);
        }

        // Check if the new email is already taken by another user.
        const existing = await User.findByEmail(email);

        if (existing && existing.id !== userId) {
            throw createError(
                "An account with this email already exists",
                409
            );
        }
    }

    if (fullName === undefined && email === undefined) {
        throw createError(
            "Provide at least one field to update (fullName or email)",
            400
        );
    }

    let user;

    try {
        user = await User.updateById(userId, { fullName, email });
    } catch (error) {
        // Handle race condition on unique email constraint.
        if (error.code === "23505") {
            throw createError(
                "An account with this email already exists",
                409
            );
        }

        throw error;
    }

    if (!user) {
        throw createError("User not found", 404);
    }

    return {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        isActive: user.is_active,
        role: user.role,
        emailVerified: Boolean(user.email_verified),
        emailVerifiedAt: user.email_verified_at || null,
        createdAt: user.created_at,
    };
}

module.exports = {
    getProfile,
    updateProfile,
};
