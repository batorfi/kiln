import stripe


def charge(amount):
    return stripe.charge(amount)
