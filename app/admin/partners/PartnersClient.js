"use client";
import { useEffect, useMemo, useState } from "react";
import { PARTNER_GRADES, normalizePartnerGrade } from "../../lib/partner-pricing";

const labels = { pending: "승인 대기", approved: "승인 완료", rejected: "승인 거절" };
export default function PartnersClient() {
  const [items, setItems] = useState([]); const [tab, setTab] = useState("pending"); const [search, setSearch] = useState(""); const [message, setMessage] = useState(""); const [grades,setGrades]=useState({});
  const load = async () => { const r=await fetch("/api/admin/partners",{cache:"no-store"}); const d=await r.json(); if(r.ok){setItems(d.profiles||[]);setGrades(Object.fromEntries((d.profiles||[]).map(x=>[x.id,normalizePartnerGrade(x.price_grade)])))} else setMessage(d.message||"목록을 불러오지 못했습니다."); };
  useEffect(()=>{load();},[]);
  const filtered=useMemo(()=>items.filter(x=>x.status===tab && (!search || `${x.company_name} ${x.username} ${x.contact_name}`.toLowerCase().includes(search.toLowerCase()))),[items,tab,search]);
  const change=async(id,status=null)=>{ setMessage(""); const price_grade=grades[id]||""; if(status==="approved"&&!price_grade){setMessage("거래처 구분을 먼저 선택해주세요.");return;} const r=await fetch("/api/admin/partners",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id,status,price_grade})}); const d=await r.json().catch(()=>({})); if(!r.ok){setMessage(d.message||"처리 중 오류가 발생했습니다.");return;} setMessage(status==="approved"?"거래처 구분을 지정하고 거래처를 승인했습니다.":status==="rejected"?"거래처 신청을 거절했습니다.":"거래처 구분을 변경했습니다."); await load(); };
  const count=(s)=>items.filter(x=>x.status===s).length;
  const gradeSelect=x=><select className="partnerGradeSelect" value={grades[x.id]||""} onChange={e=>setGrades(g=>({...g,[x.id]:e.target.value}))}><option value="">구분 선택</option>{PARTNER_GRADES.map(g=><option key={g.id} value={g.id}>{g.label}{g.discount?` (${g.discount}% 할인 · 무료배송)`:""}</option>)}</select>;
  const actions=x=><div className="adminActions partnerActions">{gradeSelect(x)}{x.status==="approved"?<><button onClick={()=>change(x.id)}>등급 저장</button><button className="outline" onClick={()=>change(x.id,"pending")}>승인대기로 변경</button></>:<><button onClick={()=>change(x.id,"approved")}>승인</button><button className="outline" onClick={()=>change(x.id,"rejected")}>거절</button></>}</div>;
  return <section className="adminManage contentWidth">
    <div className="adminManageIntro"><h1>거래처 승인 관리</h1><p>신규 거래처는 등급을 지정해 승인합니다. 일반은 기준가, 관악은 4% 할인·무료배송, 구로는 3% 할인·무료배송이며 동일 상품 20개 이상은 더 큰 5% 할인만 적용됩니다.</p></div>
    <div className="adminSummary"><div><span>승인 대기</span><b>{count("pending")}</b></div><div><span>승인 완료</span><b>{count("approved")}</b></div><div><span>승인 거절</span><b>{count("rejected")}</b></div></div>
    <div className="adminToolbar"><div className="adminTabs">{["pending","approved","rejected"].map(s=><button key={s} className={tab===s?"active":""} onClick={()=>setTab(s)}>{labels[s]}</button>)}</div><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="업체명 또는 아이디 검색" /></div>
    {message && <div className="adminMessage">{message}</div>}
    <div className="adminTableWrap"><table className="adminTable"><thead><tr><th>신청일</th><th>업체명</th><th>담당자</th><th>아이디</th><th>연락처</th><th>이메일</th><th>상태</th><th>거래처 구분 / 관리</th></tr></thead><tbody>{filtered.length?filtered.map(x=><tr key={x.id}><td>{x.created_at?new Date(x.created_at).toLocaleDateString("ko-KR"):"-"}</td><td>{x.company_name}</td><td>{x.contact_name}</td><td>{x.username}</td><td>{x.phone}</td><td>{x.email}</td><td><span className={`statusPill ${x.status}`}>{labels[x.status]||x.status}</span></td><td>{actions(x)}</td></tr>):<tr><td colSpan="8" className="emptyRow">해당 거래처가 없습니다.</td></tr>}</tbody></table></div>
    <div className="adminMobileCards">{filtered.length?filtered.map(x=><article key={x.id}><div><b>{x.company_name}</b><span className={`statusPill ${x.status}`}>{labels[x.status]||x.status}</span></div><p>담당자 {x.contact_name}</p><p>아이디 {x.username}</p><p>{x.phone}</p><p>{x.email}</p>{actions(x)}</article>):<p className="emptyMobile">해당 거래처가 없습니다.</p>}</div>
  </section>;
}
