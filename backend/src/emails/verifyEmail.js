/**
 * Branded ShortLink verification email (HTML + plain text).
 * The only interactive action in the HTML is the Verify email button.
 */

function buildVerifyEmail({ verifyUrl, recipientEmail }) {
    const subject = "Verify your ShortLink email";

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
              <h1 style="margin:0 0 12px 0;font-size:24px;line-height:1.3;color:#1A1D2E;">Verify your email address</h1>
              <p style="margin:0 0 16px 0;font-size:14px;line-height:1.6;color:#3D52A0;">
                Welcome to ShortLink. Confirm
                <strong style="color:#1A1D2E;">${recipientEmail || "your email"}</strong>
                to create short links, view analytics, and generate QR codes.
              </p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:8px 28px 28px 28px;">
              <a href="${verifyUrl}"
                 style="display:inline-block;background:#3D52A0;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;padding:14px 28px;border-radius:12px;">
                Verify email
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:0 28px 28px 28px;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#8697C4;">
                If you did not create a ShortLink account, you can ignore this message.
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
        "Verify your ShortLink email",
        "",
        `Welcome to ShortLink. Confirm ${recipientEmail || "your email"} to finish setting up your account.`,
        "",
        `Verify email: ${verifyUrl}`,
        "",
        "If you did not create a ShortLink account, you can ignore this message.",
    ].join("\n");

    return { subject, html, text };
}

module.exports = { buildVerifyEmail };
