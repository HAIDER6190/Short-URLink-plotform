const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const notificationController = require("../controllers/notificationController");
const pushController = require("../controllers/pushController");

const router = express.Router();

// All notification routes require authentication
router.use(requireAuth);

router.get("/", notificationController.getMyNotifications);
router.get("/unread-count", notificationController.getUnreadCount);
router.patch("/:id/read", notificationController.markAsRead);
router.patch("/read-all", notificationController.markAllAsRead);
router.get("/warnings", notificationController.getMyWarnings);

// Push notification endpoints
router.get("/push/vapid-key", pushController.getVapidPublicKey);
router.post("/push/subscribe", pushController.subscribe);
router.post("/push/unsubscribe", pushController.unsubscribe);

// Parameterized notification lookup must come AFTER static GET routes
router.get("/:id", notificationController.getNotificationById);

module.exports = router;
