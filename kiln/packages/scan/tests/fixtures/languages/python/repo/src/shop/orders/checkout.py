"""Checkout.

import shop.reports
"""
import json, os.path as osp
from ..pricing.price import (
    apply_discount,
    quote,
)
from ..stock import reserve
from . import events

LIMIT = 100


class Checkout:
    def total(self, basket):
        return quote(basket)


async def place_order(basket):
    from shop.payments import charge

    text = "from shop.reports import x"
    reserve.take(basket)
    charge.charge(apply_discount(basket, text))
    events.sent()
