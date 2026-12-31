"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import styles from "./payment-review.module.css";

let sdkPromise;
function loadSDK() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.tosspayments.com/v2/standard";
      script.async = true;
      script.onload = () => window.TossPayments ? resolve(window.TossPayments) : reject(new Error("결제 SDK를 불러오지 못했습니다."));
      script.onerror = () => { script.remove(); reject(new Error("결제 모듈 연결에 실패했습니다. 인터넷 연결을 확인해 주세요.")); };
      document.head.appendChild(script);
    }).catch(error => { sdkPromise = null; throw error; });
  }
  return sdkPromise;
}
const money = value => Number(value).toLocaleString("ko-KR")+"원";

export function PaymentComingSoon({showReviewLink}) {
  return <section className={styles.panel} aria-labelledby="payment-method-title">
    <div className={styles.heading}><h3 id="payment-method-title">결제수단</h3><span className={styles.tag}>PG 심사 준비 중</span></div>
    <div className={styles.current}>현재 결제 방식 · 기존 거래처 주문 접수</div>
    <div className={styles.methods} aria-label="도입 예정 결제수단">
      {["신용·체크·법인카드","실시간 계좌이체","가상계좌","간편결제"].map(method=><span key={method}>{method}</span>)}
    </div>
    <p className={styles.note}>전자결제는 PG 계약 및 심사 완료 후 이용하실 수 있습니다. 현재는 결제하기를 눌러도 실제 결제 없이 주문만 접수됩니다.</p>
    {showReviewLink && <Link className={styles.reviewLink} href="/cart?pgReview=1">PG 심사용 결제 테스트 →</Link>}
  </section>;
}

export default function PaymentReview({clientKey, items, amount}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const methodsId = "toss-methods-"+id;
  const agreementId = "toss-agreement-"+id;
  const widgets = useRef(null);
  const inFlight = useRef(false);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [retry,setRetry] = useState(0);
  const [agreed,setAgreed] = useState(false);
  const amountValid=Number.isSafeInteger(amount)&&amount>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.quantity))&&item.quantity>0);

  useEffect(()=>{
    let active = true;
    let methods, agreement;
    setReady(false);
    setError("");
    if (!amountValid) { setError("결제할 수 있는 상품과 금액을 확인해 주세요."); return; }
    if (!/^test_gck_/.test(clientKey)) { setError("테스트용 결제위젯 클라이언트 키가 필요합니다."); return; }
    (async()=>{
      try{
        const TossPayments = await loadSDK();
        if(!active)return;
        const instance = TossPayments(clientKey).widgets({customerKey:crypto.randomUUID()});
        await instance.setAmount({currency:"KRW",value:amount});
        if(!active)return;
        methods = await instance.renderPaymentMethods({selector:"#"+methodsId,variantKey:"DEFAULT"});
        if(!active){methods?.destroy?.();return;}
        agreement = await instance.renderAgreement({selector:"#"+agreementId,variantKey:"AGREEMENT"});
        if(!active){agreement?.destroy?.();return;}
        widgets.current=instance;
        setReady(true);
      }catch(e){
        if(active)setError("토스페이먼츠 결제수단을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
      }
    })();
    return ()=>{active=false;widgets.current=null;try{methods?.destroy?.();agreement?.destroy?.()}catch{}};
  },[clientKey,amount,amountValid,methodsId,agreementId,retry]);

  async function pay() {
    if(!ready||!widgets.current||!agreed||inFlight.current)return;
    inFlight.current=true;
    setBusy(true);
    setError("");
    try{
      const response=await fetch("/api/payments/test/prepare",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({items:items.map(item=>({product_id:item.id,quantity:item.quantity})),amount})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"결제 금액을 확인하지 못했습니다.");
      if(data.amount!==amount)throw new Error("상품 가격이 변경되었습니다. 화면을 새로고침해 주세요.");
      const origin=window.location.origin;
      await widgets.current.requestPayment({
        orderId:data.orderId,orderName:"신농허브 약재 주문 (테스트)",
        successUrl:origin+"/payment/test-result?result=success",
        failUrl:origin+"/payment/test-result?result=fail"
      });
    }catch(e){setError(e.message||"결제창을 열지 못했습니다. 다시 시도해 주세요.");}
    finally{inFlight.current=false;setBusy(false);}
  }

  return <section className={styles.panel} aria-labelledby="payment-review-title">
    <div className={styles.heading}><h3 id="payment-review-title">결제수단 선택</h3><span className={styles.tag}>테스트 전용</span></div>
    <p className={styles.notice}>PG 심사용 결제입니다. 실제 결제나 주문 접수, 배송, 거래잔액 변경은 발생하지 않습니다.</p>
    {!ready&&!error&&<p className={styles.note} role="status">토스페이먼츠 결제수단을 불러오는 중입니다.</p>}
    <div id={methodsId} className={styles.widget}/>
    <div id={agreementId} className={styles.widget}/>
    <label className={styles.check}><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>setAgreed(e.target.checked)}/>주문내역과 배송·교환·반품 안내를 확인하였으며 테스트 결제 진행에 동의합니다.</label>
    {error&&<p role="alert" className={styles.error}>{error} {!ready&&<button type="button" onClick={()=>setRetry(n=>n+1)} className={styles.retry}>다시 시도</button>}</p>}
    <button className={styles.payButton} type="button" disabled={!ready||!agreed||busy} onClick={pay}>{busy?"처리 중…":money(amount)+" 테스트 결제하기"}</button>
  </section>;
}
