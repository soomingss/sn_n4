import { supabaseAdminFetch } from "./auth";
import { withProductImage } from "./product-images";

async function readJsonOrThrow(response, label) {
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`${label} (${response.status}): ${detail}`);
  }
  return response.json();
}

// Single source of truth for every product-ordering screen.
// Product images are shared by customer ordering and administrator screens.
export async function loadActiveProducts() {
  const response = await supabaseAdminFetch(
    "/rest/v1/products?select=id,name,weight,origin,supplier,image_url,is_active,stock_status&is_active=eq.true&order=name.asc"
  );
  return (await readJsonOrThrow(response, "상품 조회 실패")).map(withProductImage);
}

export async function loadAllProductsForAdmin() {
  const response = await supabaseAdminFetch(
    "/rest/v1/products?select=id,name,weight,origin,supplier,image_url,is_active,stock_status&order=name.asc"
  );
  return (await readJsonOrThrow(response, "관리자 상품 조회 실패")).map(withProductImage);
}

// All customer grades are calculated from the same general base price.
export async function loadPricesForGrade() {
  const response = await supabaseAdminFetch(
    "/rest/v1/product_prices?select=product_id,price_grade,price&price_grade=eq.clinic"
  );
  return readJsonOrThrow(response, "일반 기준가격 조회 실패");
}

export async function loadAllPrices() {
  const all = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const response = await supabaseAdminFetch(
      `/rest/v1/product_prices?select=product_id,price_grade,price&order=product_id.asc,price_grade.asc&limit=${pageSize}&offset=${offset}`
    );
    const rows = await readJsonOrThrow(response, "전체 등급가격 조회 실패");
    all.push(...rows);
    if (rows.length < pageSize) break;
  }
  return all;
}

export function attachGradePrices(products, prices) {
  const priceMap = new Map((prices || []).map(row => [String(row.product_id), row.price]));
  return (products || []).map(product => ({
    ...product,
    image_url: product.image_url || null,
    price: priceMap.get(String(product.id)) ?? null,
  }));
}
