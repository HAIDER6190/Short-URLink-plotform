const folderService = require("../services/folderService");

async function listFolders(req, res, next) {
    try {
        const result = await folderService.listUserFolders(req.user.id);
        return res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

async function createFolder(req, res, next) {
    try {
        const folder = await folderService.createFolder(req.user.id, req.body?.name);
        return res.status(201).json({
            success: true,
            message: "Folder created successfully.",
            data: folder,
        });
    } catch (error) {
        next(error);
    }
}

async function renameFolder(req, res, next) {
    try {
        const folder = await folderService.renameFolder(
            req.user.id,
            req.params.id,
            req.body?.name
        );
        return res.status(200).json({
            success: true,
            message: "Folder renamed successfully.",
            data: folder,
        });
    } catch (error) {
        next(error);
    }
}

async function deleteFolder(req, res, next) {
    try {
        const result = await folderService.deleteFolder(req.user.id, req.params.id);
        return res.status(200).json({
            success: true,
            message:
                result.unlinkedCount > 0
                    ? `Folder deleted. ${result.unlinkedCount} link(s) moved to Uncategorized.`
                    : "Folder deleted successfully.",
            data: result,
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    listFolders,
    createFolder,
    renameFolder,
    deleteFolder,
};
