import {NextResponse} from "next/server";
import {getCurrentSession,supabaseAdminFetch} from "../../../../lib/auth";

export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","Vary":"Cookie"};

function answer(data,status=200){
  return NextResponse.json(data,{status,headers});
}

export async function GET(){
  try{
    const session=await getCurrentSession();
    if(!session)return answer({error:"로그인 후 이용해 주세요."},401);
    if(session.profile?.status!=="approved"&&session.profile?.role!=="admin")return answer({error:"승인된 거래처만 입금 계좌를 확인할 수 있습니다."},403);
    // Verify the current user's active status at the server rather than trusting the UI.
    const profileResponse=await supabaseAdminFetch("/rest/v1/profiles?id=eq."+encodeURIComponent(session.user.id)+"&select=is_active,status,role&limit=1");
    if(!profileResponse.ok)return answer({error:"거래처 승인 상태를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요."},503);
    const profile=(await profileResponse.json())?.[0];
    if(profile?.is_active!==true||(profile.status!=="approved"&&profile.role!=="admin"))return answer({error:"승인된 활성 거래처만 입금 계좌를 확인할 수 있습니다."},403);
    // Bank details are never present in the Git repository or public JavaScript bundle.
    const config=JSON.parse(process.env.SHINNONG_BANK_ACCOUNTS||"null");
    if(!config||typeof config.accountHolder!=="string"||!config.accountHolder.trim()||!Array.isArray(config.accounts)||!config.accounts.length||config.accounts.some(account=>!account||typeof account.bank!=="string"||!account.bank.trim()||typeof account.accountNumber!=="string"||!/^[0-9-]{5,40}$/.test(account.accountNumber)))return answer({error:"입금 계좌 등록 정보를 확인하지 못했습니다."},503);
    return answer({accountHolder:config.accountHolder,accounts:config.accounts.map(({bank,accountNumber})=>({bank,accountNumber}))});
  }catch{
    return answer({error:"입금 계좌를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."},503);
  }
}
