import { BULK_MINIMUM, BULK_DISCOUNT_PERCENT } from "./bulk-order.js";
export const PARTNER_GRADES = [
  { id: "clinic", label: "일반", discount: 0, freeShipping: false },
  { id: "gwanak", label: "관악", discount: 4, freeShipping: true },
  { id: "guro", label: "구로", discount: 3, freeShipping: true },
];
export function normalizePartnerGrade(grade) {
  return PARTNER_GRADES.some(g => g.id === grade) ? grade : "clinic";
}
export function partnerGradeInfo(grade) {
  return PARTNER_GRADES.find(g => g.id === normalizePartnerGrade(grade));
}
export function partnerDiscountPercent(grade, quantity = 1) {
  return Math.max(partnerGradeInfo(grade).discount, quantity >= BULK_MINIMUM ? BULK_DISCOUNT_PERCENT : 0);
}
export function partnerUnitPrice(price, grade, quantity = 1) {
  if (price == null || price === "") return price;
  return Math.round(Number(price) * (100 - partnerDiscountPercent(grade, quantity)) / 100);
}
export function partnerShippingFee(subtotal, itemCount, grade) {
  return itemCount > 0 && !partnerGradeInfo(grade).freeShipping && subtotal <= 100000 ? 5000 : 0;
}
export function partnerDiscountLabel(grade, quantity = 1) {
  const discount = partnerDiscountPercent(grade, quantity);
  return discount ? (quantity >= BULK_MINIMUM ? "대량 " : partnerGradeInfo(grade).label + " ") + discount + "% 할인" : "";
}
