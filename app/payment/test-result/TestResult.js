"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import styles from "../payment-review.module.css";

const labels={approved:"테스트 결제 승인 완료",waiting_deposit:"테스트 가상계좌 발급 완료",awaiting_test_key:"테스트 결제 인증 응답 확인",error:"테스트 결제 실패",cancelled:"테스트 결제 취소 또는 실패",loading:"테스트 결제 결과 확인 중"};
export default function TestResult({result,orderId,paymentKey,amount}){
  const [state,setState]=useState(result==="success"?"loading":"cancelled");
  const [message,setMessage]=useState("");
  const [verifiedAmount,setVerifiedAmount]=useState(0);
  const started=useRef(false);
  useEffect(()=>{
    if(result!=="success"||started.current)return;
    started.current=true;
    (async()=>{
      try{
        const res=await fetch("/api/payments/test/confirm",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({orderId,paymentKey,amount})});
        const data=await res.json();
        if(!res.ok)throw new Error(data.error||"테스트 결제 확인에 실패했습니다.");
        setState(data.state);setVerifiedAmount(data.amount);
      }catch(e){setState("error");setMessage(e.message);}
      finally{window.history.replaceState({}, "", "/payment/test-result?result="+encodeURIComponent(result));}
    })();
  },[result,orderId,paymentKey,amount]);
  return <section className={styles.result}>
    <p className={styles.tag}>토스페이먼츠 · 테스트 전용</p>
    <h1 aria-live="polite">{labels[state]||labels.error}</h1>
    {verifiedAmount>0&&<p>테스트 금액 <strong>{verifiedAmount.toLocaleString("ko-KR")}원</strong></p>}
    {state==="awaiting_test_key"&&<p>결제창 인증 응답과 주문 금액을 확인했습니다. 가맹점 테스트 승인 키가 설정되면 서버에서 승인까지 테스트할 수 있습니다. 현재 승인된 결제는 없습니다.</p>}
    {state==="waiting_deposit"&&<p>가상계좌 발급만 완료된 상태입니다. 입금이 확인된 것은 아닙니다.</p>}
    {message&&<p role="alert" className={styles.error}>{message}</p>}
    <p className={styles.notice}>실제 결제 또는 주문 접수는 발생하지 않았으며 거래잔액과 장바구니는 변경되지 않습니다.</p>
    <Link href="/cart?pgReview=1">심사용 장바구니로 돌아가기</Link>
    <Link href="/cart">일반 주문 화면으로 돌아가기</Link>
  </section>;
}
