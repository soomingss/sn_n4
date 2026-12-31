import test from "node:test";
import assert from "node:assert/strict";
import { normalizePartnerGrade, partnerDiscountPercent, partnerUnitPrice, partnerShippingFee } from "../app/lib/partner-pricing.js";
test("partner prices and quantity discounts never stack", () => {
  for(const [grade, price] of [["clinic",10000],["gwanak",9600],["guro",9700],[null,10000],["oem",10000]]) {
    assert.equal(partnerUnitPrice(10000, grade, 1),price);
    assert.equal(partnerUnitPrice(10000, grade, 19),price);
    assert.equal(partnerUnitPrice(10000, grade, 20),9500);
    assert.equal(partnerDiscountPercent(grade, 21),5);
  }
  assert.equal(partnerUnitPrice(3333,"gwanak"),3200);
  assert.equal(partnerUnitPrice(3333,"guro",20),3166);
  assert.equal(partnerUnitPrice(null,"gwanak"),null);
  assert.equal(normalizePartnerGrade("special"),"clinic");
});
test("free delivery applies only to partner groups or normal threshold", () => {
  assert.equal(partnerShippingFee(50000,1,"clinic"),5000);
  assert.equal(partnerShippingFee(100000,1,"clinic"),5000);
  assert.equal(partnerShippingFee(100001,1,"clinic"),0);
  assert.equal(partnerShippingFee(1,1,"gwanak"),0);
  assert.equal(partnerShippingFee(1,1,"guro"),0);
  assert.equal(partnerShippingFee(0,0,"clinic"),0);
});
