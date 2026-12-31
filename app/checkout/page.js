import Link from "next/link";
import {redirect} from "next/navigation";
import {getCurrentSession} from "../lib/auth";
import {canTest} from "../lib/payment-test";
import {loadActiveProducts,loadPricesForGrade,attachGradePrices} from "../lib/products";
import {visibleProductSupplier} from "../lib/product-supplier";
import {getSiteSettings} from "../lib/site-settings";
import {getSiteContent} from "../lib/site-content";
import RefundPolicy from "../order-delivery/returns/RefundPolicy";
import CheckoutClient from "./CheckoutClient";
import styles from "./checkout.module.css";

export default async function CheckoutPage(){
  const session=await getCurrentSession();
  if(!session)redirect("/login?next=%2Fcheckout");
  if(!canTest(session))return <main className={styles.shell}><section className={styles.empty}><h1>거래처 승인 후 이용 가능합니다.</h1><p>승인된 회원만 주문 및 결제 테스트를 진행할 수 있습니다.</p><Link href="/products">약재 목록으로 돌아가기</Link></section></main>;
  const grade=session.profile?.price_grade||"clinic";
  try{
    const [raw,prices,settings]=await Promise.all([loadActiveProducts(),loadPricesForGrade(grade),getSiteSettings()]);
    const delivery=await getSiteContent("order_delivery",settings);
    const products=attachGradePrices(raw,prices).map(({supplier,...product})=>({...product,supplier:visibleProductSupplier(supplier)}));
    const clientKey=process.env.TOSS_TEST_WIDGET_CLIENT_KEY||"test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm";
    const approvalConfigured=/^test_gck_/.test(process.env.TOSS_TEST_WIDGET_CLIENT_KEY||"")&&/^test_gsk_/.test(process.env.TOSS_TEST_WIDGET_SECRET_KEY||"");
    const virtualClientKey=/^test_ck_/.test(process.env.TOSS_TEST_VIRTUAL_CLIENT_KEY||"")?process.env.TOSS_TEST_VIRTUAL_CLIENT_KEY:"";
    const virtualApprovalConfigured=!!virtualClientKey&&/^test_sk_/.test(process.env.TOSS_TEST_VIRTUAL_SECRET_KEY||"");
    const profile={priceGrade:session.profile?.price_grade,companyName:session.profile.company_name||"",contactName:session.profile.contact_name||"",phone:session.profile.phone||""};
    return <CheckoutClient products={products} profile={profile} owner={session.user.id} clientKey={clientKey} approvalConfigured={approvalConfigured} virtualClientKey={virtualClientKey} virtualApprovalConfigured={virtualApprovalConfigured}
      showKeyStatus={session.profile.role==="admin"} refundPolicy={<RefundPolicy content={delivery} settings={settings}/>} shippingNotice={delivery.parcel_shipping_notice||""}/>;
  }catch(error){
    console.error("[checkout] product or setting lookup failed",error?.name);
    return <main className={styles.shell}><section className={styles.empty}><h1>주문 정보를 불러오지 못했습니다.</h1><p>잠시 후 다시 시도해 주세요.</p><Link href="/cart">장바구니로 돌아가기</Link></section></main>;
  }
}
