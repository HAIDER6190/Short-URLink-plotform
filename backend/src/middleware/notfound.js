function notFoundMiddleware(req, res) {
    return res.status(404).json({
        error: "Endpoint not found.",
    });
}

module.exports = notFoundMiddleware;