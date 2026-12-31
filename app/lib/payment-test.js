import "server-only";
import crypto from "node:crypto";

export const TEST_QUOTE_COOKIE="shinnong_pg_test_quote";
export const TEST_QUOTE_TTL=15*60;
function sign(value) {
  const secret=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!secret)throw new Error("Payment test configuration missing");
  return crypto.createHmac("sha256",secret).update("shinnong-payment-test:"+value).digest("base64url");
}
export function issueQuote({uid,amount,method="widget"}) {
  const quote={uid,amount,method,orderId:"sh-test-"+crypto.randomUUID(),expires:Date.now()+TEST_QUOTE_TTL*1000};
  const value=Buffer.from(JSON.stringify(quote)).toString("base64url");
  return {quote,token:value+"."+sign(value)};
}
export function readQuote(token) {
  try{
    const [value,sig,extra]=String(token||"").split(".");
    if(!value||!sig||extra)return null;
    const expected=Buffer.from(sign(value)), actual=Buffer.from(sig);
    if(expected.length!==actual.length||!crypto.timingSafeEqual(expected,actual))return null;
    const quote=JSON.parse(Buffer.from(value,"base64url").toString("utf8"));
    return quote.expires>Date.now()?quote:null;
  }catch{return null;}
}
export function canTest(session) {
  return !!session&&(session.profile?.status==="approved"||session.profile?.role==="admin");
}
