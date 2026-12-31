"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./payment-review.module.css";

let sdkPromise;
function loadSDK() {
  if (window.TossPayments) return Promise.resolve(window.TossPayments);
  if (!sdkPromise) {
    sdkPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://js.tosspayments.com/v2/standard";
      script.async = true;
      const fail = () => {
        clearTimeout(timer);
        script.remove();
        reject(new Error("토스페이먼츠 결제창을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."));
      };
      const timer = setTimeout(fail, 20000);
      script.onload = () => {
        clearTimeout(timer);
        if (window.TossPayments) resolve(window.TossPayments);
        else fail();
      };
      script.onerror = fail;
      document.head.appendChild(script);
    }).catch(error => { sdkPromise = null; throw error; });
  }
  return sdkPromise;
}

const methods = ["신용·체크·법인카드","실시간 계좌이체","가상계좌","간편결제"];
const money = value => Number(value).toLocaleString("ko-KR")+"원";

function PaymentMethods() {
  return <div className={styles.methods} aria-label="결제창에서 선택할 수 있는 결제수단">
    {methods.map(method=><span key={method}>{method}</span>)}
  </div>;
}

export default function PaymentReview({clientKey, items, amount, disabled=false, onBusyChange}) {
  const live=useRef(false);
  const opening=useRef(false);
  const modal=useRef(null);
  const controller=useRef(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const amountValid=Number.isSafeInteger(amount)&&amount>0&&items.length>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.quantity))&&item.quantity>0);
  const keyValid=typeof clientKey==="string"&&/^test_gck_/.test(clientKey);

  function finish(message="") {
    const win=modal.current;
    modal.current=null;
    opening.current=false;
    try { win?.destroy?.(); } catch {}
    if(live.current) {
      setBusy(false);
      onBusyChange?.(false);
      if(message)setError(message);
    }
  }
  useEffect(()=>{
    live.current=true;
    return ()=>{
      live.current=false;
      controller.current?.abort();
      const win=modal.current;
      modal.current=null;
      opening.current=false;
      try{win?.destroy?.()}catch{}
      onBusyChange?.(false);
    };
  },[onBusyChange]);

  async function openPaymentWindow() {
    if(disabled||!amountValid||!keyValid||opening.current)return;
    opening.current=true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    const abort=new AbortController();
    controller.current=abort;
    try{
      // Validate the exact cart total before presenting the provider's payment window.
      const response=await fetch("/api/payments/test/prepare",{
        method:"POST",headers:{"Content-Type":"application/json"},signal:abort.signal,
        body:JSON.stringify({items:items.map(item=>({product_id:item.id,quantity:item.quantity})),amount})
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"결제 금액을 확인하지 못했습니다.");
      if(data.amount!==amount)throw new Error("상품 가격이 변경되었습니다. 화면을 새로고침해 주세요.");
      const TossPayments=await loadSDK();
      if(!live.current||abort.signal.aborted)return;
      const widgets=TossPayments(clientKey).widgets({customerKey:crypto.randomUUID()});
      await widgets.setAmount({currency:"KRW",value:data.amount});
      if(!live.current||abort.signal.aborted)return;
      // The UI is supplied by Toss Payments, not a simulated card-entry form.
      const orderName="신농허브 약재 주문 "+items.length+"품목 (테스트)";
      const win=await widgets.renderPaymentWindow({orderName});
      if(!live.current||abort.signal.aborted){try{win.destroy()}catch{};return;}
      modal.current=win;
      let requested=false;
      win.on("cancel",()=>{
        if(modal.current===win)finish("테스트 결제를 취소했습니다. 실제 주문이나 결제는 발생하지 않았습니다.");
      });
      win.on("paymentRequest",async()=>{
        if(!live.current||modal.current!==win||requested)return;
        requested=true;
        try{
          const origin=window.location.origin;
          await widgets.requestPayment({
            orderId:data.orderId,orderName,
            successUrl:origin+"/payment/test-result?result=success",
            failUrl:origin+"/payment/test-result?result=fail"
          });
        }catch(e){
          if(modal.current===win)finish(e?.message||"테스트 결제를 진행하지 못했습니다. 다시 시도해 주세요.");
        }
      });
    }catch(e){
      if(live.current&&!abort.signal.aborted)finish(e?.message||"결제창을 열지 못했습니다. 다시 시도해 주세요.");
    }
  }

  return <section className={styles.panel} aria-labelledby="payment-review-title">
    <div className={styles.heading}><h3 id="payment-review-title">결제수단</h3><span className={styles.tag}>PG 심사용 테스트</span></div>
    <PaymentMethods/>
    <p className={styles.note}>결제하기를 누르면 토스페이먼츠 결제창에서 결제수단과 카드사를 선택할 수 있습니다.</p>
    <p className={styles.notice}>테스트 전용입니다. 실제 결제·주문 접수·배송·거래잔액 변경은 발생하지 않습니다.</p>
    <div className={styles.total}><span>테스트 결제금액</span><strong>{money(amount)}</strong></div>
    {!keyValid&&<p role="alert" className={styles.error}>테스트용 클라이언트 키 설정을 확인해 주세요.</p>}
    {!amountValid&&<p role="alert" className={styles.error}>결제할 수 있는 상품과 금액을 확인해 주세요.</p>}
    {error&&<p role="status" className={styles.error}>{error}</p>}
    <button className={styles.payButton} type="button" disabled={disabled||busy||!amountValid||!keyValid} onClick={openPaymentWindow}>{busy?"결제창 진행 중…":"결제하기"}</button>
  </section>;
}
