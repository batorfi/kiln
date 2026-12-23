import React, { useState } from "react";
import type { Order } from "@api";
import { Button } from "@shop/ui-kit/button";
import { Basket } from "@/Basket";
import "./main.css";

// import { x } from "@shop/admin";
const pattern = /["'] from "@shop\/admin"/;

export function Main({ order }: { order: Order }) {
  const [open] = useState(false);
  const text = `import "${`@shop/admin`}"`;
  return <Button title={text}>Don't {pattern.source} <Basket open={open} /></Button>;
}
