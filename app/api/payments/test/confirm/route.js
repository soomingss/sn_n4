import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentSession } from "../../../../lib/auth";
import { canTest, readQuote, TEST_QUOTE_COOKIE } from "../../../../lib/payment-test";

function failure(error,status=400){return NextResponse.json({error},{status});}
export async function POST(request){
  try{
    const s=await getCurrentSession();
    if(!canTest(s))return failure("승인된 거래처만 테스트 결제를 이용할 수 있습니다.",403);
    const body=await request.json().catch(()=>({}));
    const quote=readQuote((await cookies()).get(TEST_QUOTE_COOKIE)?.value);
    const {orderId,paymentKey,amount}=body;
    if(!quote||quote.uid!==s.user.id||orderId!==quote.orderId||Number(amount)!==quote.amount||typeof paymentKey!=="string"||!paymentKey.trim()||paymentKey.length>200)return failure("테스트 결제 내역 또는 금액을 확인할 수 없습니다. 장바구니에서 다시 시작해 주세요.");
    const method=quote.method??"widget";
    if(!["widget","virtual"].includes(method))return failure("토스 결제 인증 내역을 확인할 수 없습니다.");
    const key=method==="virtual"?process.env.TOSS_TEST_VIRTUAL_SECRET_KEY:process.env.TOSS_TEST_WIDGET_SECRET_KEY;
    // No provider approval is attempted unless a test-only merchant key is configured.
    if(!key)return NextResponse.json({state:"awaiting_test_key",amount:quote.amount});
    if(!(method==="virtual"?/^test_sk_/:/^test_gsk_/).test(key))return failure("테스트용 승인 키 설정을 확인해 주세요.",503);
    const result=await fetch("https://api.tosspayments.com/v1/payments/confirm",{
      method:"POST",headers:{"Authorization":"Basic "+Buffer.from(key+":").toString("base64"),"Content-Type":"application/json","Idempotency-Key":quote.orderId},
      body:JSON.stringify({paymentKey,orderId,amount:quote.amount}),cache:"no-store",signal:AbortSignal.timeout(15000)
    });
    const data=await result.json().catch(()=>({}));
    if(!result.ok||data.orderId!==quote.orderId||data.totalAmount!==quote.amount)return failure("토스페이먼츠 테스트 승인이 완료되지 않았습니다. 테스트 키 및 결제 정보를 확인해 주세요.",502);
    if(!["DONE","WAITING_FOR_DEPOSIT"].includes(data.status))return failure("테스트 결제 상태를 확인할 수 없습니다.",502);
    if(method==="virtual"&&(data.method!=="가상계좌"||data.status!=="WAITING_FOR_DEPOSIT"))return failure("가상계좌 발급 상태를 확인할 수 없습니다.",502);
    // Only return displayable test account fields, never a payment secret or live order.
    const account=data.status==="WAITING_FOR_DEPOSIT"?data.virtualAccount:null;
    const virtualAccount=account?{bankCode:String(account.bankCode||"").slice(0,10),accountNumber:String(account.accountNumber||"").slice(0,40),dueDate:String(account.dueDate||"").slice(0,40)}:null;
    return NextResponse.json({state:data.status==="DONE"?"approved":"waiting_deposit",amount:quote.amount,virtualAccount});
  }catch(e){console.error("[PG test] confirm failed",e?.name);return failure("테스트 결제 결과 확인 중 오류가 발생했습니다.",500);}
}
