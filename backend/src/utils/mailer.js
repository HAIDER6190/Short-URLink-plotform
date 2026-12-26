const nodemailer = require("nodemailer");

function createError(message, statusCode) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function getSmtpConfig() {
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT || 587);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS?.trim();
    const from = process.env.SMTP_FROM?.trim();

    if (!host || !user || !pass || !from) {
        throw createError(
            "Email is not configured. Set SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM in the backend .env file.",
            503
        );
    }

    return { host, port, user, pass, from };
}

/**
 * Generic email sender for admin notifications, abuse reports, and moderation.
 * Customer account email verification is handled by Firebase Authentication.
 * Returns { sent, error } — NEVER throws.
 * Caller is responsible for recording email_sent / email_error.
 */
async function sendEmail({ to, subject, html, text }) {
    if (!to || !subject) {
        return { sent: false, error: "Recipient and subject are required" };
    }

    if (process.env.NODE_ENV === "test") {
        return { sent: true, skipped: true };
    }

    try {
        const { host, port, user, pass, from } = getSmtpConfig();

        const transporter = nodemailer.createTransport({
            host,
            port,
            secure: port === 465,
            auth: { user, pass },
        });

        await transporter.sendMail({ from, to, subject, html, text });
        return { sent: true };
    } catch (err) {
        console.error("Email send failed:", err.message);
        return { sent: false, error: err.message };
    }
}

module.exports = { sendEmail };
