import nodemailer from 'nodemailer';

let transporter = null;

function isSmtpConfigured() {
  const { SMTP_HOST, SMTP_USER, SMTP_PASS } = process.env;
  return Boolean(
    SMTP_HOST &&
      SMTP_USER &&
      SMTP_PASS &&
      !SMTP_USER.startsWith('your_') &&
      !SMTP_PASS.startsWith('your_')
  );
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: String(process.env.SMTP_SECURE) === 'true',
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
}

const formatINR = (num) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Math.round(Number(num) || 0));

async function sendEmail({ to, subject, html, text }) {
  if (!to) return { sent: false, reason: 'No recipient email' };

  const mailer = getTransporter();
  if (!mailer) {
    console.warn(`[Email] SMTP not configured — skipped email "${subject}" to ${to}`);
    return { sent: false, reason: 'SMTP not configured in backend/.env' };
  }

  try {
    const info = await mailer.sendMail({
      from: process.env.EMAIL_FROM || `Megzcart Store <${process.env.SMTP_USER}>`,
      to,
      subject,
      text,
      html,
    });
    console.log(`[Email] Sent "${subject}" to ${to} (${info.messageId})`);
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error(`[Email] Failed "${subject}" to ${to}:`, err.message);
    return { sent: false, reason: err.message };
  }
}

function buildItemsTable(items = []) {
  return items
    .map(
      (i) => `
      <tr>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;color:#111827;">
          <strong>${i.name}</strong>
          ${i.selectedColor || i.selectedSize ? `<br/><span style="color:#6b7280;font-size:11px;">${[i.selectedColor, i.selectedSize].filter(Boolean).join(' · ')}</span>` : ''}
        </td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:center;color:#374151;">${i.quantity}</td>
        <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;font-size:13px;text-align:right;color:#111827;">${formatINR(i.price * i.quantity)}</td>
      </tr>`
    )
    .join('');
}

