import { NextResponse } from "next/server";
import { getCurrentSession, supabaseAdminFetch } from "../../../../lib/auth";
import { loadPricesForGrade } from "../../../../lib/products";
import { partnerUnitPrice, partnerShippingFee } from "../../../../lib/partner-pricing";
import { canTest, issueQuote, TEST_QUOTE_COOKIE, TEST_QUOTE_TTL } from "../../../../lib/payment-test";

function failure(error,status=400){return NextResponse.json({error},{status});}

export async function POST(request){
  try{
    const s=await getCurrentSession();
    if(!canTest(s))return failure("승인된 거래처만 테스트 결제를 이용할 수 있습니다.",403);
    const body=await request.json().catch(()=>({}));
    const method=body.method??"widget";
    if(!["widget","virtual","bank"].includes(method))return failure("지원하지 않는 결제수단입니다.");
    if(method==="virtual"&&!/^test_ck_/.test(process.env.TOSS_TEST_VIRTUAL_CLIENT_KEY||""))return failure("가상계좌 테스트 연동 키가 설정되지 않았습니다.",503);
    const items=Array.isArray(body.items)?body.items.map(i=>({id:Number(i?.product_id),quantity:Number(i?.quantity)})):[];
    if(!items.length||items.length>500||items.some(i=>!Number.isSafeInteger(i.id)||i.id<1||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>2147483647)||new Set(items.map(i=>i.id)).size!==items.length)return failure("상품 또는 수량을 확인해 주세요.");
    // This is a read-only quote. Never call save_web_order or write to the ledger.
    const [productRes,prices]=await Promise.all([
      supabaseAdminFetch("/rest/v1/products?select=id,is_active,stock_status&id=in.("+items.map(i=>i.id).join(",")+")"),
      loadPricesForGrade(s.profile?.price_grade)
    ]);
    if(!productRes.ok)return failure("상품 정보를 확인하지 못했습니다.",503);
    const products=new Map((await productRes.json()).map(p=>[Number(p.id),p]));
    const priceMap=new Map(prices.map(row=>[Number(row.product_id),row.price]));
    let subtotal=0;
    for(const item of items){
      const p=products.get(item.id), price=priceMap.get(item.id);
      if(!p?.is_active||p.stock_status==="low"||price==null||!Number.isSafeInteger(Number(price))||Number(price)<0)return failure("주문 불가 또는 가격 미등록 상품이 포함되어 있습니다.");
      subtotal+=Number(partnerUnitPrice(price,s.profile?.price_grade,item.quantity))*item.quantity;
    }
    const amount=subtotal+partnerShippingFee(subtotal,items.length,s.profile?.price_grade);
    if(!Number.isSafeInteger(amount)||amount<=0||body.amount!==amount)return failure("주문금액이 변경되었습니다. 장바구니 화면을 새로고침해 주세요.",409);
    const {quote,token}=issueQuote({uid:s.user.id,amount,method});
    if(method==="bank")return NextResponse.json({state:"bank_waiting_deposit",amount,orderId:quote.orderId});
    const res=NextResponse.json({amount,orderId:quote.orderId});
    res.cookies.set(TEST_QUOTE_COOKIE,token,{httpOnly:true,secure:process.env.NODE_ENV==="production",sameSite:"lax",path:"/api/payments/test",maxAge:TEST_QUOTE_TTL});
    return res;
  }catch(e){console.error("[PG test] quote failed",e?.name);return failure("테스트 결제 준비 중 오류가 발생했습니다.",500);}
}
