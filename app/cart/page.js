import OrderCatalogPage from "../products/OrderCatalogPage";

export default async function Page({searchParams}) {
  const params = await searchParams;
  return <OrderCatalogPage cartPage pgReview={params?.pgReview === "1"} />;
}
