import importlib


def sent():
    importlib.import_module("shop.notifications.mail")
    importlib.import_module("shop." + "reports")
