const GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxtHVvNRA4h5KKOrhu60aRqNIJOHLses3r3IXF_ELAZ7Nym9T4i18k9Fakb0SR1gjfQNA/exec";
const ALLOWED_ORIGIN = "https://nzukpc-cmd.github.io";
const MAX_BODY_BYTES = 10_000;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders(origin),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export default {
  async fetch(request) {
    const origin = request.headers.get("Origin");
    if (origin !== ALLOWED_ORIGIN) {
      return new Response("Forbidden", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    if (request.method !== "POST") {
      return jsonResponse({ ok: false, message: "POST 요청만 허용됩니다." }, 405, origin);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return jsonResponse({ ok: false, message: "신청 데이터가 너무 큽니다." }, 413, origin);
    }

    try {
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
        return jsonResponse({ ok: false, message: "신청 데이터가 너무 큽니다." }, 413, origin);
      }

      const data = JSON.parse(rawBody);
      const name = String(data.name || "").trim();
      const phone = String(data.phone || "").trim();
      if (!name || !phone) {
        return jsonResponse({ ok: false, message: "성함과 전화번호는 필수입니다." }, 400, origin);
      }

      // Apps Script reads e.postData.contents, so send JSON as a simple text/plain request.
      const upstream = await fetch(GAS_WEB_APP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          name: name.slice(0, 200),
          phone: phone.slice(0, 100),
          type: String(data.type || "").slice(0, 200),
          message: String(data.message || "").slice(0, 5000),
        }),
        redirect: "follow",
      });

      const responseText = await upstream.text();
      let result;
      try {
        result = JSON.parse(responseText);
      } catch {
        return jsonResponse({ ok: false, message: "신청 서버에서 올바른 응답을 받지 못했습니다." }, 502, origin);
      }

      return jsonResponse(result, upstream.ok ? 200 : 502, origin);
    } catch (error) {
      return jsonResponse(
        { ok: false, message: error instanceof SyntaxError ? "신청 데이터 형식이 올바르지 않습니다." : "신청 서버에 연결하지 못했습니다." },
        error instanceof SyntaxError ? 400 : 502,
        origin,
      );
    }
  },
};
