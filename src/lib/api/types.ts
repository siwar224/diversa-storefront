import type { paths } from "./generated";

type JsonContent<T> = T extends { content: { "application/json": infer C } } ? C : never;
type DataOf<T> = JsonContent<T> extends { data: infer D } ? D : never;

type CategoriesResponse = paths["/api/v1/public/categories"]["get"]["responses"][200];
type ProductsResponse = paths["/api/v1/public/products"]["get"]["responses"][200];
type ProductResponse = paths["/api/v1/public/products/{slug}"]["get"]["responses"][200];
type DeliveryOptionsResponse = paths["/api/v1/public/delivery-options"]["get"]["responses"][200];
type QuoteResponse = paths["/api/v1/public/checkout/quote"]["post"]["responses"][200];
type OrderResponse = paths["/api/v1/public/orders/demo"]["post"]["responses"][201];

export type Category = DataOf<CategoriesResponse>[number];
export type Product = DataOf<ProductsResponse>[number];
export type ProductPage = JsonContent<ProductsResponse>;
export type ProductDetail = DataOf<ProductResponse>;
export type ProductVariant = Product["variants"][number];
export type DeliveryOption = DataOf<DeliveryOptionsResponse>[number];
export type Quote = DataOf<QuoteResponse>;
export type QuoteLine = Quote["items"][number];
export type QuoteRequest =
  paths["/api/v1/public/checkout/quote"]["post"]["requestBody"]["content"]["application/json"];
export type DemoOrderRequest =
  paths["/api/v1/public/orders/demo"]["post"]["requestBody"]["content"]["application/json"];
export type DemoOrderContact = DemoOrderRequest["contact"];
export type Receipt = DataOf<OrderResponse>;
export type ReceiptItem = Receipt["items"][number];
export type PublicErrorBody =
  paths["/api/v1/public/products"]["get"]["responses"]["default"]["content"]["application/json"];

/** Ligne minimale autorisée dans le stockage local du panier. */
export type CartLine = { variantId: string; quantity: number };
