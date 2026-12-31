import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentSession } from "../../lib/auth";
import { getOrderAlertStatus } from "../../lib/order-alerts";
import { requestTestAlert } from "./actions";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const panel = { border: "1px solid #d9e5da", borderRadius: 14, padding: "24px", background: "#fff" };
const labelStyle = { color: "#34553c", fontWeight: 650, fontSize: "15px" };
const actionStyle = { display: "inline-block", border: "none", borderRadius: 8, padding: "12px 18px", background: "#477d50", color: "#fff", fontWeight: 650, cursor: "pointer", textDecoration: "none" };

export default async function OrderAlertsPage({ searchParams }) {
  const session = await getCurrentSession();
  if (!session) redirect("/login?next=/admin/order-alerts");
  if (session.profile?.role !== "admin") redirect("/");
  const status = getOrderAlertStatus();
  const { result } = await searchParams;
  const items = [
    ["솔라피 API 키", status.apiReady],
    ["카카오 비즈니스 채널", status.channelReady],
    ["알림톡 템플릿 ID", status.templateReady],
    ["관리자 수신 번호", status.recipientReady]
  ];

  return <main>
    <section className="companyHero adminHero"><div className="companyHeroCopy"><p>SHINNONG HERB</p><h1>주문 알림톡</h1><span>ADMIN &gt; 주문 알림톡</span></div></section>
    <section className="adminManage contentWidth" style={{ paddingBottom: 60 }}>
      <Link href="/admin" style={{ color: "#477d50", textDecoration: "underline" }}>← 관리자 업무</Link>
      <div className="adminManageIntro" style={{ marginTop: 18 }}>
        <h1>주문 알림톡</h1>
        <p>주문 상태를 관리자 카카오톡으로 받아볼 수 있도록 연결합니다.</p>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,320px),1fr))", gap: 20, alignItems: "start" }}>
        <div style={panel}>
          <h2 style={{ marginTop: 0 }}>연동 준비 상태</h2>
          {items.map(([name, ready]) => <div key={name} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "14px 0", borderBottom: "1px solid #ecf0eb" }}>
            <span style={labelStyle}>{name}</span><span style={{ color: ready ? "#347049" : "#86734e", fontWeight: 600 }}>{ready ? "입력 완료" : "설정 필요"}</span>
          </div>)}
          <p style={{ marginTop: 18, lineHeight: 1.65, color: "#626b62", fontSize: 14 }}>입력 완료는 서버 설정 여부이며, 실제 채널·템플릿 승인과 발송 성공을 의미하지 않습니다. 키와 수신 번호는 화면에 표시하지 않습니다.</p>
          <a href="https://solapi.com/" target="_blank" rel="noopener noreferrer" style={actionStyle}>솔라피 가입 · 연결 설정</a>
        </div>
        <div style={panel}>
          <h2 style={{ marginTop: 0 }}>알림톡 예시</h2>
          <div style={{ padding: "18px 16px", background: "#f4f7f3", borderRadius: 12, lineHeight: 1.8, overflowWrap: "anywhere" }}>
            <strong>신농허브 주문 안내</strong><br/><br/>
            주문번호: SN-예시<br/>
            거래처: 예시한의원<br/>
            결제금액: 125,000원<br/>
            결제수단: 신용카드<br/>
            처리상태: 신규 주문 · 결제 완료<br/><br/>
            <span style={{ fontSize: 14 }}>신농허브 관리자에서 주문을 확인해 주세요.</span>
            <div style={{ marginTop: 12, textAlign: "center", padding: 8, border: "1px solid #c9d8c9", borderRadius: 6, background: "#fff", fontWeight: 600 }}>주문관리 바로가기</div>
          </div>
          <p style={{ color: "#626b62", fontSize: 14, lineHeight: 1.6 }}>이 예시는 실제 주문이나 발송 내역이 아닙니다.</p>
        </div>
        <div style={panel}>
          <h2 style={{ marginTop: 0 }}>발송 조건</h2>
          <ul style={{ paddingLeft: 20, lineHeight: 1.85, marginBottom: 20 }}>
            <li>신규 주문 및 결제 확인</li>
            <li>무통장입금·가상계좌 입금 대기 / 입금 완료</li>
            <li>취소·환불 요청</li>
          </ul>
          <p style={{ fontWeight: 650, color: "#856c36" }}>자동 발송: PG 실주문 연동 전까지 준비 중</p>
          <p style={{ fontSize: 14, color: "#626b62", lineHeight: 1.7 }}>심사 결제, 과거 주문, 수기 주문은 자동 발송 대상이 아닙니다. 입금 대기 주문은 출고하지 않습니다.</p>
          <hr style={{ border: 0, borderTop: "1px solid #e4ebe3", margin: "20px 0" }}/>
          <h3>연결 테스트</h3>
          {result === "accepted" && <p role="status" style={{ color: "#347049" }}>솔라피 발송 접수 완료. 카카오톡 수신과 솔라피 발송 내역을 확인하세요.</p>}
          {result === "failed" && <p role="alert" style={{ color: "#a2443c" }}>발송 성공 여부를 확인하지 못했습니다. 중복 발송 방지를 위해 솔라피 내역을 먼저 확인하세요.</p>}
          {result === "not-ready" && <p role="alert" style={{ color: "#a2443c" }}>연결 설정 또는 테스트 확인이 필요합니다.</p>}
          {status.testReady ? <form action={requestTestAlert}>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, lineHeight: 1.5, marginBottom: 14 }}><input type="checkbox" name="confirm" value="yes" required style={{ marginTop: 4 }}/> 지정 관리자 번호로 테스트 알림톡 1건을 보내는 데 동의합니다. 발송 비용이 발생할 수 있습니다.</label>
            <button type="submit" style={actionStyle}>테스트 알림톡 발송</button>
          </form> : <p style={{ fontSize: 14, color: "#626b62" }}>채널, 승인된 템플릿, API 키, 수신 번호를 설정한 뒤 테스트를 활성화할 수 있습니다.</p>}
        </div>
      </div>
      <div style={{ marginTop: 20 }}><Link href="/admin/orders" style={{ color: "#477d50", textDecoration: "underline" }}>주문관리 화면으로 이동</Link></div>
    </section>
  </main>;
}
