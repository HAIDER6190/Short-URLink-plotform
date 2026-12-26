const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const folderController = require("../controllers/folderController");

const router = express.Router();

// All folder routes require an authenticated, verified, unbanned user
router.use(requireAuth);

router.get("/", folderController.listFolders);
router.post("/", folderController.createFolder);
router.patch("/:id", folderController.renameFolder);
router.delete("/:id", folderController.deleteFolder);

module.exports = router;
