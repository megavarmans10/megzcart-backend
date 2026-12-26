import nodemailer from 'nodemailer';

let transporter = null;

export const ORDER_STAGES = [
  'Order Placed',
  'Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const STAGE_MESSAGES = {
  'Order Placed':
    'We have received your order and logged it directly with our store owner (admin).',
  Confirmed:
    'The store owner (admin) has acknowledged and confirmed your order details.',
  Processing:
    'Your items are currently being inspected and prepared for dispatch by our team.',
  Packed:
    'Your order has been securely packed and is awaiting courier pickup.',
  Shipped:
    'Your package has been handed over to our delivery partner and is on its way to you.',
  'Out for Delivery':
    'Your package is out for delivery today! Please keep your phone reachable.',
  Delivered:
    'Your package has been delivered successfully. Thank you for shopping with Megzcart!',
};

const DELIVERY_ETA_MAP = {
  'Standard Delivery': '4–6 Business Days',
  'Express Air Delivery': '1–2 Business Days',
  'Megzcart Instant (Metro)': 'Same Day by 9 PM',
};

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getCleanSmtpPass() {
  // Gmail App Passwords are often copied with spaces (e.g. "abcd efgh ijkl mnop")
  return String(process.env.SMTP_PASS || '').replace(/\s+/g, '');
}

export function isSmtpConfigured() {
  const host = String(process.env.SMTP_HOST || '').trim();
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = getCleanSmtpPass();
  return Boolean(
    host &&
      user &&
      pass &&
      !user.startsWith('your_') &&
      !pass.startsWith('your_')
  );
}

function getAdminEmail() {
  const email = String(process.env.ADMIN_EMAIL || '').trim();
  if (!email || email.includes('yourdomain.com')) return '';
  return email;
}

function getFromAddress() {
  const configuredFrom = String(process.env.EMAIL_FROM || '').trim();
  if (configuredFrom && !configuredFrom.includes('your_gmail')) {
    return configuredFrom;
  }
  const user = String(process.env.SMTP_USER || '').trim();
  return `Megzcart Store <${user}>`;
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT || 587);
    const secureEnv = process.env.SMTP_SECURE;
    const secure =
      secureEnv !== undefined ? String(secureEnv) === 'true' : port === 465;

    transporter = nodemailer.createTransport({
      host: String(process.env.SMTP_HOST).trim(),
      port,
      secure,
      auth: {
        user: String(process.env.SMTP_USER).trim(),
        pass: getCleanSmtpPass(),
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporter;
}

export async function verifySmtpConnection() {
  if (!isSmtpConfigured()) {
    console.warn(
      '[Email] SMTP not configured in backend/.env (set SMTP_USER & SMTP_PASS Gmail App Password to send real emails).'
    );
    return { ready: false, reason: 'SMTP not configured in backend/.env' };
  }
  try {
    const mailer = getTransporter();
    await mailer.verify();
    console.log('[Email] SMTP verified and ready to send automatic order & delivery emails.');
    return { ready: true };
  } catch (err) {
    console.error('[Email] SMTP verification failed:', err.message);
    return { ready: false, reason: err.message };
  }
}

const formatINR = (num) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(num) || 0));

const formatDateTime = (d) => {
  try {
    return new Date(d || Date.now()).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return new Date().toISOString();
  }
};

async function sendEmail({ to, subject, html, text, replyTo }) {
  if (!to) return { sent: false, to: '', reason: 'No recipient email' };

  const mailer = getTransporter();
  if (!mailer) {
    console.warn(`[Email] SMTP not configured — skipped "${subject}" to ${to}`);
    return { sent: false, to, reason: 'SMTP not configured in backend/.env' };
  }

  try {
    const info = await mailer.sendMail({
      from: getFromAddress(),
      to,
      replyTo: replyTo || getAdminEmail() || String(process.env.SMTP_USER || '').trim(),
      subject,
      text,
      html,
    });
    console.log(`[Email] Sent "${subject}" to ${to} (${info.messageId})`);
    return { sent: true, to, messageId: info.messageId };
  } catch (err) {
    console.error(`[Email] Failed "${subject}" to ${to}:`, err.message);
    return { sent: false, to, reason: err.message };
  }
}

