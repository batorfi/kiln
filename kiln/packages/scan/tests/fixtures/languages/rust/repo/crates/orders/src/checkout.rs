use crate::util::log;
use shop_pricing::{
    quote,
    rules::{self, Rule},
};
use std::collections::HashMap;

#[derive(Default)]
pub struct Checkout<'a> {
    pub name: &'a str,
}

pub fn place_order(c: &Checkout, q: char) {
    let text = r#"use shop_reports::"x";"#;
    log(text);
    stock::take(c.name);
    let _: HashMap<Rule, char> = rules::all(quote(q));
    crate::gone::away();
}
