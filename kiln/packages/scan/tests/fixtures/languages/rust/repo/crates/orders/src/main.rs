mod checkout;
mod util;

use checkout::{place_order, Checkout};
use serde::Serialize;

fn main() {
    /* use shop_reports::x; /* nested */ */
    let quote: char = '"';
    let c = Checkout::default();
    place_order(&c, quote);
}