function buildItemsTable(items = []) {
  return items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#111827;">
          <strong>${escapeHtml(i.name)}</strong>
          ${
            i.selectedColor || i.selectedSize
              ? `<br/><span style="color:#6b7280;font-size:11px;">${escapeHtml(
                  [i.selectedColor, i.selectedSize].filter(Boolean).join(' · ')
                )}</span>`
              : ''
          }
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:center;color:#374151;">${
          Number(i.quantity) || 1
        }</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:right;color:#111827;">${formatINR(
          (Number(i.price) || 0) * (Number(i.quantity) || 1)
        )}</td>
      </tr>`
    )
    .join('');
}

function buildProgressTracker(currentStatus) {
  const activeIdx = Math.max(0, ORDER_STAGES.indexOf(currentStatus));
  const cells = ORDER_STAGES.map((stage, idx) => {
    const done = idx < activeIdx || currentStatus === 'Delivered';
    const current = idx === activeIdx && currentStatus !== 'Delivered';
    const dotBg = done ? '#10b981' : current ? '#d9531e' : '#e2e8f0';
    const dotColor = done || current ? '#ffffff' : '#64748b';
    const textColor = done ? '#047857' : current ? '#c2410c' : '#94a3b8';
    const symbol = done ? '&#10003;' : idx + 1;

    return `
      <td align="center" valign="top" style="width:14.28%;padding:4px 2px;">
        <div style="width:24px;height:24px;line-height:24px;border-radius:999px;background:${dotBg};color:${dotColor};font-size:11px;font-weight:700;margin:0 auto;">${symbol}</div>
        <div style="margin-top:5px;font-size:9px;line-height:1.25;font-weight:${
          done || current ? '700' : '500'
        };color:${textColor};">${escapeHtml(stage)}</div>
      </td>`;
  }).join('');

  return `
    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px 8px;margin:18px 0;">
      <p style="margin:0 0 10px 6px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#0f1e36;">
        Delivery Progress Tracker
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed;">
        <tr>${cells}</tr>
      </table>
    </div>`;
}

function buildTimelineList(timeline = []) {
  if (!Array.isArray(timeline) || timeline.length === 0) return '';
  const rows = [...timeline]
    .reverse()
    .map(
      (entry) => `
      <tr>
        <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#0f1e36;font-weight:700;white-space:nowrap;">${escapeHtml(
          entry.status
        )}</td>
        <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;font-size:12px;color:#475569;">${escapeHtml(
          entry.note || ''
        )}</td>
        <td style="padding:7px 8px;border-bottom:1px solid #f1f5f9;font-size:11px;color:#64748b;text-align:right;white-space:nowrap;">${escapeHtml(
          formatDateTime(entry.timestamp)
        )}</td>
      </tr>`
    )
    .join('');

  return `
    <div style="margin:18px 0;">
      <p style="margin:0 0 8px;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;">
        Order Timeline History
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;border:1px solid #e5e7eb;border-radius:8px;overflow:hidden;">
        <tbody>${rows}</tbody>
      </table>
    </div>`;
}

function buildAddressBlock(addr = {}, fallbackName = '', fallbackPhone = '') {
  return `
    <div style="background:#f8fafc;border-radius:10px;padding:14px;font-size:12px;color:#475569;line-height:1.55;">
      <strong style="color:#0f1e36;">Delivery Address</strong><br/>
      ${escapeHtml(addr.fullName || fallbackName)}<br/>
      ${escapeHtml([addr.houseNo, addr.street, addr.area].filter(Boolean).join(', '))}<br/>
      ${escapeHtml([addr.city, addr.state].filter(Boolean).join(', '))} — ${escapeHtml(
        addr.pincode || ''
      )}<br/>
      Phone: +91 ${escapeHtml(addr.phone || fallbackPhone)}
    </div>`;
}

function wrapLayout(title, bodyHtml) {
  const supportEmail = getAdminEmail();
  return `
  <!doctype html>
  <html>
    <body style="margin:0;padding:0;background:#f3f5f9;font-family:Inter,Arial,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
        <tr>
          <td align="center">
            <table width="620" cellpadding="0" cellspacing="0" style="max-width:620px;width:100%;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
              <tr>
                <td style="background:#0f1e36;padding:22px 28px;color:#ffffff;">
                  <span style="font-size:20px;font-weight:800;letter-spacing:0.04em;">Megzcart</span>
                  <span style="color:#d9531e;font-size:24px;line-height:1;">•</span>
                  <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">${escapeHtml(title)}</p>
                </td>
              </tr>
              <tr>
                <td style="padding:26px 28px;">
                  ${bodyHtml}
                </td>
              </tr>
              <tr>
                <td style="background:#f8fafc;padding:16px 28px;font-size:11px;color:#64748b;border-top:1px solid #e5e7eb;text-align:center;line-height:1.5;">
                  ${
                    supportEmail
                      ? `Need help with your order? Reply directly to this email or reach our store owner at <strong>${escapeHtml(
                          supportEmail
                        )}</strong>.<br/>`
                      : ''
                  }
                  © ${new Date().getFullYear()} Megzcart Commerce · Automated order &amp; delivery notification
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </body>
  </html>`;
}

export async function sendOrderConfirmationEmail(order) {
  const addr = order.shippingAddress || {};
  const eta = DELIVERY_ETA_MAP[order.deliveryMethod] || '4–6 Business Days';
  const ownerName = process.env.ADMIN_NAME || 'Megzcart Store Owner';
  const currentStage = order.status || 'Confirmed';

  const html = wrapLayout(
    'Order Confirmed & Noted by Store Owner',
    `
    <h2 style="margin:0 0 8px;color:#0f1e36;font-size:20px;">Thank you for your order, ${escapeHtml(
      order.customerName
    )}!</h2>
    <p style="margin:0 0 14px;color:#475569;font-size:14px;line-height:1.55;">
      Your order <strong>${escapeHtml(
        order.orderNumber
      )}</strong> has been placed successfully on <strong>${escapeHtml(
      formatDateTime(order.createdAt)
    )} IST</strong>.
    </p>

    <div style="background:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid #10b981;border-radius:10px;padding:13px 15px;margin-bottom:16px;">
      <p style="margin:0;font-size:13px;font-weight:700;color:#065f46;">
        &#10003; Order Noted by Product Owner (Admin)
      </p>
      <p style="margin:4px 0 0;font-size:12px;color:#047857;line-height:1.5;">
        We have notified <strong>${escapeHtml(
          ownerName
        )}</strong> with your complete order details. You will receive automatic email updates at every delivery stage until your order arrives.
      </p>
    </div>

    ${buildProgressTracker(currentStage)}

    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:12px;color:#334155;background:#f8fafc;border-radius:10px;padding:10px 14px;margin-bottom:18px;">
      <tr>
        <td style="padding:4px 0;"><strong>Order ID:</strong> ${escapeHtml(order.orderNumber)}</td>
        <td style="padding:4px 0;" align="right"><strong>Estimated Delivery:</strong> ${escapeHtml(eta)}</td>
      </tr>
      <tr>
        <td style="padding:4px 0;"><strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod)}</td>
        <td style="padding:4px 0;" align="right"><strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus)}</td>
      </tr>
    </table>

    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:18px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:8px;text-align:left;font-size:11px;text-transform:uppercase;color:#475569;">Item</th>
          <th style="padding:8px;text-align:center;font-size:11px;text-transform:uppercase;color:#475569;">Qty</th>
          <th style="padding:8px;text-align:right;font-size:11px;text-transform:uppercase;color:#475569;">Amount</th>
        </tr>
      </thead>
      <tbody>${buildItemsTable(order.items)}</tbody>
    </table>

    <table width="100%" cellpadding="0" cellspacing="0" style="font-size:13px;color:#334155;margin-bottom:18px;">
      <tr><td style="padding:2px 0;">Subtotal</td><td align="right">${formatINR(order.subtotal)}</td></tr>
      ${
        order.couponDiscount > 0
          ? `<tr><td style="padding:2px 0;color:#047857;">Coupon (${escapeHtml(
              order.couponCode
            )})</td><td align="right" style="color:#047857;">-${formatINR(
              order.couponDiscount
            )}</td></tr>`
          : ''
      }
      <tr><td style="padding:2px 0;">Delivery (${escapeHtml(order.deliveryMethod)})</td><td align="right">${
        order.deliveryCharge === 0 ? 'FREE' : formatINR(order.deliveryCharge)
      }</td></tr>
      <tr><td style="padding:2px 0;">Estimated Tax</td><td align="right">${formatINR(order.tax)}</td></tr>
      <tr>
        <td style="padding-top:8px;border-top:1px solid #e5e7eb;font-weight:800;font-size:15px;color:#0f1e36;">Total Amount</td>
        <td align="right" style="padding-top:8px;border-top:1px solid #e5e7eb;font-weight:800;font-size:15px;color:#0f1e36;">${formatINR(
          order.totalAmount
        )}</td>
      </tr>
    </table>

    ${buildAddressBlock(addr, order.customerName, order.customerPhone)}
    `
  );

  const text = [
    `Thank you for your order, ${order.customerName}!`,
    `Order ID: ${order.orderNumber}`,
    `Status: Order Placed & Noted by Product Owner (${ownerName})`,
    `Estimated Delivery: ${eta} (${order.deliveryMethod})`,
    `Total Amount: ${formatINR(order.totalAmount)} (${order.paymentMethod})`,
    `You will receive automatic email updates for every delivery stage until your order is delivered.`,
  ].join('\n');

  return sendEmail({
    to: order.customerEmail,
    subject: `Order Confirmed & Noted by Admin — ${order.orderNumber} | Megzcart`,
    text,
    html,
  });
}

export async function sendAdminNewOrderEmail(order) {
  const adminEmail = getAdminEmail();
  if (!adminEmail) {
    console.warn('[Email] ADMIN_EMAIL not configured — skipped admin order alert.');
    return { sent: false, to: '', reason: 'ADMIN_EMAIL not configured' };
  }

  const addr = order.shippingAddress || {};
  const html = wrapLayout(
    'New Order Alert (Product Owner / Admin)',
    `
    <h2 style="margin:0 0 8px;color:#d9531e;font-size:20px;">New Order Placed: ${escapeHtml(
      order.orderNumber
    )}</h2>
    <p style="margin:0 0 14px;color:#334155;font-size:14px;line-height:1.55;">
      <strong>${escapeHtml(order.customerName)}</strong> (${escapeHtml(
        order.customerEmail
      )} · +91 ${escapeHtml(
        order.customerPhone
      )}) placed an order worth <strong>${formatINR(
        order.totalAmount
      )}</strong> via <strong>${escapeHtml(order.paymentMethod)}</strong> on ${escapeHtml(
        formatDateTime(order.createdAt)
      )} IST.
    </p>
    <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:10px;padding:12px 14px;margin-bottom:16px;font-size:12px;color:#9a3412;">
      The customer has already been emailed confirming that you (the store owner/admin) have noted their order. Please update the order status in the Admin Dashboard to automatically email them delivery updates.
    </div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:16px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:8px;text-align:left;font-size:11px;text-transform:uppercase;color:#475569;">Item</th>
          <th style="padding:8px;text-align:center;font-size:11px;text-transform:uppercase;color:#475569;">Qty</th>
          <th style="padding:8px;text-align:right;font-size:11px;text-transform:uppercase;color:#475569;">Amount</th>
        </tr>
      </thead>
      <tbody>${buildItemsTable(order.items)}</tbody>
    </table>
    ${buildAddressBlock(addr, order.customerName, order.customerPhone)}
    `
  );

  return sendEmail({
    to: adminEmail,
    replyTo: order.customerEmail,
    subject: `[Megzcart Admin] New Order ${order.orderNumber} — ${formatINR(order.totalAmount)}`,
    text: `New order ${order.orderNumber} placed by ${order.customerName} (${order.customerEmail}) for ${formatINR(
      order.totalAmount
    )}. Please update status in the Admin Dashboard to send delivery updates to the customer.`,
    html,
  });
}

export async function sendOrderStatusEmail(order, status, note = '') {
  const isDelivered = status === 'Delivered';
  const addr = order.shippingAddress || {};
  const eta = DELIVERY_ETA_MAP[order.deliveryMethod] || '4–6 Business Days';
  const stageMsg =
    STAGE_MESSAGES[status] || `Your Megzcart order status has moved to ${status}.`;
  const headline = isDelivered
    ? `Your order ${order.orderNumber} has been delivered!`
    : `Delivery Update: ${status} — ${order.orderNumber}`;

  const html = wrapLayout(
    isDelivered ? 'Order Delivered' : `Delivery Process Update: ${status}`,
    `
    <h2 style="margin:0 0 8px;color:${
      isDelivered ? '#047857' : '#0f1e36'
    };font-size:20px;">${escapeHtml(headline)}</h2>
    <p style="margin:0 0 12px;color:#475569;font-size:14px;line-height:1.55;">
      Hi <strong>${escapeHtml(order.customerName)}</strong>, ${escapeHtml(stageMsg)}
    </p>
    ${
      note
        ? `<p style="margin:0 0 14px;padding:10px 12px;background:#f8fafc;border-left:3px solid #0f1e36;border-radius:6px;font-size:13px;color:#334155;"><strong>Note from store owner:</strong> ${escapeHtml(
            note
          )}</p>`
        : ''
    }

    ${buildProgressTracker(status)}

    <div style="background:${
      isDelivered ? '#ecfdf5' : '#f8fafc'
    };border-left:4px solid ${
      isDelivered ? '#10b981' : '#d9531e'
    };padding:14px;border-radius:8px;margin-bottom:18px;font-size:13px;color:#334155;line-height:1.6;">
      <strong>Order ID:</strong> ${escapeHtml(order.orderNumber)}<br/>
      <strong>Current Stage:</strong> ${escapeHtml(status)}<br/>
      <strong>Updated On:</strong> ${escapeHtml(formatDateTime(new Date()))} IST<br/>
      ${
        isDelivered
          ? `<strong>Payment Status:</strong> ${escapeHtml(order.paymentStatus)}<br/>`
          : `<strong>Estimated Delivery:</strong> ${escapeHtml(eta)}<br/>`
      }
      <strong>Total Amount:</strong> ${formatINR(order.totalAmount)} (${escapeHtml(
        order.paymentMethod
      )})
    </div>

    ${buildTimelineList(order.timeline)}

    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:18px;">
      <thead>
        <tr style="background:#f1f5f9;">
          <th style="padding:8px;text-align:left;font-size:11px;text-transform:uppercase;color:#475569;">Item</th>
          <th style="padding:8px;text-align:center;font-size:11px;text-transform:uppercase;color:#475569;">Qty</th>
          <th style="padding:8px;text-align:right;font-size:11px;text-transform:uppercase;color:#475569;">Amount</th>
        </tr>
      </thead>
      <tbody>${buildItemsTable(order.items)}</tbody>
    </table>

    ${buildAddressBlock(addr, order.customerName, order.customerPhone)}
    `
  );

  const text = [
    `Hi ${order.customerName},`,
    headline,
    stageMsg,
    note ? `Note from store owner: ${note}` : '',
    `Current Stage: ${status}`,
    `Total Amount: ${formatINR(order.totalAmount)} (${order.paymentMethod})`,
  ]
    .filter(Boolean)
    .join('\n');

  return sendEmail({
    to: order.customerEmail,
    subject: isDelivered
      ? `Delivered: Megzcart Order ${order.orderNumber}`
      : `Order Update (${status}): ${order.orderNumber} | Megzcart`,
    text,
    html,
  });
}

export async function sendAdminDeliveredEmail(order) {
  const adminEmail = getAdminEmail();
  if (!adminEmail) {
    return { sent: false, to: '', reason: 'ADMIN_EMAIL not configured' };
  }

  const html = wrapLayout(
    'Order Delivered Confirmation (Admin)',
    `
    <h2 style="margin:0 0 8px;color:#047857;font-size:20px;">Order Delivered: ${escapeHtml(
      order.orderNumber
    )}</h2>
    <p style="margin:0 0 14px;color:#334155;font-size:14px;">
      Order <strong>${escapeHtml(order.orderNumber)}</strong> for <strong>${escapeHtml(
        order.customerName
      )}</strong> (${escapeHtml(order.customerEmail)}) has been marked <strong>Delivered</strong> on ${escapeHtml(
        formatDateTime(new Date())
      )} IST.
    </p>
    <p style="margin:0 0 16px;font-size:13px;color:#475569;">
      Total: <strong>${formatINR(order.totalAmount)}</strong> · Payment: <strong>${escapeHtml(
        order.paymentMethod
      )} (${escapeHtml(order.paymentStatus)})</strong>
    </p>
    <p style="margin:0;font-size:12px;color:#047857;">
      &#10003; A delivery confirmation email has also been sent automatically to the customer.
    </p>
    `
  );

  return sendEmail({
    to: adminEmail,
    subject: `[Megzcart Admin] Delivered: ${order.orderNumber} — ${formatINR(order.totalAmount)}`,
    text: `Order ${order.orderNumber} for ${order.customerName} (${order.customerEmail}) has been delivered. Payment status: ${order.paymentStatus}.`,
    html,
  });
}

export async function sendTestEmail(to) {
  const recipient = to || getAdminEmail();
  const html = wrapLayout(
    'SMTP Email Service Test',
    `
    <h2 style="margin:0 0 8px;color:#047857;font-size:20px;">&#10003; Email System Is Working!</h2>
    <p style="margin:0;color:#475569;font-size:14px;line-height:1.55;">
      Your Megzcart backend SMTP configuration is verified. Customers will automatically receive order confirmation and delivery update emails, and the store owner (admin) will receive new order alerts.
    </p>
    `
  );
  return sendEmail({
    to: recipient,
    subject: 'Megzcart Backend — Test Email Successful',
    text: 'Your Megzcart backend SMTP configuration is working properly.',
    html,
  });
}
