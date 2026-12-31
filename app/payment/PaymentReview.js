"use client";
import Link from "next/link";
import styles from "./payment-review.module.css";

const methods=["신용·체크·법인카드","실시간 계좌이체","가상계좌","간편결제"];

export default function PaymentReview({amount,items,disabled=false}){
  const valid=Number.isSafeInteger(amount)&&amount>0&&items.length>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.quantity))&&item.quantity>0);
  return <section className={styles.panel} aria-labelledby="payment-review-title">
    <div className={styles.heading}><h3 id="payment-review-title">결제수단</h3><span className={styles.tag}>PG 심사용 테스트</span></div>
    <div className={styles.methods} aria-label="결제 페이지에서 선택할 수 있는 결제수단">{methods.map(method=><span key={method}>{method}</span>)}</div>
    <p className={styles.note}>다음 화면에서 주문 정보와 결제금액을 확인하고 결제수단을 선택해 주세요.</p>
    <p className={styles.notice}>PG 심사용 테스트 단계이며 실제 결제 및 주문 접수는 발생하지 않습니다.</p>
    {disabled||!valid?<button className={styles.payButton} type="button" disabled>결제하기</button>:<Link className={styles.payButton+" "+styles.payLink} href="/checkout">결제하기</Link>}
  </section>;
}
