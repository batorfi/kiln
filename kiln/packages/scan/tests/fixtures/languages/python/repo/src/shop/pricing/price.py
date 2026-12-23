from shop.shared.money import Money
from shop.shared.missing import Gone


def quote(basket):
    return Money(basket)


def apply_discount(total, customer):
    return total
