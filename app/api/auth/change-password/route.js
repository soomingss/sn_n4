import { NextResponse } from "next/server";
import { getCurrentSession } from "../../../lib/auth";

export const runtime = "nodejs";

const result = (body, status = 200) => NextResponse.json(body, {
  status, headers: { "Cache-Control": "no-store" }
});

export async function POST(request) {
  try {
    const session = await getCurrentSession();
    if (!session) return result({ message: "로그인이 필요합니다." }, 401);
    if (request.headers.get("sec-fetch-site") === "cross-site") return result({ message: "잘못된 요청입니다." }, 403);
    if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return result({ message: "잘못된 요청입니다." }, 415);
    }
    const body = await request.json().catch(() => null);
    const { currentPassword, newPassword, newPasswordConfirm } = body || {};
    if (typeof currentPassword !== "string" || !currentPassword || currentPassword.length > 1024 ||
        typeof newPassword !== "string" || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
      return result({ message: "현재 비밀번호와 8자 이상, 72바이트 이하의 새 비밀번호를 입력해 주세요." }, 400);
    }
    if (newPassword !== newPasswordConfirm) return result({ message: "새 비밀번호가 일치하지 않습니다." }, 400);
    if (currentPassword === newPassword) return result({ message: "현재 비밀번호와 다른 비밀번호를 입력해 주세요." }, 400);

    const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key || !session.user.email) return result({ message: "회원 정보를 확인할 수 없습니다." }, 500);

    // Reauthenticate this session's own account. Never accept an account ID or email from the client.
    const authRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ email: session.user.email, password: currentPassword }),
      cache: "no-store"
    });
    if (authRes.status === 429) return result({ message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429);
    if (authRes.status >= 500) return result({ message: "인증 서비스에 일시적인 오류가 발생했습니다." }, 502);
    if (!authRes.ok) return result({ message: "현재 비밀번호가 올바르지 않습니다." }, 401);
    const auth = await authRes.json();
    if (!auth?.access_token || auth?.user?.id !== session.user.id) {
      return result({ message: "회원 계정 연결을 확인해 주세요." }, 403);
    }

    // Use the verified user's token, not administrator privileges, to change the password.
    const updateRes = await fetch(`${url}/auth/v1/user`, {
      method: "PUT",
      headers: { apikey: key, Authorization: `Bearer ${auth.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ password: newPassword, current_password: currentPassword }),
      cache: "no-store"
    });
    if (updateRes.status === 429) return result({ message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." }, 429);
    if (!updateRes.ok) {
      const detail = await updateRes.json().catch(() => ({}));
      if (detail?.code === "weak_password" || detail?.code === "same_password") {
        return result({ message: "기존 비밀번호와 다른, 더 안전한 비밀번호를 입력해 주세요." }, 400);
      }
      return result({ message: "비밀번호 변경에 실패했습니다. 다시 시도해 주세요." }, 502);
    }
    return result({ ok: true });
  } catch {
    // Never log password inputs or authentication responses.
    return result({ message: "비밀번호 변경 중 오류가 발생했습니다." }, 500);
  }
}
