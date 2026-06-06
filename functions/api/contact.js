const RESEND_ENDPOINT = "https://api.resend.com/emails";
const MAX_FIELD_LENGTH = 2000;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });

const clean = (value) => String(value || "").trim().slice(0, MAX_FIELD_LENGTH);

const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const buildMessageHtml = ({ category, name, email, phone, message }) => `
  <h2>G&amp;L Webサイトからお問い合わせがありました</h2>
  <table style="border-collapse:collapse;width:100%;max-width:720px">
    <tr><th align="left" style="border:1px solid #ddd;padding:8px;background:#f5f5f5">お問い合わせ項目</th><td style="border:1px solid #ddd;padding:8px">${escapeHtml(category)}</td></tr>
    <tr><th align="left" style="border:1px solid #ddd;padding:8px;background:#f5f5f5">お名前</th><td style="border:1px solid #ddd;padding:8px">${escapeHtml(name)}</td></tr>
    <tr><th align="left" style="border:1px solid #ddd;padding:8px;background:#f5f5f5">メールアドレス</th><td style="border:1px solid #ddd;padding:8px">${escapeHtml(email)}</td></tr>
    <tr><th align="left" style="border:1px solid #ddd;padding:8px;background:#f5f5f5">電話番号</th><td style="border:1px solid #ddd;padding:8px">${escapeHtml(phone)}</td></tr>
    <tr><th align="left" style="border:1px solid #ddd;padding:8px;background:#f5f5f5">お問い合わせ内容</th><td style="border:1px solid #ddd;padding:8px;white-space:pre-wrap">${escapeHtml(message)}</td></tr>
  </table>
`;

const buildMessageText = ({ category, name, email, phone, message }) => [
  "G&L Webサイトからお問い合わせがありました。",
  "",
  `お問い合わせ項目: ${category}`,
  `お名前: ${name}`,
  `メールアドレス: ${email}`,
  `電話番号: ${phone}`,
  "",
  "お問い合わせ内容:",
  message
].join("\n");

async function verifyTurnstile(token, ip, env) {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token) return false;

  const body = new FormData();
  body.append("secret", env.TURNSTILE_SECRET_KEY);
  body.append("response", token);
  if (ip) body.append("remoteip", ip);

  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body
  });

  const result = await response.json().catch(() => ({}));
  return Boolean(result.success);
}

export async function onRequestPost({ request, env }) {
  if (!env.RESEND_API_KEY) {
    return json({ message: "メール送信設定が未完了です。" }, 500);
  }

  const payload = await request.json().catch(() => null);
  if (!payload) {
    return json({ message: "送信内容を確認してください。" }, 400);
  }

  if (clean(payload.website)) {
    return json({ message: "送信が完了しました。" });
  }

  const data = {
    category: clean(payload.category),
    name: clean(payload.name),
    email: clean(payload.email),
    phone: clean(payload.phone),
    message: clean(payload.message),
    privacy: clean(payload.privacy)
  };

  if (!data.category || !data.name || !data.email || !data.phone || !data.message) {
    return json({ message: "必須項目を入力してください。" }, 400);
  }

  if (!isEmail(data.email)) {
    return json({ message: "メールアドレスの形式を確認してください。" }, 400);
  }

  if (data.privacy !== "同意する") {
    return json({ message: "個人情報の取扱いへの同意が必要です。" }, 400);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "";
  const turnstileOk = await verifyTurnstile(payload["cf-turnstile-response"], ip, env);
  if (!turnstileOk) {
    return json({ message: "認証に失敗しました。もう一度お試しください。" }, 400);
  }

  const to = env.CONTACT_TO || "info@gandl.ltd";
  const from = env.CONTACT_FROM || "G&L Website <noreply@gandl.ltd>";
  const subject = `【G&L】お問い合わせ: ${data.category}`;

  const response = await fetch(RESEND_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from,
      to,
      reply_to: data.email,
      subject,
      html: buildMessageHtml(data),
      text: buildMessageText(data)
    })
  });

  if (!response.ok) {
    return json({ message: "メール送信に失敗しました。時間をおいて再度お試しください。" }, 502);
  }

  return json({ message: "送信が完了しました。" });
}

export function onRequestGet() {
  return json({ message: "Method Not Allowed" }, 405);
}
