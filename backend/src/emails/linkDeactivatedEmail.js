/**
 * Branded ShortLink deactivation notification email (HTML + plain text).
 * Sent to link owners when an admin deactivates their link.
 *
 * IMPORTANT: Never includes reporter identity.
 */

function buildLinkDeactivatedEmail({ recipientName, shortCode, reason, adminNotes }) {
    const subject = `Your ShortLink /${shortCode} has been deactivated`;

    const notesBlock = adminNotes
        ? `<tr>
             <td style="padding:0 28px 16px 28px;">
               <div style="background:#F5F3FA;border:1px solid #ADBBDA;border-radius:12px;padding:14px 16px;">
                 <p style="margin:0 0 4px 0;font-size:11px;font-weight:700;color:#3D52A0;text-transform:uppercase;letter-spacing:0.5px;">Admin notes</p>
                 <p style="margin:0;font-size:13px;line-height:1.5;color:#1A1D2E;">${adminNotes}</p>
               </div>
             </td>
           </tr>`
        : "";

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
              <h1 style="margin:0 0 12px 0;font-size:22px;line-height:1.3;color:#1A1D2E;">🔗 Your link has been deactivated</h1>
              <p style="margin:0 0 8px 0;font-size:14px;line-height:1.6;color:#1A1D2E;">
                Hi ${recipientName || "there"},
              </p>
              <p style="margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#3D52A0;">
                An administrator has deactivated your short link <strong style="color:#1A1D2E;">/${shortCode}</strong>.
              </p>
              <div style="background:#FEE2E2;border:1px solid #F87171;border-radius:12px;padding:12px 16px;margin:0 0 16px 0;">
                <p style="margin:0;font-size:14px;font-weight:600;color:#991B1B;">${reason}</p>
              </div>
              <p style="margin:0 0 16px 0;font-size:13px;line-height:1.6;color:#8697C4;">
                The link now returns a 410 Gone status. Existing click analytics have been preserved. The alias remains permanently reserved and cannot be reused.
              </p>
            </td>
          </tr>
          ${notesBlock}
          <tr>
            <td align="center" style="padding:8px 28px 28px 28px;">
              <a href="${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/links"
                 style="display:inline-block;background:#3D52A0;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:14px 28px;border-radius:12px;">
                View my links
              </a>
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
        `Your ShortLink /${shortCode} has been deactivated`,
        "",
        `Hi ${recipientName || "there"},`,
        "",
        `An administrator has deactivated your short link /${shortCode}.`,
        `Reason: ${reason}`,
        "",
        "The link now returns a 410 Gone status. Existing click analytics have been preserved.",
        adminNotes ? `Admin notes: ${adminNotes}` : "",
        "",
        `View your links: ${process.env.FRONTEND_URL || "http://localhost:3000"}/dashboard/links`,
        "",
        "If you believe this action was made in error, please contact our support team.",
    ]
        .filter(Boolean)
        .join("\n");

    return { subject, html, text };
}

module.exports = { buildLinkDeactivatedEmail };
