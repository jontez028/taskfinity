const sgMail = require('@sendgrid/mail');
require('dotenv').config();

sgMail.setApiKey(process.env.SENDGRID_API_KEY);

const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@taskfinity.com';
const FROM_NAME  = 'Taskfinity';

// ─── BASE TEMPLATE ─────────────────────────────────────────
function baseTemplate(content) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1.0">
  <style>
    body { margin:0; padding:0; background:#f4f7fb; font-family:'Helvetica Neue',Arial,sans-serif; }
    .wrap { max-width:600px; margin:40px auto; background:#ffffff; border-radius:16px; overflow:hidden; box-shadow:0 4px 24px rgba(15,28,46,0.08); }
    .header { background:#0f1c2e; padding:28px 40px; }
    .logo { color:#ffffff; font-size:1.4rem; font-weight:800; letter-spacing:-0.5px; }
    .logo span { color:#22c997; }
    .body { padding:36px 40px; }
    .title { font-size:1.3rem; font-weight:700; color:#0f1c2e; margin-bottom:12px; }
    .text { font-size:0.95rem; color:#3a5270; line-height:1.7; margin-bottom:16px; }
    .btn { display:inline-block; background:#16a378; color:#ffffff; padding:14px 28px; border-radius:40px; text-decoration:none; font-weight:700; font-size:0.9rem; margin:8px 0 20px; }
    .card { background:#f4f7fb; border-radius:10px; padding:20px; margin:20px 0; border-left:4px solid #16a378; }
    .card-label { font-size:0.75rem; font-weight:700; text-transform:uppercase; letter-spacing:1px; color:#6b87a3; margin-bottom:4px; }
    .card-value { font-size:1rem; font-weight:600; color:#0f1c2e; }
    .footer { background:#f4f7fb; padding:24px 40px; text-align:center; font-size:0.78rem; color:#6b87a3; border-top:1px solid #dce6f0; }
    .footer a { color:#16a378; text-decoration:none; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div class="logo">Task<span>finity</span></div>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      © 2025 Taskfinity · The Global Freelance Platform<br>
      <a href="#">Unsubscribe</a> · <a href="#">Privacy Policy</a>
    </div>
  </div>
</body>
</html>`;
}

// ─── SEND HELPER ───────────────────────────────────────────
async function sendEmail(to, subject, htmlContent) {
  if (!process.env.SENDGRID_API_KEY) {
    console.log(`📧 [DEV] Email skipped (no SENDGRID_API_KEY): ${subject} → ${to}`);
    return;
  }
  try {
    await sgMail.send({
      to,
      from: { email: FROM_EMAIL, name: FROM_NAME },
      subject,
      html: htmlContent
    });
    console.log(`✅ Email sent: ${subject} → ${to}`);
  } catch (err) {
    console.error(`❌ Email failed: ${err.message}`);
  }
}

// ═══════════════════════════════════════════════════════════
// EMAIL TEMPLATES
// ═══════════════════════════════════════════════════════════

// 1. Welcome email after signup
exports.sendWelcomeEmail = async (user) => {
  const isFreelancer = user.role === 'freelancer';
  const content = `
    <div class="title">Welcome to Taskfinity, ${user.full_name.split(' ')[0]}! 🎉</div>
    <p class="text">
      Your account has been created successfully. You're now part of a global network of
      ${isFreelancer ? 'talented freelancers' : 'businesses hiring great talent'}.
    </p>
    ${isFreelancer ? `
    <p class="text">Here's how to get started:</p>
    <div class="card">
      <div class="card-label">Step 1</div>
      <div class="card-value">Complete your profile — add your skills, bio and hourly rate</div>
    </div>
    <div class="card">
      <div class="card-label">Step 2</div>
      <div class="card-value">Browse open jobs and submit your first proposal</div>
    </div>
    <div class="card">
      <div class="card-label">Step 3</div>
      <div class="card-value">Use the AI proposal generator to increase your win rate</div>
    </div>
    ` : `
    <p class="text">Ready to find great talent? Post your first job in minutes.</p>
    `}
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      Go to Dashboard →
    </a>`;

  await sendEmail(user.email, `Welcome to Taskfinity, ${user.full_name.split(' ')[0]}!`, baseTemplate(content));
};

// 2. New application received (to client)
exports.sendNewApplicationEmail = async (client, freelancer, job) => {
  const content = `
    <div class="title">New application for "${job.title}"</div>
    <p class="text">
      <strong>${freelancer.full_name}</strong> has applied to your job posting.
      Review their proposal and decide whether to move forward.
    </p>
    <div class="card">
      <div class="card-label">Applicant</div>
      <div class="card-value">${freelancer.full_name}</div>
    </div>
    <div class="card">
      <div class="card-label">Job</div>
      <div class="card-value">${job.title}</div>
    </div>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      View Application →
    </a>`;

  await sendEmail(client.email, `New application: "${job.title}"`, baseTemplate(content));
};

// 3. Application accepted (to freelancer)
exports.sendApplicationAcceptedEmail = async (freelancer, client, job) => {
  const content = `
    <div class="title">Your application was accepted! 🎉</div>
    <p class="text">
      Great news — <strong>${client.full_name}</strong> has accepted your application
      for <strong>"${job.title}"</strong>.
    </p>
    <p class="text">
      Log in to your dashboard to view the contract details and start the conversation.
    </p>
    <div class="card">
      <div class="card-label">Job</div>
      <div class="card-value">${job.title}</div>
    </div>
    <div class="card">
      <div class="card-label">Client</div>
      <div class="card-value">${client.full_name}</div>
    </div>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      View Contract →
    </a>`;

  await sendEmail(freelancer.email, `Application accepted: "${job.title}"`, baseTemplate(content));
};

// 4. Application rejected (to freelancer)
exports.sendApplicationRejectedEmail = async (freelancer, job) => {
  const content = `
    <div class="title">Application update for "${job.title}"</div>
    <p class="text">
      Thank you for applying to <strong>"${job.title}"</strong>. Unfortunately, the client
      has decided to move forward with another candidate for this role.
    </p>
    <p class="text">
      Don't be discouraged — there are hundreds of new jobs posted every day on Taskfinity.
      Keep applying and your next opportunity is just around the corner.
    </p>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      Browse More Jobs →
    </a>`;

  await sendEmail(freelancer.email, `Application update: "${job.title}"`, baseTemplate(content));
};

// 5. New message received
exports.sendNewMessageEmail = async (recipient, sender, preview) => {
  const content = `
    <div class="title">New message from ${sender.full_name}</div>
    <p class="text">You have a new message on Taskfinity:</p>
    <div class="card">
      <div class="card-label">From</div>
      <div class="card-value">${sender.full_name}</div>
    </div>
    <div class="card">
      <div class="card-label">Message</div>
      <div class="card-value" style="font-style:italic;">"${preview.substring(0, 120)}${preview.length > 120 ? '...' : ''}"</div>
    </div>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      Reply Now →
    </a>`;

  await sendEmail(recipient.email, `New message from ${sender.full_name}`, baseTemplate(content));
};

// 6. Payment received (to freelancer)
exports.sendPaymentReceivedEmail = async (freelancer, amount, jobTitle) => {
  const content = `
    <div class="title">Payment received: $${parseFloat(amount).toFixed(2)} 💰</div>
    <p class="text">
      Your client has released the escrow payment for <strong>"${jobTitle}"</strong>.
      The funds are now in your account.
    </p>
    <div class="card">
      <div class="card-label">Amount Received</div>
      <div class="card-value" style="color:#16a378;font-size:1.3rem;">$${parseFloat(amount).toFixed(2)}</div>
    </div>
    <div class="card">
      <div class="card-label">Project</div>
      <div class="card-value">${jobTitle}</div>
    </div>
    <p class="text">
      Don't forget to leave a review for your client — it helps build trust on the platform.
    </p>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      View Dashboard →
    </a>`;

  await sendEmail(freelancer.email, `Payment received: $${parseFloat(amount).toFixed(2)}`, baseTemplate(content));
};

// 7. Escrow funded (to freelancer — payment is held, work can begin)
exports.sendEscrowFundedEmail = async (freelancer, client, amount, jobTitle) => {
  const content = `
    <div class="title">Escrow funded — you can start work! ✅</div>
    <p class="text">
      <strong>${client.full_name}</strong> has funded the escrow for <strong>"${jobTitle}"</strong>.
      Your payment of <strong>$${parseFloat(amount * 0.9).toFixed(2)}</strong> is secured and waiting.
    </p>
    <p class="text">
      You can now start working on the project. Once the client approves your work,
      the funds will be released directly to you.
    </p>
    <div class="card">
      <div class="card-label">Secured Amount (after platform fee)</div>
      <div class="card-value" style="color:#16a378;">$${parseFloat(amount * 0.9).toFixed(2)}</div>
    </div>
    <a href="${process.env.CLIENT_URL}/dashboard.html" class="btn">
      View Contract →
    </a>`;

  await sendEmail(freelancer.email, `Escrow funded for "${jobTitle}" — start working!`, baseTemplate(content));
};

// 8. Password reset email
exports.sendPasswordResetEmail = async (user, resetToken) => {
  const resetUrl = `${process.env.CLIENT_URL}/reset-password.html?token=${resetToken}`;
  const content = `
    <div class="title">Reset your password</div>
    <p class="text">
      We received a request to reset the password for your Taskfinity account.
      Click the button below to choose a new password.
    </p>
    <a href="${resetUrl}" class="btn">Reset My Password →</a>
    <div class="card">
      <div class="card-label">This link expires in</div>
      <div class="card-value">1 hour</div>
    </div>
    <p class="text" style="font-size:0.85rem;color:#6b87a3;">
      If you didn't request a password reset, you can safely ignore this email.
      Your password will not be changed.
    </p>`;
  await sendEmail(user.email, 'Reset your Taskfinity password', baseTemplate(content));
};

// 9. Password changed confirmation
exports.sendPasswordChangedEmail = async (user) => {
  const content = `
    <div class="title">Your password has been changed</div>
    <p class="text">
      This is a confirmation that the password for your Taskfinity account
      (<strong>${user.email}</strong>) was successfully changed.
    </p>
    <p class="text">
      If you did not make this change, please contact us immediately at
      <a href="mailto:support@taskfinity.com" style="color:#16a378;">support@taskfinity.com</a>.
    </p>
    <a href="${process.env.CLIENT_URL}/taskfinity.html" class="btn">
      Go to Taskfinity →
    </a>`;
  await sendEmail(user.email, 'Your Taskfinity password was changed', baseTemplate(content));
};

// 8. Password reset email
exports.sendPasswordResetEmail = async (user, token) => {
  const resetUrl = `${process.env.CLIENT_URL}/reset-password.html?token=${token}`;
  const content = `
    <div class="title">Reset your password</div>
    <p class="text">
      Hi ${user.full_name.split(' ')[0]}, we received a request to reset your Taskfinity password.
      Click the button below to choose a new one.
    </p>
    <a href="${resetUrl}" class="btn">Reset My Password →</a>
    <p class="text" style="font-size:0.84rem;color:#6b87a3;margin-top:1rem;">
      This link expires in <strong>1 hour</strong>. If you didn't request this, you can safely ignore this email —
      your password will not change.
    </p>
    <div class="card" style="border-color:#dce6f0;word-break:break-all;">
      <div class="card-label">Or copy this link</div>
      <div style="font-size:0.78rem;color:#3a5270;">${resetUrl}</div>
    </div>`;
  await sendEmail(user.email, 'Reset your Taskfinity password', baseTemplate(content));
};
