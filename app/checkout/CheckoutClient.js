"use client";

import {useEffect,useId,useRef,useState} from "react";
import Link from "next/link";
import {restoreCart} from "../lib/cart";
import {bulkUnitPrice,BULK_MINIMUM,BULK_DISCOUNT_PERCENT} from "../lib/bulk-order";
import {DELIVERY_REQUEST_MAX_LENGTH} from "../lib/delivery-request";
import {productDisplayName,productSpecs} from "../lib/product-display";
import ProductImage from "../ProductImage";
import RefundPolicyDialog from "../products/RefundPolicyDialog";
import {loadTossSDK} from "../lib/toss-sdk";
import styles from "./checkout.module.css";

const won=value=>Number(value).toLocaleString("ko-KR")+"원";

function PaymentSummary({base,discount,shipping,amount,agreed,onAgree,busy,ready,valid,onPay,refundPolicy}){
  return <aside className={styles.summary} aria-label="최종 결제금액">
    <h2>결제금액</h2>
    <dl className={styles.amounts}>
      <div><dt>총 상품금액</dt><dd>{won(base)}</dd></div>
      <div><dt>동일 품목 대량구매 할인</dt><dd className={styles.discount}>−{won(discount)}</dd></div>
      <div><dt>배송비</dt><dd>{won(shipping)}</dd></div>
    </dl>
    <div className={styles.finalAmount}><span>총 결제금액</span><strong>{won(amount)}</strong></div>
    <label className={styles.check}><input type="checkbox" checked={agreed} disabled={busy} onChange={e=>onAgree(e.target.checked)}/><span>주문 내용 및 배송·교환·반품 안내를 확인하고 테스트 결제에 동의합니다.</span></label>
    <div className={styles.policyLinks}><Link href="/order-delivery" target="_blank" rel="noopener noreferrer">주문·배송 안내 ↗</Link><RefundPolicyDialog shortLabel>{refundPolicy}</RefundPolicyDialog></div>
    <button className={styles.payButton} type="button" onClick={onPay} disabled={!ready||!valid||!agreed||busy}>{busy?"결제 진행 중…":won(amount)+" 결제하기"}</button>
    <p className={styles.summaryNote}>실제 출금 없이 진행되는 테스트 결제입니다.</p>
  </aside>;
}

