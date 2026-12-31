"use client";

import {useEffect,useId,useRef,useState} from "react";
import Link from "next/link";
import {restoreCart} from "../lib/cart";
import {BULK_MINIMUM} from "../lib/bulk-order";
import {partnerGradeInfo,partnerUnitPrice,partnerShippingFee,partnerDiscountLabel} from "../lib/partner-pricing";
import {DELIVERY_REQUEST_MAX_LENGTH} from "../lib/delivery-request";
import {productDisplayName,productSpecs} from "../lib/product-display";
import ProductImage from "../ProductImage";
import RefundPolicyDialog from "../products/RefundPolicyDialog";
import {loadTossSDK} from "../lib/toss-sdk";
import styles from "./checkout.module.css";

const won=value=>Number(value).toLocaleString("ko-KR")+"원";

function PaymentSummary({base,bulkDiscount,gradeDiscount,gradeInfo,shipping,amount,agreed,onAgree,busy,ready,valid,onPay,refundPolicy,method,bankResult}){
  return <aside className={styles.summary} aria-label="최종 결제금액">
    <h2>결제금액</h2>
    <dl className={styles.amounts}>
      <div><dt>총 상품금액</dt><dd>{won(base)}</dd></div>
      {gradeInfo.discount>0&&<div><dt>{gradeInfo.label} 거래처 할인</dt><dd className={styles.discount}>−{won(gradeDiscount)}</dd></div>}
      <div><dt>동일 품목 대량구매 할인</dt><dd className={styles.discount}>−{won(bulkDiscount)}</dd></div>
      <div><dt>배송비</dt><dd>{won(shipping)}{gradeInfo.freeShipping?" (무료배송)":""}</dd></div>
    </dl>
    <div className={styles.finalAmount}><span>총 결제금액</span><strong>{won(amount)}</strong></div>
    <label className={styles.check}><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>onAgree(e.target.checked)}/><span>주문 내용 및 배송·교환·반품 안내를 확인하고 테스트 결제에 동의합니다.</span></label>
    <div className={styles.policyLinks}><Link href="/order-delivery" target="_blank" rel="noopener noreferrer">주문·배송 안내 ↗</Link><RefundPolicyDialog shortLabel>{refundPolicy}</RefundPolicyDialog></div>
    <button className={styles.payButton} type="button" onClick={onPay} disabled={!ready||!valid||!agreed||busy||!!bankResult}>{busy?"처리 중…":bankResult?"테스트 입금 대기":method==="bank"?"무통장입금 테스트":method==="virtual"?"은행 선택하기 (테스트)":won(amount)+" 결제하기"}</button>
    <p className={styles.summaryNote}>{method==="bank"?"실제 송금·주문 없이 입금 대기 상태만 확인합니다.":"실제 출금 없이 진행되는 테스트 결제입니다."}</p>
  </aside>;
}

