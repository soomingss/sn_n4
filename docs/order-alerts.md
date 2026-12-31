# 신농허브 운영자 주문 알림톡 (SOLAPI)

## 설정 상태
실주문 생성은 PG 심사 중 차단되어 있다. 결제 테스트 API와 관리자 수기 주문은 변경하지 않았다.
관리자 전용 /admin/order-alerts 에서 서버 설정 상태와 발송 예시를 확인할 수 있다.
자동 발송은 아직 활성화하지 않았다. PG 실주문 저장 및 결제 상태 처리가 완성될 때 연결한다.

## SOLAPI 설정/템플릿 심사
1. SOLAPI 가입, 신농허브 카카오 비즈니스 채널 연결.
2. 업무알림 용도(쇼핑몰 운영자에게 주문·결제 상태 전달), 템플릿 심사 요청.
3. 발송 전 승인본의 변수명/버튼과 구현이 정확히 일치하는지 확인한다.

제안 템플릿 이름: 신농허브 운영자 주문 안내

```
신농허브 주문 안내

주문번호: #{주문번호}
거래처: #{거래처}
결제금액: #{결제금액}원
결제수단: #{결제수단}
처리상태: #{처리상태}

신농허브 관리자에서 주문을 확인해 주세요.
```

버튼(웹링크): 주문관리 바로가기
PC/모바일 URL: https://shinnongherb.com/admin/orders
반드시 관리자 로그인으로 보호된다. 템플릿 심사 과정에서 변경될 경우 코드와 일치시킨다.

## Vercel Production 서버 변수
- SOLAPI_API_KEY
- SOLAPI_API_SECRET
- SOLAPI_PF_ID
- SOLAPI_ORDER_TEMPLATE_ID
- ORDER_ALERT_PHONE (관리자 휴대전화, 국내 010 번호)
- ORDER_ALERTS_TEST_ENABLED (기본 false; 수신자 확인 및 테스트 승인 후 true)
- ORDER_ALERTS_ENABLED (기본 false; 실제 주문 및 결제 검증 구현 완료 전 반드시 false)

API 키, 시크릿 및 관리자 전화번호는 서버 환경변수로만 저장하고 고객 브라우저나 Git에 공개하지 않는다.
템플릿 ID와 채널 ID 입력은 승인 또는 인증 성공을 보장하지 않는다. 문자 자동 대체 발송은 비활성화.
관리자 페이지에서 명시적 동의 후 테스트 알림톡을 발송하고, 솔라피 내역 및 실제 수신을 확인한다.

## 실주문 오픈 전 반드시 완료할 연동
기존 orders 테이블에는 결제 상태/PG 결제 정보 컬럼이 없고, 신규 웹 주문 API도 402로 차단되어 있다.
기존 orders INSERT에 무조건 연결하지 않는다. PG 테스트, 이전 주문, 수기 주문에는 발송하지 않는다.
신규 실주문의 검증된 결제 상태와 주문 저장을 연결할 때 다음과 같이 통합한다.

- 결제 승인 후 DB 저장, 또는 무통장/가상계좌 발급 및 실제 입금 대기 상태 저장 후 이벤트 기록.
- 입금 완료(직접 이체는 관리자 확인, 가상계좌는 PG 서버 검증), 취소/환불 요청은 신뢰 가능한 서버 이벤트로 기록.
- 이벤트와 주문을 가능한 한 같은 트랜잭션에 기록. 유일한 이벤트 키를 가진 내구성 있는 outbox 및 워커를 추가해 재처리/동시성 제어, 실패/불확실 상태 및 운영자 확인을 지원한다.
- 해당 워커에서만 sendVerifiedOrderAlert({mode:"live",source:"web",kind,orderNumber,company,amount,paymentMethod}) 호출.
- kind: paid_order, deposit_pending, deposit_confirmed, cancellation_requested, refund_requested.
- 단순 클라이언트 요청이나 테스트 키로 확인한 결과를 신뢰하지 않는다. 카드 주문은 결제확정 뒤 배송 가능, 입금대기는 배송 보류.
- SOLAPI 응답 accepted는 발송 접수이며 카카오톡 도달까지 보장하지 않는다. 결과가 불명확한 경우 맹목적 재발송 금지. 발송 결과 추적을 구현한다.
- 라이브 PG·알림톡 검증 후 운영자 요청으로 ORDER_ALERTS_ENABLED 변경.

참고 공식 문서:
https://solapi.com/developers/api/messages-ata
https://solapi.com/developers/api/messages
https://solapi.com/developers/api/authentication-api-key