function wrapLayout(title, bodyHtml) {
  return `
  <!doctype html>
  <html>
    <body style="margin:0;padding:0;background:#f3f5f9;font-family:Inter,Arial,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">
        <tr>
          <td align="center">
            <table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb;">
              <tr>
                <td style="background:#0f1e36;padding:22px 28px;color:#ffffff;">
                  <span style="font-size:20px;font-weight:800;letter-spacing:0.04em;">Megzcart</span>
                  <span style="color:#d9531e;font-size:24px;line-height:1;">•</span>
                  <p style="margin:4px 0 0;font-size:12px;color:#cbd5e1;">${title}</p>
                </td>
              </tr>
              <tr>
                <td style="padding:26px 28px;">
                  ${bodyHtml}
                </td>
              </tr>
              <tr>
                <td style="background:#f8fafc;padding:16px 28px;font-size:11px;color:#64748b;border-top:1px solid #e5e7eb;text-align:center;">
                  © ${new Date().getFullYear()} Megzcart Commerce · Automated order notification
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
  const html = wrapLayout(
    'Order Confirmation',
    `
    <h2 style="margin:0 0 8px;color:#0f1e36;font-size:20px;">Thank you for your order, ${order.customerName}!</h2>
    <p style="margin:0 0 18px;color:#475569;font-size:14px;">
      We have received your order <strong>${order.orderNumber}</strong> and it is now being prepared.
    </p>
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
      <tr><td>Subtotal</td><td align="right">${formatINR(order.subtotal)}</td></tr>
      ${order.couponDiscount > 0 ? `<tr><td style="color:#047857;">Coupon (${order.couponCode})</td><td align="right" style="color:#047857;">-${formatINR(order.couponDiscount)}</td></tr>` : ''}
      <tr><td>Delivery (${order.deliveryMethod})</td><td align="right">${order.deliveryCharge === 0 ? 'FREE' : formatINR(order.deliveryCharge)}</td></tr>
      <tr><td>Estimated Tax</td><td align="right">${formatINR(order.tax)}</td></tr>
      <tr><td style="padding-top:8px;border-top:1px solid #e5e7eb;font-weight:800;font-size:15px;color:#0f1e36;">Total</td><td align="right" style="padding-top:8px;border-top:1px solid #e5e7eb;font-weight:800;font-size:15px;color:#0f1e36;">${formatINR(order.totalAmount)}</td></tr>
    </table>
    <div style="background:#f8fafc;border-radius:10px;padding:14px;font-size:12px;color:#475569;">
      <strong style="color:#0f1e36;">Shipping Address</strong><br/>
      ${addr.fullName || order.customerName}<br/>
      ${[addr.houseNo, addr.street, addr.area].filter(Boolean).join(', ')}<br/>
      ${[addr.city, addr.state].filter(Boolean).join(', ')} — ${addr.pincode || ''}<br/>
      Phone: +91 ${addr.phone || order.customerPhone}
    </div>
    `
  );

  return sendEmail({
    to: order.customerEmail,
    subject: `Megzcart Order Confirmed — ${order.orderNumber}`,
    text: `Thank you for your order ${order.orderNumber}! Total: ${formatINR(order.totalAmount)}. Delivery method: ${order.deliveryMethod}.`,
    html,
  });
}

export async function sendAdminNewOrderEmail(order) {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail || adminEmail.includes('yourdomain.com')) {
    console.warn('[Email] ADMIN_EMAIL not configured — skipped admin order alert.');
    return { sent: false, reason: 'ADMIN_EMAIL not configured' };
  }

  const addr = order.shippingAddress || {};
  const html = wrapLayout(
    'New Order Alert (Admin)',
    `
    <h2 style="margin:0 0 8px;color:#d9531e;font-size:20px;">New Order Placed: ${order.orderNumber}</h2>
    <p style="margin:0 0 14px;color:#334155;font-size:14px;">
      <strong>${order.customerName}</strong> (${order.customerEmail} · +91 ${order.customerPhone}) just placed an order worth <strong>${formatINR(order.totalAmount)}</strong> via <strong>${order.paymentMethod}</strong>.
    </p>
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
    <p style="font-size:12px;color:#475569;margin:0;">
      <strong>Deliver to:</strong> ${[addr.houseNo, addr.street, addr.area, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}
    </p>
    `
  );

  return sendEmail({
    to: adminEmail,
    subject: `[Megzcart Admin] New Order ${order.orderNumber} — ${formatINR(order.totalAmount)}`,
    text: `New order ${order.orderNumber} placed by ${order.customerName} (${order.customerEmail}) for ${formatINR(order.totalAmount)}.`,
    html,
  });
}

export async function sendOrderStatusEmail(order, status) {
  const isDelivered = status === 'Delivered';
  const addr = order.shippingAddress || {};
  const headline = isDelivered
    ? `Your order ${order.orderNumber} has been delivered!`
    : `Update on your order ${order.orderNumber}: ${status}`;

  const message = isDelivered
    ? `Great news! Your package has been delivered to your address in ${addr.city || 'your city'}. We hope you love your purchase.`
    : `Your Megzcart order status has moved to <strong>${status}</strong>. We will notify you automatically at every milestone until delivery.`;

  const html = wrapLayout(
    isDelivered ? 'Order Delivered' : `Order Status: ${status}`,
    `
    <h2 style="margin:0 0 8px;color:${isDelivered ? '#047857' : '#0f1e36'};font-size:20px;">${headline}</h2>
    <p style="margin:0 0 18px;color:#475569;font-size:14px;">${message}</p>
    <div style="background:#f8fafc;border-left:4px solid ${isDelivered ? '#10b981' : '#d9531e'};padding:14px;border-radius:8px;margin-bottom:18px;font-size:13px;color:#334155;">
      <strong>Order ID:</strong> ${order.orderNumber}<br/>
      <strong>Current Stage:</strong> ${status}<br/>
      <strong>Total Amount:</strong> ${formatINR(order.totalAmount)} (${order.paymentMethod})<br/>
      <strong>Delivery Address:</strong> ${[addr.houseNo, addr.street, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ')}
    </div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">
      <tbody>${buildItemsTable(order.items)}</tbody>
    </table>
    `
  );

  return sendEmail({
    to: order.customerEmail,
    subject: isDelivered
      ? `Delivered: Megzcart Order ${order.orderNumber}`
      : `Order Update (${status}): ${order.orderNumber}`,
    text: `${headline} Current stage: ${status}. Total: ${formatINR(order.totalAmount)}.`,
    html,
  });
}