export default function CheckoutClient({products,profile,owner,clientKey,approvalConfigured,virtualClientKey,virtualApprovalConfigured,showKeyStatus,refundPolicy,shippingNotice}){
  const [items,setItems]=useState([]);
  const [loaded,setLoaded]=useState(false);
  const [deliveryRequest,setDeliveryRequest]=useState("");
  const [address,setAddress]=useState("");
  const [cartNotice,setCartNotice]=useState("");
  const [sdkError,setSdkError]=useState("");
  const [paymentError,setPaymentError]=useState("");
  const [ready,setReady]=useState(false);
  const [busy,setBusy]=useState(false);
  const [agreed,setAgreed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [method,setMethod]=useState("widget");
  const [bankResult,setBankResult]=useState(null);
  const [bankDetails,setBankDetails]=useState(null);
  const [bankError,setBankError]=useState("");
  const [bankRetry,setBankRetry]=useState(0);
  const [copyStatus,setCopyStatus]=useState("");
  const widgetRef=useRef(null);
  const requestRef=useRef(false);
  const unique=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const methodsId="checkout-methods-"+unique;
  const agreementId="checkout-agreement-"+unique;
  const noteKey="shinnong-delivery-note:"+owner;
  const gradeInfo=partnerGradeInfo(profile.priceGrade);
  useEffect(()=>{
    try{
      const stored=JSON.parse(localStorage.getItem("shinnong-cart")||"{}")||{};
      const cart=restoreCart(stored,products);
      const rows=Object.values(cart).map(item=>({...item,basePrice:item.price,price:partnerUnitPrice(item.price,profile.priceGrade,item.quantity),discountLabel:partnerDiscountLabel(profile.priceGrade,item.quantity)}));
      if(Object.keys(stored).length>rows.length)setCartNotice("현재 주문할 수 없는 상품이 제외되었습니다. 장바구니에서 주문목록을 확인해 주세요.");
      setItems(rows);
      const note=sessionStorage.getItem(noteKey);
      if(note)setDeliveryRequest(note.slice(0,DELIVERY_REQUEST_MAX_LENGTH));
    }catch{setCartNotice("장바구니 정보를 불러오지 못했습니다.");}
    finally{setLoaded(true);}
  },[products,noteKey,profile.priceGrade]);
  const valid=loaded&&items.length>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.price))&&Number(item.price)>=0&&Number.isSafeInteger(item.quantity)&&item.quantity>0);
  const base=items.reduce((s,i)=>s+Number(i.basePrice||0)*i.quantity,0);
  const subtotal=items.reduce((s,i)=>s+Number(i.price||0)*i.quantity,0);
  const bulkDiscount=items.filter(i=>i.quantity>=BULK_MINIMUM).reduce((s,i)=>s+(Number(i.basePrice||0)-Number(i.price||0))*i.quantity,0);
  const gradeDiscount=base-subtotal-bulkDiscount;
  const shipping=partnerShippingFee(subtotal,items.length,profile.priceGrade);
  const amount=subtotal+shipping;
  const amountValid=valid&&Number.isSafeInteger(amount)&&amount>0;
  const keyValid=typeof clientKey==="string"&&/^test_gck_/.test(clientKey);
  const virtualKeyValid=typeof virtualClientKey==="string"&&/^test_ck_/.test(virtualClientKey);
  const methodReady=method==="bank"?!!bankDetails?.accounts?.length:(method==="virtual"?virtualKeyValid:ready&&keyValid);

  useEffect(()=>{
    if(method!=="bank")return;
    const controller=new AbortController();
    setBankDetails(null);setBankError("");setCopyStatus("");
    (async()=>{
      try{
        const res=await fetch("/api/payments/test/bank-accounts",{cache:"no-store",credentials:"same-origin",signal:controller.signal});
        const data=await res.json();
        if(!res.ok)throw new Error(data.error||"입금 계좌를 확인하지 못했습니다.");
        if(!Array.isArray(data.accounts)||!data.accounts.length||!data.accountHolder)throw new Error("등록된 입금 계좌를 확인하지 못했습니다.");
        if(!controller.signal.aborted)setBankDetails(data);
      }catch(e){
        if(!controller.signal.aborted)setBankError(e?.message||"입금 계좌를 불러오지 못했습니다.");
      }
    })();
    return ()=>controller.abort();
  },[method,bankRetry]);

  useEffect(()=>{
    setReady(false);setSdkError("");
    if(method!=="widget"||!amountValid||!keyValid)return;
    let active=true,methods,agreement;
    (async()=>{
      try{
        const TossPayments=await loadTossSDK();
        if(!active)return;
        const widgets=TossPayments(clientKey).widgets({customerKey:crypto.randomUUID()});
        await widgets.setAmount({currency:"KRW",value:amount});
        if(!active)return;
        methods=await widgets.renderPaymentMethods({selector:"#"+methodsId,variantKey:"DEFAULT"});
        if(!active){try{methods?.destroy?.()}catch{};return;}
        agreement=await widgets.renderAgreement({selector:"#"+agreementId,variantKey:"AGREEMENT"});
        if(!active){try{agreement?.destroy?.()}catch{};return;}
        widgetRef.current=widgets;
        setReady(true);
      }catch(e){
        if(active)setSdkError("결제수단을 불러오지 못했습니다. 테스트 키와 네트워크 상태를 확인하고 다시 시도해 주세요.");
      }
    })();
    return ()=>{active=false;widgetRef.current=null;try{methods?.destroy?.();agreement?.destroy?.()}catch{}};
  },[method,amountValid,keyValid,amount,clientKey,methodsId,agreementId,retry]);

  function updateNote(value){
    setDeliveryRequest(value);
    try{sessionStorage.setItem(noteKey,value);}catch{}
  }

  function chooseMethod(value){
    if(busy||requestRef.current)return;
    setMethod(value);setAgreed(false);setPaymentError("");setBankResult(null);setBankDetails(null);setBankError("");setCopyStatus("");
  }
  async function copyAccount(account){
    try{
      await navigator.clipboard.writeText(account.accountNumber);
      setCopyStatus(account.bank+" 계좌번호가 복사되었습니다. 테스트 기간에는 실제 송금하지 마세요.");
    }catch{
      setCopyStatus("자동 복사에 실패했습니다. 계좌번호를 직접 선택해 복사해 주세요.");
    }
  }
  async function pay(){
    if(!methodReady||!amountValid||!agreed||requestRef.current||bankResult||(method==="widget"&&!widgetRef.current))return;
    requestRef.current=true;setBusy(true);setPaymentError("");
    try{
      const response=await fetch("/api/payments/test/prepare",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:items.map(i=>({product_id:i.id,quantity:i.quantity})),amount,method})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"결제금액을 확인하지 못했습니다.");
      if(data.amount!==amount)throw new Error("상품금액이 변경되었습니다. 장바구니에서 다시 확인해 주세요.");
      if(method==="bank"){
        if(data.state!=="bank_waiting_deposit")throw new Error("테스트 입금 대기 상태를 확인하지 못했습니다.");
        setBankResult({amount:data.amount,orderId:data.orderId});
        return;
      }
      const origin=window.location.origin;
      const options={
        orderId:data.orderId,orderName:"신농허브 약재 주문 "+items.length+"품목 (테스트)",
        successUrl:origin+"/payment/test-result?result=success",
        failUrl:origin+"/payment/test-result?result=fail"
      };
      if(method==="virtual"){
        const TossPayments=await loadTossSDK();
        const payment=TossPayments(virtualClientKey).payment({customerKey:crypto.randomUUID()});
        await payment.requestPayment({...options,method:"VIRTUAL_ACCOUNT",amount:{currency:"KRW",value:data.amount},virtualAccount:{validHours:24}});
      }else await widgetRef.current.requestPayment(options);
    }catch(e){setPaymentError(e?.message||"결제 요청에 실패했습니다. 다시 시도해 주세요.");}
    finally{requestRef.current=false;setBusy(false);}
  }

  if(!loaded)return <main className={styles.shell}><section className={styles.empty} role="status">주문 상품과 금액을 확인하고 있습니다…</section></main>;
  if(!items.length)return <main className={styles.shell}><section className={styles.empty}><h1>담은 약재가 없습니다.</h1><p>{cartNotice||"장바구니에 상품을 담아 결제를 진행해 주세요."}</p><Link href="/cart">장바구니로 돌아가기</Link></section></main>;

  return <main className={styles.shell}>
    <div className={styles.header}><div><h1>주문·결제</h1><p>주문 내용과 결제금액을 확인해 주세요.</p></div><Link className={styles.back} href="/cart">← 장바구니</Link></div>
    <div className={styles.testBanner}><strong>PG 심사용 테스트</strong><span>실제 출금·주문 접수·배송은 진행되지 않습니다.</span></div>
    {cartNotice&&<p className={styles.warning}>{cartNotice}</p>}
    <div className={styles.layout}>
      <div className={styles.mainColumn}>
        <section className={styles.card} aria-labelledby="checkout-items">
          <div className={styles.sectionHead}><h2 id="checkout-items">주문 상품</h2><span>{items.length}품목 · {items.reduce((s,i)=>s+i.quantity,0)}개</span></div>
          <ul className={styles.items}>{items.map(item=><li key={item.id} className={styles.item}>
            <div className={styles.photo}><ProductImage src={item.image_url} name={item.name} origin={item.origin}/></div>
            <div className={styles.itemDetails}><strong>{productDisplayName(item.name,item.origin)}</strong><small>{productSpecs(item)}</small><span>{item.quantity}개{item.price!=null?" · "+won(item.price)+" / 개":""}</span></div>
            <div className={styles.itemPrice}>{item.price!==item.basePrice&&item.price!=null&&<><s>{won(Number(item.basePrice)*item.quantity)}</s><span className={styles.discountTag}>{item.discountLabel}</span></>}<b>{item.price==null?"단가 문의":won(Number(item.price)*item.quantity)}</b></div>
          </li>)}</ul>
        </section>
        <section className={styles.card} aria-labelledby="checkout-delivery">
          <div className={styles.sectionHead}><h2 id="checkout-delivery">거래처 및 배송정보</h2></div>
          <dl className={styles.profile}><div><dt>거래처</dt><dd>{profile.companyName||"—"}</dd></div><div><dt>담당자</dt><dd>{profile.contactName||"—"}</dd></div><div><dt>연락처</dt><dd>{profile.phone||"—"}</dd></div></dl>
          <label className={styles.field}><span>배송지 주소 (테스트용 · 선택)</span><input type="text" value={address} maxLength={250} placeholder="테스트 배송지 주소" disabled={busy} onChange={e=>setAddress(e.target.value)}/></label>
          <label className={styles.field}><span>배송 요청사항 (선택)</span><textarea rows={3} value={deliveryRequest} maxLength={DELIVERY_REQUEST_MAX_LENGTH} disabled={busy} placeholder="예: 도착 전 연락 부탁드립니다." onChange={e=>updateNote(e.target.value)}/></label>
          <div className={styles.noteBox}><strong>배송 안내</strong><p>직접 배송: 오전 10시 30분 마감 · 택배: 오후 3시 30분 마감</p>{gradeInfo.freeShipping?<p>{gradeInfo.label} 거래처 무료배송</p>:shippingNotice&&<p>{shippingNotice}</p>}<p className={styles.warning}>주문 접수 후 재고를 확인하며, 재고 부족 또는 출고 일정 변경 시 연락드립니다.</p></div>
        </section>
        <section className={styles.card} aria-labelledby="checkout-payment">
          <div className={styles.sectionHead}><h2 id="checkout-payment">결제수단 선택</h2></div>
          <fieldset className={styles.paymentOptions} aria-label="결제 방식">
            <label className={styles.paymentOption}><input type="radio" name="checkout-payment-method" value="widget" checked={method==="widget"} disabled={busy} onChange={()=>chooseMethod("widget")}/><span><strong>카드·간편결제</strong><small>토스페이먼츠 · 네이버페이·카카오페이 등</small></span></label>
            <label className={styles.paymentOption}><input type="radio" name="checkout-payment-method" value="virtual" checked={method==="virtual"} disabled={busy} onChange={()=>chooseMethod("virtual")}/><span><strong>무통장입금 (가상계좌)</strong><small>토스페이먼츠 · 주문별 계좌 발급</small></span></label>
            <label className={styles.paymentOption}><input type="radio" name="checkout-payment-method" value="bank" checked={method==="bank"} disabled={busy} onChange={()=>chooseMethod("bank")}/><span><strong>무통장입금 (회사 계좌)</strong><small>신농허브 · 입금 확인 후 배송</small></span></label>
          </fieldset>
          {!amountValid&&<p role="alert" className={styles.warning}>결제할 수 없는 상품 또는 금액이 포함되어 있습니다. 장바구니에서 상품을 확인해 주세요.</p>}
          {method==="widget"&&<>
            {showKeyStatus&&!approvalConfigured&&<p className={styles.warning}>가맹점 테스트 승인 키가 아직 설정되지 않았습니다. 결제창 인증까지만 확인할 수 있습니다.</p>}
            {!keyValid&&<p role="alert" className={styles.warning}>테스트용 클라이언트 키 설정을 확인해 주세요.</p>}
            {!ready&&amountValid&&keyValid&&!sdkError&&<div className={styles.loading} role="status">결제수단을 불러오고 있습니다…</div>}
            <div id={methodsId} className={styles.widget}/>
            <div id={agreementId} className={styles.widget}/>
            {sdkError&&<p className={styles.warning} role="alert">{sdkError} <button className={styles.retry} type="button" onClick={()=>setRetry(n=>n+1)}>다시 시도</button></p>}
          </>}
          {method==="virtual"&&<div className={styles.noteBox}>
            <strong>토스페이먼츠 가상계좌</strong>
            <p>주문 내용 확인에 동의한 뒤 ‘은행 선택하기 (테스트)’를 누르면 토스페이먼츠 은행 선택창이 열립니다. 은행을 선택하면 주문 전용 가상계좌 발급 절차가 진행되며, 입금 확인 전에는 결제완료로 처리되지 않습니다.</p>
            <p>테스트 계좌에는 실제 송금하지 마세요.</p>
            {!virtualKeyValid?<p className={styles.warning}>가상계좌 테스트용 API 연동 키가 아직 연결되지 않았습니다. 연결 후 발급을 테스트할 수 있습니다.</p>:!virtualApprovalConfigured&&<p className={styles.warning}>테스트 승인 키를 설정하면 계좌 발급까지 확인할 수 있습니다.</p>}
          </div>}
          {method==="bank"&&<div className={styles.noteBox}>
            <strong>신농허브 회사 계좌 직접 입금</strong>
            <p>관리자가 입금을 확인한 뒤 배송하는 방식입니다.</p>
            <p className={styles.bankWarning} role="note"><strong>실제 입금 금지</strong> — 현재 PG 심사용 테스트 단계입니다. 아래 계좌로 실제 송금하지 마세요.</p>
            {!bankDetails&&!bankError&&<p className={styles.loading} role="status">입금 계좌를 확인하고 있습니다…</p>}
            {bankError&&<p className={styles.warning} role="alert">{bankError} <button className={styles.retry} type="button" onClick={()=>setBankRetry(n=>n+1)}>다시 시도</button></p>}
            {bankDetails&&<div className={styles.bankAccounts}>
              <div className={styles.accountHolder}><span>예금주</span><strong>{bankDetails.accountHolder}</strong></div>
              <ul className={styles.accountList}>{bankDetails.accounts.map(account=><li key={account.bank}>
                <span className={styles.accountBank}>{account.bank}</span><span className={styles.accountNumber}>{account.accountNumber}</span>
                <button className={styles.accountCopy} type="button" onClick={()=>copyAccount(account)} aria-label={account.bank+" 계좌번호 복사"}>복사</button>
              </li>)}</ul>
              {copyStatus&&<p className={styles.copyStatus} role="status">{copyStatus}</p>}
            </div>}
            {bankResult&&<div className={styles.bankResult} role="status"><strong>테스트 입금 대기</strong><dl><div><dt>확인된 입금 예정금액</dt><dd>{won(bankResult.amount)}</dd></div><div><dt>테스트 번호</dt><dd>{bankResult.orderId}</dd></div></dl><p>입금완료·주문접수·배송으로 처리되지 않았습니다.</p><button className={styles.retry} type="button" onClick={()=>{setBankResult(null);setAgreed(false);}}>다시 테스트</button></div>}
          </div>}
          {paymentError&&<p className={styles.warning} role="alert">{paymentError}</p>}
        </section>
      </div>
      <PaymentSummary base={base} bulkDiscount={bulkDiscount} gradeDiscount={gradeDiscount} gradeInfo={gradeInfo} shipping={shipping} amount={amount} agreed={agreed} onAgree={setAgreed} busy={busy} ready={methodReady} valid={amountValid} onPay={pay} refundPolicy={refundPolicy} method={method} bankResult={bankResult}/>
    </div>
  </main>;
}
