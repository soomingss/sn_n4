import { redirect } from "next/navigation";
import { getCurrentSession } from "../../lib/auth";
import { canTest } from "../../lib/payment-test";
import TestResult from "./TestResult";

export default async function Page({searchParams}){
  const session=await getCurrentSession();
  if(!canTest(session))redirect("/login?next=%2Fcart%3FpgReview%3D1");
  const p=await searchParams;
  return <main className="contentWidth"><TestResult result={p.result} orderId={typeof p.orderId==="string"?p.orderId:""} paymentKey={typeof p.paymentKey==="string"?p.paymentKey:""} amount={typeof p.amount==="string"?p.amount:""}/></main>;
}
