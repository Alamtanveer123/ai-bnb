const nodemailer = require("nodemailer");
const env = require("../config/env");

const isEmailConfigured = () =>
  Boolean(env.smtpHost && env.smtpPort && env.smtpUser && env.smtpPass && env.smtpFrom);

const createTransporter = () =>
  nodemailer.createTransport({
    host: env.smtpHost,
    port: Number(env.smtpPort),
    secure: Number(env.smtpPort) === 465,
    auth: {
      user: env.smtpUser,
      pass: env.smtpPass,
    },
  });

const sendPasswordResetEmail = async ({ toEmail, resetCode }) => {
  const subject = "AI BNB password reset verification code";
  const text = `Your AI BNB verification code is ${resetCode}. It expires in 10 minutes.`;
  const html = `
    <div style="font-family: Arial, sans-serif; color: #1d2142; padding: 24px;">
      <h2 style="margin-bottom: 12px;">Reset your AI BNB password</h2>
      <p style="margin-bottom: 16px;">Use this verification code to set a new password:</p>
      <div style="font-size: 32px; font-weight: 700; letter-spacing: 8px; margin: 20px 0;">${resetCode}</div>
      <p style="margin-top: 16px;">This code expires in 10 minutes.</p>
    </div>
  `;

  if (!isEmailConfigured()) {
    console.log(`[AI BNB reset code] ${toEmail}: ${resetCode}`);
    return {
      mode: "preview",
      message: "SMTP is not configured. The reset code was logged to the backend terminal.",
    };
  }

  const transporter = createTransporter();
  await transporter.sendMail({
    from: env.smtpFrom,
    to: toEmail,
    subject,
    text,
    html,
  });

  return {
    mode: "live",
    message: "Verification code sent successfully.",
  };
};

module.exports = {
  isEmailConfigured,
  sendPasswordResetEmail,
};
