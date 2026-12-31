"use client";
let sdkPromise;
export function loadTossSDK(){
  if(window.TossPayments)return Promise.resolve(window.TossPayments);
  if(!sdkPromise){
    sdkPromise=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src="https://js.tosspayments.com/v2/standard";
      script.async=true;
      const fail=()=>{
        clearTimeout(timer);
        script.remove();
        reject(new Error("토스페이먼츠 결제 모듈을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요."));
      };
      const timer=setTimeout(fail,20000);
      script.onload=()=>{clearTimeout(timer);if(window.TossPayments)resolve(window.TossPayments);else fail();};
      script.onerror=fail;
      document.head.appendChild(script);
    }).catch(error=>{sdkPromise=null;throw error;});
  }
  return sdkPromise;
}
