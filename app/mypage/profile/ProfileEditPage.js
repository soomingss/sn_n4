"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ProfileEditPage({ profile }) {
  const router = useRouter();
  const [form, setForm] = useState({
    company_name: profile?.company_name || "",
    contact_name: profile?.contact_name || "",
    phone: profile?.phone || "",
    email: profile?.email || "",
  });
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setMessage("");
    const r = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      setMessage(d.error || "수정에 실패했습니다.");
      setSaving(false);
      return;
    }
    router.push("/mypage");
    router.refresh();
  };

  return <>
  <form className="profilePageForm" onSubmit={save}>
    {[['상호명','company_name'],['담당자명','contact_name'],['연락처','phone'],['이메일','email']].map(([label,key]) => <label key={key}><span>{label}</span><input value={form[key]} onChange={e => setForm(v => ({...v,[key]:e.target.value}))} /></label>)}
    <div className="profileReadonly"><span>아이디</span><b>{profile?.username || "-"}</b></div>
    <p className="profilePageNote">아이디 · 승인상태는 관리자만 변경할 수 있습니다.</p>
    {message && <p className="profilePageMessage">{message}</p>}
    <div className="profilePageActions"><button type="button" className="profileCancel" onClick={() => router.back()} disabled={saving}>취소</button><button type="submit" className="profileSave" disabled={saving}>{saving ? "수정중..." : "수정완료"}</button></div>
  </form>
  <PasswordChangeForm />
  </>;
}

function PasswordChangeForm() {
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", newPasswordConfirm: "" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const fields = [
    ["현재 비밀번호", "currentPassword", "current-password"],
    ["새 비밀번호", "newPassword", "new-password"],
    ["새 비밀번호 확인", "newPasswordConfirm", "new-password"],
  ];

  async function changePassword(event) {
    event.preventDefault();
    if (saving) return;
    setNotice(null);
    const { currentPassword, newPassword, newPasswordConfirm } = passwords;
    if (!currentPassword || newPassword.length < 8) {
      setNotice({ ok: false, text: "현재 비밀번호와 8자 이상인 새 비밀번호를 입력해 주세요." });
      return;
    }
    if (newPassword !== newPasswordConfirm) {
      setNotice({ ok: false, text: "새 비밀번호가 일치하지 않습니다." });
      return;
    }
    if (currentPassword === newPassword) {
      setNotice({ ok: false, text: "현재 비밀번호와 다른 비밀번호를 입력해 주세요." });
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/auth/change-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(passwords), cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "비밀번호 변경에 실패했습니다.");
      setPasswords({ currentPassword: "", newPassword: "", newPasswordConfirm: "" });
      setNotice({ ok: true, text: "비밀번호가 변경되었습니다. 다음 로그인부터 새 비밀번호를 사용해 주세요." });
    } catch (error) {
      setNotice({ ok: false, text: error.message || "비밀번호 변경에 실패했습니다. 다시 시도해 주세요." });
    } finally {
      setSaving(false);
    }
  }

  return <form className="profilePageForm" onSubmit={changePassword} aria-labelledby="password-change-title">
    <h2 id="password-change-title" style={{margin:0,fontSize:20}}>비밀번호 변경</h2>
    {fields.map(([label,key,autocomplete]) => <label key={key}>
      <span>{label}</span>
      <input type="password" name={key} autoComplete={autocomplete} required
        minLength={key === "currentPassword" ? undefined : 8}
        maxLength={key === "currentPassword" ? 1024 : 72}
        value={passwords[key]} disabled={saving}
        onChange={event => setPasswords(old => ({...old,[key]:event.target.value}))} />
    </label>)}
    <p className="profilePageNote">새 비밀번호는 8자 이상으로 입력해 주세요.</p>
    {notice && <p className="profilePageMessage" role={notice.ok ? "status" : "alert"} style={notice.ok ? {color:"#315f4e"} : undefined}>{notice.text}</p>}
    <div className="profilePageActions"><button type="submit" className="profileSave" disabled={saving}>{saving ? "변경중..." : "비밀번호 변경"}</button></div>
  </form>;
}
