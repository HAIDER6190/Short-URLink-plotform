function errorMiddleware(err, req, res, next) {
    if (res.headersSent) {
        return next(err);
    }

    const statusCode = err.statusCode || 500;

    if (statusCode >= 500) {
        console.error("Server error:", err.message);
        if (err.stack) console.error(err.stack);
    }

    return res.status(statusCode).json({
        error:
            statusCode >= 500 && statusCode !== 503
                ? "Internal server error."
                : err.message,
    });
}

module.exports = errorMiddleware;