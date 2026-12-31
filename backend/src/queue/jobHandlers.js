const { NonRetryableJobError } = require("./queueAdapter");
const urlService = require("../services/url_services");
const activityService = require("../services/activityService");
const pushNotifier = require("../utils/pushNotifier");

const JOB_TYPES = {
    RECORD_CLICK: "record_click",
    LOG_ACTIVITY: "log_activity",
    SEND_PUSH: "send_push_notification",
};

const handlers = new Map();

function registerHandler(jobType, handlerFn) {
    if (!jobType || typeof handlerFn !== "function") {
        throw new Error("Job handler requires jobType and a function.");
    }
    handlers.set(jobType, handlerFn);
}

function getHandler(jobType) {
    return handlers.get(jobType) || null;
}

function unregisterHandler(jobType) {
    handlers.delete(jobType);
}

function registerBuiltInHandlers() {
    registerHandler(JOB_TYPES.RECORD_CLICK, async (payload) => {
        if (!payload || !payload.urlId) {
            throw new NonRetryableJobError("record_click payload missing urlId.");
        }

        try {
            return await urlService.recordClickNow({
                urlId: payload.urlId,
                referrer: payload.referrer || null,
                userAgent: payload.userAgent || null,
                deviceType: payload.deviceType,
                browser: payload.browser,
                os: payload.os,
                accessMethod: payload.accessMethod || "direct",
                country: payload.country || "Unknown",
            });
        } catch (err) {
            // Foreign key violation (URL deleted) is permanent — do not retry
            if (err.code === "23503") {
                throw new NonRetryableJobError("Target URL no longer exists.");
            }
            throw err;
        }
    });

    registerHandler(JOB_TYPES.LOG_ACTIVITY, async (payload) => {
        if (!payload || !payload.actorUserId || !payload.action) {
            return { skipped: true };
        }
        try {
            return await activityService.writeActivityLog(payload);
        } catch (err) {
            // If test/account cleanup already removed the user, drop cleanly instead of retrying
            if (err.code === "23503") {
                return { skipped: true, reason: "actor_missing" };
            }
            throw err;
        }
    });

    registerHandler(JOB_TYPES.SEND_PUSH, async (payload) => {
        if (!payload || !payload.userId) {
            throw new NonRetryableJobError("send_push_notification payload missing userId.");
        }
        return pushNotifier.deliverToUserNow(payload.userId, {
            title: payload.title,
            body: payload.body,
            url: payload.url,
        });
    });
}

registerBuiltInHandlers();

module.exports = {
    JOB_TYPES,
    registerHandler,
    getHandler,
    unregisterHandler,
    registerBuiltInHandlers,
};
