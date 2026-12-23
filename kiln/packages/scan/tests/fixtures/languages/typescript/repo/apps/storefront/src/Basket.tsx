export const LIMIT = 100;

export const Basket = (props: { open: boolean }) => {
  const later = import("@shop/api-client");
  const other = import(`./${props.open}`);
  return props.open && later && other;
};

export * from "./gone.js";
