const Folder = require("../models/folder");

const FOLDER_NAME_MAX_LENGTH = 30;
const RESERVED_FOLDER_NAMES = new Set(["uncategorized", "all", "all links"]);

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function formatFolder(row) {
    return {
        id: String(row.id),
        name: row.name,
        linkCount: Number(row.link_count || 0),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}

/**
 * Trim, collapse internal spaces, and validate a folder name.
 */
function normalizeAndValidateFolderName(rawName) {
    if (typeof rawName !== "string") {
        throw createError("Folder name is required.", 400);
    }

    const normalized = rawName.trim().replace(/\s+/g, " ");
    if (!normalized) {
        throw createError("Folder name is required.", 400);
    }

    if (normalized.length > FOLDER_NAME_MAX_LENGTH) {
        throw createError(
            `Folder name must be ${FOLDER_NAME_MAX_LENGTH} characters or fewer.`,
            400
        );
    }

    if (RESERVED_FOLDER_NAMES.has(normalized.toLowerCase())) {
        throw createError(
            `"${normalized}" is a reserved name and cannot be used for a folder.`,
            400
        );
    }

    return normalized;
}

/**
 * List the user's folders (with counts) plus All Links & Uncategorized counts.
 */
async function listUserFolders(userId) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const [rows, counts] = await Promise.all([
        Folder.findAllWithCountsByUser(userId),
        Folder.getLinkCountsByUser(userId),
    ]);

    return {
        folders: rows.map(formatFolder),
        allCount: Number(counts.all_count || 0),
        uncategorizedCount: Number(counts.uncategorized_count || 0),
    };
}

/**
 * Create a new folder owned by userId.
 */
async function createFolder(userId, rawName) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    const name = normalizeAndValidateFolderName(rawName);

    try {
        const created = await Folder.create({ userId, name });
        return formatFolder({ ...created, link_count: 0 });
    } catch (error) {
        if (error.code === "23505") {
            throw createError("You already have a folder with this name.", 409);
        }
        throw error;
    }
}

/**
 * Rename an existing folder owned by userId.
 */
async function renameFolder(userId, folderId, rawName) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    if (!Folder.isNumericId(folderId)) {
        throw createError("Folder not found", 404);
    }

    const name = normalizeAndValidateFolderName(rawName);

    try {
        const updated = await Folder.renameForUser({
            id: folderId,
            userId,
            name,
        });

        if (!updated) {
            throw createError("Folder not found", 404);
        }

        const withCount = await Folder.findByIdWithCountForUser(updated.id, userId);
        return formatFolder(withCount || { ...updated, link_count: 0 });
    } catch (error) {
        if (error.code === "23505") {
            throw createError("You already have a folder with this name.", 409);
        }
        throw error;
    }
}

/**
 * Delete a folder owned by userId; existing links become Uncategorized.
 */
async function deleteFolder(userId, folderId) {
    if (!userId) {
        throw createError("Authentication required", 401);
    }

    if (!Folder.isNumericId(folderId)) {
        throw createError("Folder not found", 404);
    }

    const deleted = await Folder.deleteForUser(folderId, userId);
    if (!deleted) {
        throw createError("Folder not found", 404);
    }

    return {
        deletedFolderId: String(deleted.id),
        unlinkedCount: Number(deleted.unlinked_count || 0),
    };
}

/**
 * Validate an optional target folderId for link creation/move operations.
 * Returns null when Uncategorized, or the owned folder row when assigned.
 */
async function resolveOwnedFolder(userId, rawFolderId) {
    if (rawFolderId === undefined || rawFolderId === null || rawFolderId === "") {
        return null;
    }

    if (!Folder.isNumericId(rawFolderId)) {
        throw createError("Invalid folder ID.", 400);
    }

    const folder = await Folder.findByIdForUser(rawFolderId, userId);
    if (!folder) {
        throw createError(
            "Selected folder was not found. Please refresh or choose another folder.",
            404
        );
    }

    return folder;
}

module.exports = {
    FOLDER_NAME_MAX_LENGTH,
    listUserFolders,
    createFolder,
    renameFolder,
    deleteFolder,
    resolveOwnedFolder,
};
