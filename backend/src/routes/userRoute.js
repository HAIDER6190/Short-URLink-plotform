const express = require("express");
const userController = require("../controllers/userController");
const { requireAuth } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/me", requireAuth, userController.getProfile);
router.patch("/me", requireAuth, userController.updateProfile);

module.exports = router;