export default function CheckoutClient({products,profile,owner,clientKey,approvalConfigured,showKeyStatus,refundPolicy,shippingNotice}){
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
  const widgetRef=useRef(null);
  const requestRef=useRef(false);
  const unique=useId().replace(/[^a-zA-Z0-9_-]/g,"");
  const methodsId="checkout-methods-"+unique;
  const agreementId="checkout-agreement-"+unique;
  const noteKey="shinnong-delivery-note:"+owner;
  useEffect(()=>{
    try{
      const stored=JSON.parse(localStorage.getItem("shinnong-cart")||"{}")||{};
      const cart=restoreCart(stored,products);
      const rows=Object.values(cart).map(item=>({...item,basePrice:item.price,price:bulkUnitPrice(item.price,item.quantity>=BULK_MINIMUM)}));
      if(Object.keys(stored).length>rows.length)setCartNotice("현재 주문할 수 없는 상품이 제외되었습니다. 장바구니에서 주문목록을 확인해 주세요.");
      setItems(rows);
      const note=sessionStorage.getItem(noteKey);
      if(note)setDeliveryRequest(note.slice(0,DELIVERY_REQUEST_MAX_LENGTH));
    }catch{setCartNotice("장바구니 정보를 불러오지 못했습니다.");}
    finally{setLoaded(true);}
  },[products,noteKey]);
  const valid=loaded&&items.length>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.price))&&Number(item.price)>=0&&Number.isSafeInteger(item.quantity)&&item.quantity>0);
  const base=items.reduce((s,i)=>s+Number(i.basePrice||0)*i.quantity,0);
  const subtotal=items.reduce((s,i)=>s+Number(i.price||0)*i.quantity,0);
  const discount=base-subtotal;
  const shipping=items.length&&subtotal<=100000?5000:0;
  const amount=subtotal+shipping;
  const amountValid=valid&&Number.isSafeInteger(amount)&&amount>0;
  const keyValid=typeof clientKey==="string"&&/^test_gck_/.test(clientKey);

  useEffect(()=>{
    if(!amountValid||!keyValid)return;
    let active=true,methods,agreement;
    setReady(false);setSdkError("");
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
  },[amountValid,keyValid,amount,clientKey,methodsId,agreementId,retry]);

  function updateNote(value){
    setDeliveryRequest(value);
    try{sessionStorage.setItem(noteKey,value);}catch{}
  }

  async function pay(){
    if(!ready||!amountValid||!agreed||!widgetRef.current||requestRef.current)return;
    requestRef.current=true;setBusy(true);setPaymentError("");
    try{
      const response=await fetch("/api/payments/test/prepare",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({items:items.map(i=>({product_id:i.id,quantity:i.quantity})),amount})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"결제금액을 확인하지 못했습니다.");
      if(data.amount!==amount)throw new Error("상품금액이 변경되었습니다. 장바구니에서 다시 확인해 주세요.");
      const origin=window.location.origin;
      await widgetRef.current.requestPayment({
        orderId:data.orderId,orderName:"신농허브 약재 주문 "+items.length+"품목 (테스트)",
        successUrl:origin+"/payment/test-result?result=success",
        failUrl:origin+"/payment/test-result?result=fail"
      });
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
            <div className={styles.itemPrice}>{item.price!==item.basePrice&&item.price!=null&&<><s>{won(Number(item.basePrice)*item.quantity)}</s><span className={styles.discountTag}>{BULK_DISCOUNT_PERCENT}% 할인</span></>}<b>{item.price==null?"단가 문의":won(Number(item.price)*item.quantity)}</b></div>
          </li>)}</ul>
        </section>
        <section className={styles.card} aria-labelledby="checkout-delivery">
          <div className={styles.sectionHead}><h2 id="checkout-delivery">거래처 및 배송정보</h2></div>
          <dl className={styles.profile}><div><dt>거래처</dt><dd>{profile.companyName||"—"}</dd></div><div><dt>담당자</dt><dd>{profile.contactName||"—"}</dd></div><div><dt>연락처</dt><dd>{profile.phone||"—"}</dd></div></dl>
          <label className={styles.field}><span>배송지 주소 (테스트용 · 선택)</span><input type="text" value={address} maxLength={250} placeholder="테스트 배송지 주소" disabled={busy} onChange={e=>setAddress(e.target.value)}/></label>
          <label className={styles.field}><span>배송 요청사항 (선택)</span><textarea rows={3} value={deliveryRequest} maxLength={DELIVERY_REQUEST_MAX_LENGTH} disabled={busy} placeholder="예: 도착 전 연락 부탁드립니다." onChange={e=>updateNote(e.target.value)}/></label>
          <div className={styles.noteBox}><strong>배송 안내</strong><p>직접 배송: 오전 10시 30분 마감 · 택배: 오후 3시 30분 마감</p>{shippingNotice&&<p>{shippingNotice}</p>}<p className={styles.warning}>주문 접수 후 재고를 확인하며, 재고 부족 또는 출고 일정 변경 시 연락드립니다.</p></div>
        </section>
        <section className={styles.card} aria-labelledby="checkout-payment">
          <div className={styles.sectionHead}><h2 id="checkout-payment">결제수단 선택</h2><span>토스페이먼츠</span></div>
          {showKeyStatus&&!approvalConfigured&&<p className={styles.warning}>가맹점 테스트 승인 키가 아직 설정되지 않았습니다. 결제창 인증까지만 확인할 수 있습니다.</p>}
          {!keyValid&&<p role="alert" className={styles.warning}>테스트용 클라이언트 키 설정을 확인해 주세요.</p>}
          {!amountValid&&<p role="alert" className={styles.warning}>결제할 수 없는 상품 또는 금액이 포함되어 있습니다. 장바구니에서 상품을 확인해 주세요.</p>}
          {!ready&&amountValid&&keyValid&&!sdkError&&<div className={styles.loading} role="status">결제수단을 불러오고 있습니다…</div>}
          <div id={methodsId} className={styles.widget}/>
          <div id={agreementId} className={styles.widget}/>
          {sdkError&&<p className={styles.warning} role="alert">{sdkError} <button className={styles.retry} type="button" onClick={()=>setRetry(n=>n+1)}>다시 시도</button></p>}
          {paymentError&&<p className={styles.warning} role="alert">{paymentError}</p>}
        </section>
      </div>
      <PaymentSummary base={base} discount={discount} shipping={shipping} amount={amount} agreed={agreed} onAgree={setAgreed} busy={busy} ready={ready} valid={amountValid&&keyValid} onPay={pay} refundPolicy={refundPolicy}/>
    </div>
  </main>;
}
