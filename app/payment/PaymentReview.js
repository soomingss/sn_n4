"use client";
import Link from "next/link";
import styles from "./payment-review.module.css";

export default function PaymentReview({amount,items,disabled=false}){
  const valid=Number.isSafeInteger(amount)&&amount>0&&items.length>0&&items.every(item=>item.price!=null&&Number.isSafeInteger(Number(item.quantity))&&item.quantity>0);
  return <div className="orderCartActions">
    {disabled||!valid?<button className={styles.payButton} type="button" disabled>결제하기</button>:<Link className={styles.payButton+" "+styles.payLink} href="/checkout">결제하기</Link>}
  </div>;
}
