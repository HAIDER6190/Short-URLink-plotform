/**
 * Branded ShortLink account ban notification email (HTML + plain text).
 * Sent to users when an admin bans their account.
 *
 * IMPORTANT: Never includes reporter identity.
 */

function buildAccountBanEmail({ recipientName, reason, duration, bannedUntil }) {
    const subject = "Your ShortLink account has been suspended";

    const isPermanent = duration === "permanent";
    const durationText = isPermanent
        ? "permanently"
        : `until ${new Date(bannedUntil).toLocaleDateString("en-US", {
              month: "long",
              day: "numeric",
              year: "numeric",
          })}`;

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#EDE8F5;font-family:Arial,Helvetica,sans-serif;color:#1A1D2E;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#EDE8F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid #ADBBDA;border-radius:24px;overflow:hidden;">
          <tr>
            <td style="padding:28px 28px 12px 28px;">
              <div style="display:inline-block;width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#3D52A0,#7091E6);color:#ffffff;font-weight:700;font-size:18px;line-height:40px;text-align:center;">
                S
              </div>
              <span style="margin-left:10px;font-size:18px;font-weight:700;color:#1A1D2E;vertical-align:middle;">ShortLink</span>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0 28px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;color:#1A1D2E;">🚫 Account suspended</h1>
              <p style="margin:0 0 8px 0;font-size:14px;line-height:1.6;color:#1A1D2E;">
                Hi ${recipientName || "there"},
              </p>
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#3D52A0;">
                Your ShortLink account has been suspended <strong style="color:#1A1D2E;">${durationText}</strong>.
              </p>
              <div style="background:#FEE2E2;border:1px solid #F87171;border-radius:12px;padding:12px 16px;margin:0 0 16px 0;">
                <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;color:#991B1B;text-transform:uppercase;letter-spacing:0.5px;">Reason</p>
                <p style="margin:0;font-size:14px;font-weight:600;color:#991B1B;">${reason || "Violation of terms of service"}</p>
              </div>
              <p style="margin:0 0 16px 0;font-size:13px;line-height:1.6;color:#8697C4;">
                While suspended, you will not be able to access your dashboard, create new links, or manage existing ones.
                ${isPermanent ? "" : "Your access will be restored automatically after the suspension period ends."}
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#8697C4;">
                If you believe this action was made in error, please contact our support team.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = [
        "Your ShortLink account has been suspended",
        "",
        `Hi ${recipientName || "there"},`,
        "",
        `Your ShortLink account has been suspended ${durationText}.`,
        `Reason: ${reason || "Violation of terms of service"}`,
        "",
        "While suspended, you will not be able to access your dashboard, create new links, or manage existing ones.",
        isPermanent ? "" : "Your access will be restored automatically after the suspension period ends.",
        "",
        "If you believe this action was made in error, please contact our support team.",
    ]
        .filter(Boolean)
        .join("\n");

    return { subject, html, text };
}

module.exports = { buildAccountBanEmail };
